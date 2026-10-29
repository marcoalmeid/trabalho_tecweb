/**
 * Jogo do Alquerque vs Inteligência Artificial — 1ª entrega
 *
 * Organização (orientada a objetos):
 *   Board     – estrutura de dados do tabuleiro (casas + grafo de ligações)
 *   Rules     – regras do jogo (movimentos, capturas, capturas múltiplas)
 *   Game      – estado de um jogo (turnos, modos, sopro, passar a vez, fim)
 *   AI        – jogadas do computador, em 3 níveis
 *   BoardView – gera o tabuleiro na DOM a partir de um Board
 *   Ranking   – tabela classificativa dos jogos contra o computador
 *   App       – liga as áreas da página (configuração, comandos, mensagens, ...)
 */

const WHITE = 'W';
const BLACK = 'B';
const EMPTY = null;

const HUMAN = WHITE;     // o jogador joga com as brancas (em baixo)
const COMPUTER = BLACK;  // o computador joga com as pretas (em cima)

// Empate por acordo mútuo: a IA aceita/propõe ao fim de tantas jogadas sem capturas,
// e propõe no máximo uma vez em cada DRAW_OFFER_INTERVAL jogadas
const DRAW_PLIES_WITHOUT_CAPTURE = 20;
const DRAW_OFFER_INTERVAL = 10;

// Profundidade do minimax (nível difícil) por tamanho de tabuleiro
const MINIMAX_DEPTH = { 5: 6, 7: 5, 9: 4 };

const AI_DELAY = 600;    // ms antes de o computador jogar
const STEP_DELAY = 500;  // ms entre os saltos de uma captura múltipla do computador

const LEVEL_NAMES = { easy: 'Fácil', medium: 'Médio', hard: 'Difícil' };

function opponentOf(color) { return color === WHITE ? BLACK : WHITE; }
function key(r, c) { return `${r},${c}`; }
function samePos(p, r, c) { return p.r === r && p.c === c; }
function randomOf(list) { return list[Math.floor(Math.random() * list.length)]; }
function capturesIn(steps) { return steps.filter(m => m.capturedR !== undefined).length; }

// -------------------------------------------------------------------------------------
// TABULEIRO
// -------------------------------------------------------------------------------------
class Board {
    constructor(size, cells, graph) {
        this.size = size;
        this.cells = cells;
        this.graph = graph || Board.buildGraph(size);
    }

    // Ligações entre posições: ortogonais em todas; diagonais só nas posições com (r + c) par
    static buildGraph(size) {
        const graph = {};
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
                if ((r + c) % 2 === 0) dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
                graph[key(r, c)] = dirs
                    .filter(([dr, dc]) => r + dr >= 0 && r + dr < size && c + dc >= 0 && c + dc < size)
                    .map(([dr, dc]) => ({ r: r + dr, c: c + dc, dr, dc }));
            }
        }
        return graph;
    }

    // Disposição inicial: cada jogador ocupa as filas do seu lado e, na fila central,
    // as posições à sua direita; só a posição central fica vazia
    static initial(size) {
        const m = (size - 1) / 2;
        const cells = [];
        for (let r = 0; r < size; r++) {
            const row = [];
            for (let c = 0; c < size; c++) {
                if (r < m || (r === m && c < m)) row.push(BLACK);
                else if (r > m || (r === m && c > m)) row.push(WHITE);
                else row.push(EMPTY);
            }
            cells.push(row);
        }
        return new Board(size, cells);
    }

    get(r, c) { return this.cells[r][c]; }
    set(r, c, value) { this.cells[r][c] = value; }
    inside(r, c) { return r >= 0 && r < this.size && c >= 0 && c < this.size; }
    neighbors(r, c) { return this.graph[key(r, c)]; }
    clone() { return new Board(this.size, this.cells.map(row => [...row]), this.graph); }

    count(color) {
        let n = 0;
        for (const row of this.cells) for (const cell of row) if (cell === color) n++;
        return n;
    }

    positionsOf(color) {
        const list = [];
        for (let r = 0; r < this.size; r++) {
            for (let c = 0; c < this.size; c++) if (this.cells[r][c] === color) list.push({ r, c });
        }
        return list;
    }
}

// -------------------------------------------------------------------------------------
// REGRAS
// -------------------------------------------------------------------------------------
class Rules {
    // Sentido em que cada cor avança: brancas sobem (linhas menores), pretas descem
    static forward(color) { return color === WHITE ? -1 : 1; }

    // Movimento simples: para uma posição adjacente vazia ligada por uma linha, sem retroceder
    // (daqui resulta que na linha de fundo do adversário só se anda na horizontal)
    static simpleMoves(board, r, c, color) {
        const back = -Rules.forward(color);
        return board.neighbors(r, c)
            .filter(n => n.dr !== back && board.get(n.r, n.c) === EMPTY)
            .map(n => ({ fromR: r, fromC: c, toR: n.r, toC: n.c }));
    }

    // Captura: saltar sobre uma peça adversária adjacente para a posição vazia seguinte, na
    // mesma linha e em qualquer direção. `visited` tem as posições por onde a peça já passou
    // nesta jogada, às quais não pode voltar
    static captures(board, r, c, color, visited) {
        const opponent = opponentOf(color);
        const result = [];
        for (const n of board.neighbors(r, c)) {
            const toR = n.r + n.dr, toC = n.c + n.dc;
            if (board.get(n.r, n.c) === opponent && board.inside(toR, toC) && board.get(toR, toC) === EMPTY
                && !(visited && visited.has(key(toR, toC)))) {
                result.push({ fromR: r, fromC: c, toR, toC, capturedR: n.r, capturedC: n.c });
            }
        }
        return result;
    }

    // Todos os percursos completos de captura (capturas múltiplas) a partir de (r, c)
    static captureChains(board, r, c, color, visited = new Set([key(r, c)])) {
        const chains = [];
        for (const m of Rules.captures(board, r, c, color, visited)) {
            const next = Rules.apply(board, [m], color);
            const rest = Rules.captureChains(next, m.toR, m.toC, color, new Set(visited).add(key(m.toR, m.toC)));
            if (rest.length === 0) chains.push([m]);
            else for (const chain of rest) chains.push([m, ...chain]);
        }
        return chains;
    }

    // Peças de `color` que podem capturar
    static capturers(board, color) {
        return board.positionsOf(color).filter(p => Rules.captures(board, p.r, p.c, color).length > 0);
    }

    static hasAnyMove(board, color) {
        return board.positionsOf(color).some(p =>
            Rules.captures(board, p.r, p.c, color).length > 0 || Rules.simpleMoves(board, p.r, p.c, color).length > 0);
    }

    // Já não pode haver capturas: as brancas estão todas pelo menos 2 filas acima das pretas
    // e, como as peças não retrocedem, nunca mais ficam adjacentes ("fila de intervalo")
    static capturesImpossible(board) {
        const whites = board.positionsOf(WHITE), blacks = board.positionsOf(BLACK);
        if (whites.length === 0 || blacks.length === 0) return true;
        return Math.max(...whites.map(p => p.r)) < Math.min(...blacks.map(p => p.r)) - 1;
    }

    // Todas as jogadas completas (listas de passos) de `color`. Com `capturesOnly`, havendo
    // capturas, ignora os movimentos simples (que seriam penalizados com sopro)
    static turns(board, color, capturesOnly = false) {
        const captures = [], moves = [];
        for (const p of board.positionsOf(color)) {
            captures.push(...Rules.captureChains(board, p.r, p.c, color));
            for (const m of Rules.simpleMoves(board, p.r, p.c, color)) moves.push([m]);
        }
        return capturesOnly && captures.length > 0 ? captures : captures.concat(moves);
    }

    // Devolve um novo tabuleiro com os passos aplicados
    static apply(board, steps, color) {
        const next = board.clone();
        for (const m of steps) {
            next.set(m.fromR, m.fromC, EMPTY);
            next.set(m.toR, m.toC, color);
            if (m.capturedR !== undefined) next.set(m.capturedR, m.capturedC, EMPTY);
        }
        return next;
    }
}

// -------------------------------------------------------------------------------------
// ESTADO DE UM JOGO
// -------------------------------------------------------------------------------------
class Game {
    constructor(size, firstColor) {
        this.board = Board.initial(size);
        this.turn = firstColor;
        this.selected = null;          // peça selecionada {r, c}
        this.chain = null;             // captura múltipla em curso {r, c, visited}
        this.soproCandidates = [];     // peças do adversário que o jogador da vez pode soprar
        this.turnCapturers = [];       // peças do jogador da vez que podiam capturar no início da jogada
        this.lastMove = [];            // posições percorridas na última jogada
        this.plies = 0;                // jogadas completas
        this.pliesWithoutCapture = 0;
        this.drawOffer = null;         // cor que propôs o empate, à espera de resposta
        this.drawOfferPly = -Infinity; // jogada em que foi feita a última proposta
        this.winner = undefined;       // WHITE, BLACK ou null (empate) quando o jogo acaba
        this.endReason = null;
    }

    get size() { return this.board.size; }
    get isOver() { return this.winner !== undefined; }

    // Modo de interação atual do jogador da vez
    get mode() {
        if (this.isOver) return 'over';
        if (this.chain) return 'chain';
        if (this.selected) return 'destination';
        if (this.soproCandidates.length > 0) return 'sopro';
        return 'select';
    }

    // Numa captura, a peça ainda pode continuar a saltar
    canContinueChain() {
        return this.chain !== null && Rules.captures(this.board, this.chain.r, this.chain.c, this.turn, this.chain.visited).length > 0;
    }

    // Passos possíveis da peça em (r, c) para o jogador da vez
    stepsFrom(r, c) {
        if (this.isOver || this.board.get(r, c) !== this.turn) return [];
        if (this.chain) {
            return samePos(this.chain, r, c) ? Rules.captures(this.board, r, c, this.turn, this.chain.visited) : [];
        }
        return Rules.captures(this.board, r, c, this.turn).concat(Rules.simpleMoves(this.board, r, c, this.turn));
    }

    select(r, c) {
        if (this.chain || this.stepsFrom(r, c).length === 0) return false;
        this.selected = { r, c };
        return true;
    }

    deselect() { if (!this.chain) this.selected = null; }

    canBlow(r, c) { return this.soproCandidates.some(p => samePos(p, r, c)); }

    // Sopro: no início da jogada, retira uma peça do adversário que não capturou quando podia
    blow(r, c) {
        if (!this.canBlow(r, c)) return false;
        this.board.set(r, c, EMPTY);
        this.soproCandidates = [];
        this.pliesWithoutCapture = 0;
        if (this.board.count(opponentOf(this.turn)) === 0) this.finish(this.turn, 'captured-all');
        else this.checkNoMoves();
        return true;
    }

    // Executa um passo da jogada: um movimento simples ou um salto de captura
    play(move) {
        const color = this.turn;
        if (!this.chain) {
            // início da jogada: regista quem podia capturar (regra do sopro);
            // ao jogar, perde-se a oportunidade de soprar e recusa-se o empate proposto
            this.turnCapturers = Rules.capturers(this.board, color);
            this.soproCandidates = [];
            if (this.drawOffer === opponentOf(color)) this.drawOffer = null;
            this.lastMove = [{ r: move.fromR, c: move.fromC }];
        }
        this.board = Rules.apply(this.board, [move], color);
        this.lastMove.push({ r: move.toR, c: move.toC });
        this.selected = null;

        if (move.capturedR === undefined) {
            // não capturou: as peças que podiam ter capturado ficam sujeitas a sopro
            const blowable = this.turnCapturers.map(p =>
                samePos(p, move.fromR, move.fromC) ? { r: move.toR, c: move.toC } : p);
            this.endTurn(blowable, false);
            return;
        }
        if (this.board.count(opponentOf(color)) === 0) {
            this.finish(color, 'captured-all');
            return;
        }
        // a captura fica em curso até o jogador a terminar (endChain), mesmo sem mais saltos
        const visited = this.chain ? this.chain.visited : new Set([key(move.fromR, move.fromC)]);
        visited.add(key(move.toR, move.toC));
        this.chain = { r: move.toR, c: move.toC, visited };
        this.selected = { r: move.toR, c: move.toC };
    }

    // Termina a captura em curso; se a peça ainda podia saltar, fica sujeita a sopro
    endChain() {
        if (!this.chain) return false;
        const blowable = this.canContinueChain() ? [{ r: this.chain.r, c: this.chain.c }] : [];
        this.endTurn(blowable, true);
        return true;
    }

    resign(color) {
        if (!this.isOver) this.finish(opponentOf(color), 'resign');
    }

    // Empate por acordo mútuo: um jogador propõe, o adversário aceita (ou recusa jogando)
    offerDraw(color) {
        if (this.isOver || this.drawOffer !== null) return false;
        this.drawOffer = color;
        this.drawOfferPly = this.plies;
        return true;
    }

    acceptDraw(color) {
        if (this.isOver || this.drawOffer !== opponentOf(color)) return false;
        this.finish(null, 'draw');
        return true;
    }

    endTurn(blowable, captured) {
        this.chain = null;
        this.selected = null;
        this.plies++;
        this.pliesWithoutCapture = captured ? 0 : this.pliesWithoutCapture + 1;
        this.turn = opponentOf(this.turn);
        this.soproCandidates = blowable;
        this.checkNoMoves();
    }

    // Perde o jogador da vez que não tem jogadas válidas (depois de um eventual sopro)
    checkNoMoves() {
        if (!this.isOver && this.soproCandidates.length === 0 && !Rules.hasAnyMove(this.board, this.turn)) {
            this.finish(opponentOf(this.turn), 'no-moves');
        }
    }

    finish(winner, reason) {
        this.winner = winner;
        this.endReason = reason;
        this.chain = null;
        this.selected = null;
        this.soproCandidates = [];
        this.drawOffer = null;
    }
}

// -------------------------------------------------------------------------------------
// LÓGICA DA IA
// -------------------------------------------------------------------------------------
class AI {
    constructor(color, level) {
        this.color = color;
        this.level = level;
    }

    // Escolhe uma jogada completa (lista de passos), ou null se não houver jogadas
    chooseTurn(board) {
        const turns = Rules.turns(board, this.color);
        if (turns.length === 0) return null;
        if (this.level === 'easy') return randomOf(turns);
        // nível médio: a cada jogada escolhe ao acaso entre jogada aleatória e preferir capturas
        if (this.level === 'medium') return Math.random() < 0.5 ? randomOf(turns) : AI.mostCaptures(turns);
        return this.bestByMinimax(board);
    }

    static mostCaptures(turns) {
        const best = Math.max(...turns.map(capturesIn));
        return randomOf(turns.filter(t => capturesIn(t) === best));
    }

    // Sopra sempre que pode, de preferência uma peça que ameace capturar
    chooseSopro(board, candidates) {
        const threat = p => Rules.captures(board, p.r, p.c, opponentOf(this.color)).length;
        const best = Math.max(...candidates.map(threat));
        return randomOf(candidates.filter(p => threat(p) === best));
    }

    // Propõe empate quando já não pode haver capturas ou já não as há há muitas jogadas
    wantsDraw(game) {
        return Rules.capturesImpossible(game.board) || game.pliesWithoutCapture >= DRAW_PLIES_WITHOUT_CAPTURE;
    }

    // Aceita nas mesmas situações ou quando tem menos peças (decisão determinística)
    acceptsDraw(game) {
        return this.wantsDraw(game) || game.board.count(this.color) < game.board.count(opponentOf(this.color));
    }

    bestByMinimax(board) {
        const depth = MINIMAX_DEPTH[board.size] || 2;
        let bestTurn = null, bestValue = -Infinity;
        for (const turn of Rules.turns(board, this.color, true)) {
            const next = Rules.apply(board, turn, this.color);
            const value = this.minimax(next, depth - 1, -Infinity, Infinity, false) + Math.random() * 0.05;
            if (value > bestValue) {
                bestValue = value;
                bestTurn = turn;
            }
        }
        return bestTurn;
    }

    // Minimax com cortes alfa-beta, avaliando pela diferença de peças
    minimax(board, depth, alpha, beta, maximizing) {
        const mine = board.count(this.color), theirs = board.count(opponentOf(this.color));
        if (theirs === 0) return 1000 + depth;
        if (mine === 0) return -1000 - depth;
        if (depth === 0) return mine - theirs;

        const color = maximizing ? this.color : opponentOf(this.color);
        const turns = Rules.turns(board, color, true);
        // sem jogadas válidas, o jogador da vez perde
        if (turns.length === 0) return maximizing ? -1000 - depth : 1000 + depth;

        let best = maximizing ? -Infinity : Infinity;
        for (const turn of turns) {
            const value = this.minimax(Rules.apply(board, turn, color), depth - 1, alpha, beta, !maximizing);
            if (maximizing) {
                best = Math.max(best, value);
                alpha = Math.max(alpha, value);
            } else {
                best = Math.min(best, value);
                beta = Math.min(beta, value);
            }
            if (beta <= alpha) break;
        }
        return best;
    }
}

// -------------------------------------------------------------------------------------
// INTERFACE GRÁFICA
// -------------------------------------------------------------------------------------
const SVG_NS = 'http://www.w3.org/2000/svg';

function byId(id) { return document.getElementById(id); }

class BoardView {
    constructor(container, onCellClick) {
        this.container = container;
        this.size = 0;
        container.addEventListener('click', event => {
            const cell = event.target.closest('.cell');
            if (cell) onCellClick(Number(cell.dataset.r), Number(cell.dataset.c));
        });
    }

    // Gera o tabuleiro (linhas e posições) com o tamanho de `board`
    build(board) {
        const step = 100 / (board.size - 1);
        this.size = board.size;
        this.grid = document.createElement('div');
        this.cells = [];
        for (let r = 0; r < board.size; r++) {
            this.cells.push([]);
            for (let c = 0; c < board.size; c++) {
                const cell = document.createElement('div');
                cell.dataset.r = r;
                cell.dataset.c = c;
                // centra a posição sobre a interseção (r, c)
                cell.style.left = `${c * step}%`;
                cell.style.top = `${r * step}%`;
                cell.style.width = `${step * 0.9}%`;
                cell.style.height = `${step * 0.9}%`;
                this.grid.appendChild(cell);
                this.cells[r].push(cell);
            }
        }
        this.container.replaceChildren(this.buildLines(board, step), this.grid);
    }

    // Linhas do tabuleiro em SVG, uma por cada ligação do grafo
    buildLines(board, step) {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', 'board-lines');
        svg.setAttribute('viewBox', '0 0 100 100');
        // atributos de apresentação herdados pelas linhas
        svg.setAttribute('stroke', '#5c3a21');
        svg.setAttribute('stroke-width', '0.7');
        svg.setAttribute('stroke-linecap', 'round');
        for (let r = 0; r < board.size; r++) {
            for (let c = 0; c < board.size; c++) {
                for (const n of board.neighbors(r, c)) {
                    if (n.r < r || (n.r === r && n.c < c)) continue; // cada ligação só uma vez
                    const line = document.createElementNS(SVG_NS, 'line');
                    line.setAttribute('x1', c * step);
                    line.setAttribute('y1', r * step);
                    line.setAttribute('x2', n.c * step);
                    line.setAttribute('y2', n.r * step);
                    svg.appendChild(line);
                }
            }
        }
        return svg;
    }

    // Desenha as peças e as marcas; `info` indica o modo e as posições a destacar
    render(board, info) {
        if (board.size !== this.size) this.build(board);
        this.grid.className = `board-grid mode-${info.mode}`;
        const has = (list, r, c) => list.some(p => samePos(p, r, c));

        for (let r = 0; r < board.size; r++) {
            for (let c = 0; c < board.size; c++) {
                const cell = this.cells[r][c];
                const dot = document.createElement('div');
                dot.className = 'intersection-point';
                cell.replaceChildren(dot);
                cell.className = 'cell';
                if (has(info.lastMove, r, c)) cell.classList.add('last-move');
                if (info.blown && samePos(info.blown, r, c)) cell.classList.add('blown');

                const target = info.targets.find(m => m.toR === r && m.toC === c);
                if (target) {
                    const hint = document.createElement('div');
                    hint.className = target.capturedR === undefined ? 'valid-move' : 'valid-move valid-capture';
                    cell.appendChild(hint);
                    cell.classList.add('target');
                }

                const color = board.get(r, c);
                if (color === EMPTY) continue;
                const piece = document.createElement('div');
                piece.className = `piece ${color === WHITE ? 'white' : 'black'}`;
                if (info.selected && samePos(info.selected, r, c)) piece.classList.add('selected');
                if (has(info.capturers, r, c)) piece.classList.add('can-capture');
                if (has(info.playable, r, c)) cell.classList.add('playable');
                if (has(info.blowable, r, c)) {
                    piece.classList.add('blowable');
                    cell.classList.add('blowable');
                }
                cell.appendChild(piece);
            }
        }
    }
}

class Ranking {
    constructor(tbody, emptyMessage) {
        this.tbody = tbody;
        this.emptyMessage = emptyMessage;
        this.results = [];  // { nick, size, level, outcome: 'win' | 'loss' | 'draw' }
        this.render();
    }

    add(result) {
        this.results.push(result);
        this.render();
    }

    // Agrupa por jogador, tamanho e nível; ordena por % de vitórias e depois por nº de vitórias
    rows() {
        const groups = new Map();
        for (const r of this.results) {
            const id = `${r.nick}|${r.size}|${r.level}`;
            if (!groups.has(id)) groups.set(id, { nick: r.nick, size: r.size, level: r.level, games: 0, win: 0, loss: 0, draw: 0 });
            const group = groups.get(id);
            group.games++;
            group[r.outcome]++;
        }
        return [...groups.values()].sort((a, b) => b.win / b.games - a.win / a.games || b.win - a.win);
    }

    render() {
        const rows = this.rows();
        this.emptyMessage.classList.toggle('hidden', rows.length > 0);
        this.tbody.replaceChildren(...rows.map((g, i) => {
            const tr = document.createElement('tr');
            const values = [i + 1, g.nick, `${g.size}×${g.size}`, LEVEL_NAMES[g.level],
                g.games, g.win, g.loss, g.draw, `${Math.round(100 * g.win / g.games)}%`];
            for (const value of values) {
                const td = document.createElement('td');
                td.textContent = value;
                tr.appendChild(td);
            }
            return tr;
        }));
    }
}

// -------------------------------------------------------------------------------------
// APLICAÇÃO
// -------------------------------------------------------------------------------------
class App {
    constructor() {
        this.nick = null;
        this.game = null;
        this.ai = null;
        this.level = null;
        this.recorded = false;
        this.blown = null;       // última peça do jogador soprada pelo computador
        this.drawRefusedPly = null; // jogada em que o computador recusou o empate do jogador
        this.aiTimer = null;
        this.flashTimer = null;
        this.view = new BoardView(byId('board'), (r, c) => this.onCellClick(r, c));
        this.ranking = new Ranking(byId('ranking-body'), byId('ranking-empty'));
        this.bindIdentification();
        this.bindConfiguration();
        this.bindCommands();
        this.bindPanels();
        this.refresh();
    }

    inProgress() { return this.game !== null && !this.game.isOver; }

    // ----- Identificação (sem autenticação: guarda apenas o nome do jogador) -----
    bindIdentification() {
        byId('form-login').addEventListener('submit', event => {
            event.preventDefault();
            const nick = byId('login-nick').value.trim();
            if (!nick) return;
            this.nick = nick;
            byId('login-password').value = '';
            this.refreshIdentification();
            this.log(`Bem-vindo, ${nick}.`);
        });
        byId('btn-logout').addEventListener('click', () => {
            this.nick = null;
            this.refreshIdentification();
        });
    }

    refreshIdentification() {
        byId('form-login').classList.toggle('hidden', this.nick !== null);
        byId('login-info').classList.toggle('hidden', this.nick === null);
        byId('login-name').textContent = this.nick || '';
        byId('name-white').textContent = `${this.nick || 'Você'} (brancas)`;
    }

    // ----- Configuração -----
    bindConfiguration() {
        // sem jogo a decorrer, o tabuleiro mostra a disposição inicial do tamanho escolhido
        byId('form-config').addEventListener('change', () => {
            if (this.inProgress()) return;
            this.game = null;
            this.blown = null;
            this.refresh();
        });
    }

    readConfig() {
        return {
            size: Number(byId('cfg-size').value),
            first: byId('cfg-first').value === 'computer' ? COMPUTER : HUMAN,
            level: byId('cfg-level').value,
        };
    }

    // ----- Comandos -----
    bindCommands() {
        byId('btn-start').addEventListener('click', () => this.startGame());
        byId('btn-draw').addEventListener('click', () => this.onDrawClick());
        byId('btn-resign').addEventListener('click', () => {
            if (!this.inProgress()) return;
            this.game.resign(HUMAN);
            this.update();
        });
        byId('btn-rules').addEventListener('click', () => byId('panel-rules').classList.remove('hidden'));
        byId('btn-ranking').addEventListener('click', () => byId('panel-ranking').classList.remove('hidden'));
    }

    // Painéis sobrepostos (Instruções e Classificações): fecham no ✕, fora do painel ou com Esc
    bindPanels() {
        const modals = document.querySelectorAll('.modal');
        for (const modal of modals) {
            modal.addEventListener('click', event => {
                if (event.target === modal || event.target.closest('.close-btn')) modal.classList.add('hidden');
            });
        }
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') for (const modal of modals) modal.classList.add('hidden');
        });
    }

    startGame() {
        if (this.inProgress()) return;
        clearTimeout(this.aiTimer);
        this.aiTimer = null;
        const config = this.readConfig();
        this.game = new Game(config.size, config.first);
        this.ai = new AI(COMPUTER, config.level);
        this.level = config.level;
        this.recorded = false;
        this.blown = null;
        this.drawRefusedPly = null;
        this.flash('');
        byId('msg-log').replaceChildren();
        this.log(`Novo jogo ${config.size}×${config.size}, nível ${LEVEL_NAMES[config.level]}. `
            + (config.first === HUMAN ? 'Começa você.' : 'Começa o computador.'));
        this.update();
    }

    // ----- Jogadas do humano (cliques no tabuleiro) -----
    onCellClick(r, c) {
        const g = this.game;
        this.flash('');
        if (!g) return this.flash('Carregue em «Iniciar jogo» para começar.');
        if (g.isOver) return this.flash('O jogo terminou. Carregue em «Iniciar jogo» para jogar outra vez.');
        if (g.turn !== HUMAN) return this.flash('A jogada não é possível: é a vez do computador.');

        if (g.canBlow(r, c)) {
            g.blow(r, c);
            this.log('Soprou uma peça do computador.');
            return this.update();
        }

        if (g.chain) {
            if (samePos(g.chain, r, c)) {
                const early = g.canContinueChain();
                g.endChain();
                if (early) this.log('Terminou a captura múltipla antes do fim: o computador pode soprar essa peça.');
                return this.afterHumanMove();
            }
            const step = g.stepsFrom(g.chain.r, g.chain.c).find(m => m.toR === r && m.toC === c);
            if (!step) {
                return this.flash(g.canContinueChain()
                    ? 'Captura múltipla: continue a saltar com a mesma peça, ou clique nela para terminar.'
                    : 'Clique na peça que capturou para confirmar a jogada.');
            }
            g.play(step);
            return this.afterHumanMove();
        }

        if (g.board.get(r, c) === HUMAN) {
            if (g.selected && samePos(g.selected, r, c)) g.deselect();
            else if (!g.select(r, c)) this.flash('Essa peça não tem jogadas possíveis.');
            return this.refresh();
        }

        const step = g.selected && g.stepsFrom(g.selected.r, g.selected.c).find(m => m.toR === r && m.toC === c);
        if (step) {
            g.play(step);
            return this.afterHumanMove();
        }
        if (g.board.get(r, c) === COMPUTER) this.flash('Essa peça é do computador.');
        else this.flash(g.selected ? 'A peça selecionada não pode ir para essa posição.' : 'Escolha primeiro uma das suas peças.');
    }

    afterHumanMove() {
        this.blown = null;
        this.update();
    }

    // Propor empate ao computador, ou aceitar o empate que ele propôs
    onDrawClick() {
        const g = this.game;
        if (!this.inProgress() || g.turn !== HUMAN || g.chain) return;
        if (g.drawOffer === COMPUTER) {
            g.acceptDraw(HUMAN);
            this.log('Aceitou o empate proposto pelo computador.');
        } else if (this.ai.acceptsDraw(g)) {
            g.offerDraw(HUMAN);
            g.acceptDraw(COMPUTER);
            this.log('Propôs o empate e o computador aceitou.');
        } else {
            this.drawRefusedPly = g.plies;
            this.log('Propôs o empate, mas o computador recusou.');
        }
        this.update();
    }

    // ----- Jogadas do computador -----
    computerTurn(g) {
        this.aiTimer = null;
        if (g !== this.game || g.isOver) return;

        if (g.soproCandidates.length > 0) {
            const p = this.ai.chooseSopro(g.board, g.soproCandidates);
            g.blow(p.r, p.c);
            this.blown = p;
            this.log('Sopro: como não capturou tudo o que podia, o computador retirou uma das suas peças (assinalada a vermelho).');
            if (g.isOver) return this.update();
        }

        if (this.ai.wantsDraw(g) && g.plies - g.drawOfferPly >= DRAW_OFFER_INTERVAL && g.offerDraw(COMPUTER)) {
            this.log('O computador propôs o empate.');
        }

        const turn = this.ai.chooseTurn(g.board);
        if (!turn) return this.update();  // não acontece: sem jogadas, o jogo já terminou
        const n = capturesIn(turn);
        if (n > 0) this.log(`O computador capturou ${n} peça${n > 1 ? 's' : ''}.`);
        this.computerSteps(g, turn);
    }

    // Executa os passos da jogada do computador, um de cada vez, e termina a captura no fim
    computerSteps(g, steps) {
        g.play(steps[0]);
        if (steps.length > 1 && g.chain && g.turn === COMPUTER) {
            this.refresh();
            this.aiTimer = setTimeout(() => {
                this.aiTimer = null;
                if (g === this.game && !g.isOver) this.computerSteps(g, steps.slice(1));
            }, STEP_DELAY);
            return;
        }
        g.endChain();
        this.update();
    }

    // Depois de cada ação: regista o fim do jogo, atualiza a página e dá a vez ao computador
    update() {
        const g = this.game;
        if (g && g.isOver && !this.recorded) {
            this.recorded = true;
            clearTimeout(this.aiTimer);
            this.aiTimer = null;
            const outcome = g.winner === null ? 'draw' : g.winner === HUMAN ? 'win' : 'loss';
            this.ranking.add({ nick: this.nick || 'Anónimo', size: g.size, level: this.level, outcome });
            this.log(this.endMessage());
        }
        this.refresh();
        if (this.inProgress() && g.turn === COMPUTER && !this.aiTimer) {
            this.aiTimer = setTimeout(() => this.computerTurn(g), AI_DELAY);
        }
    }

    // ----- Atualização da página -----
    refresh() {
        const g = this.game;
        const board = g ? g.board : Board.initial(this.readConfig().size);
        const playing = this.inProgress();
        this.view.render(board, this.viewInfo());

        const pieces = n => `${n} peça${n === 1 ? '' : 's'}`;
        byId('count-white').textContent = pieces(board.count(WHITE));
        byId('count-black').textContent = pieces(board.count(BLACK));
        byId('card-white').classList.toggle('active', playing && g.turn === HUMAN);
        byId('card-black').classList.toggle('active', playing && g.turn === COMPUTER);
        byId('turn-text').textContent = !g ? 'Jogo por iniciar'
            : g.isOver ? 'Fim do jogo'
            : g.turn === HUMAN ? 'A sua vez' : 'Vez do computador';

        const offered = playing && g.drawOffer === COMPUTER;
        byId('btn-start').disabled = playing;
        byId('btn-resign').disabled = !playing;
        byId('btn-draw').textContent = offered ? 'Aceitar empate' : 'Propor empate';
        byId('btn-draw').disabled = !(playing && g.turn === HUMAN && !g.chain && (offered || this.drawRefusedPly !== g.plies));
        byId('cfg-fields').disabled = playing;
        byId('msg-prompt').textContent = this.prompt();
    }

    viewInfo() {
        const g = this.game;
        const info = { mode: 'idle', selected: null, lastMove: [], targets: [], playable: [], blowable: [], capturers: [], blown: this.blown };
        if (!g) return info;
        info.selected = g.selected;
        info.lastMove = g.lastMove;
        if (g.isOver) info.mode = 'over';
        else if (g.turn !== HUMAN) info.mode = 'computer';
        else {
            info.mode = g.mode;
            info.blowable = g.soproCandidates;
            info.playable = g.chain ? [g.chain] : g.board.positionsOf(HUMAN).filter(p => g.stepsFrom(p.r, p.c).length > 0);
            if (g.selected) info.targets = g.stepsFrom(g.selected.r, g.selected.c);
            if (!g.chain) info.capturers = Rules.capturers(g.board, HUMAN);
        }
        return info;
    }

    // Mensagem que indica o modo atual e o que o jogador deve fazer
    prompt() {
        const g = this.game;
        if (!g) return 'Escolha a configuração e carregue em «Iniciar jogo».';
        if (g.isOver) return this.endMessage();
        if (g.turn === COMPUTER) return 'Vez do computador: a pensar…';
        const offer = g.drawOffer === COMPUTER && !g.chain
            ? 'O computador propôs o empate: carregue em «Aceitar empate», ou jogue para recusar. ' : '';
        return offer + this.turnPrompt(g);
    }

    turnPrompt(g) {
        switch (g.mode) {
            case 'sopro': return Rules.hasAnyMove(g.board, HUMAN)
                ? 'O computador não capturou quando podia: pode soprar (retirar) uma das peças com contorno vermelho, ou ignorar e jogar.'
                : 'Não tem jogadas possíveis: sopre uma das peças com contorno vermelho (se continuar sem jogadas, perde).';
            case 'chain': return g.canContinueChain()
                ? 'Captura múltipla: clique no próximo salto, ou na própria peça para terminar a jogada.'
                : 'Captura feita: clique na peça para confirmar a jogada.';
            case 'destination': return 'Escolha a posição de destino (verde: mover, vermelho: capturar).';
            default: return Rules.capturers(g.board, HUMAN).length > 0
                ? 'A sua vez: pode capturar (peças a pulsar). Se não capturar, o computador pode soprar uma peça.'
                : 'A sua vez: escolha uma peça para mover.';
        }
    }

    endMessage() {
        const g = this.game;
        const reasons = {
            'captured-all': g.winner === HUMAN ? 'capturou todas as peças do computador' : 'o computador capturou todas as suas peças',
            'no-moves': g.winner === HUMAN ? 'o computador ficou sem jogadas possíveis' : 'ficou sem jogadas possíveis',
            'resign': 'desistiu do jogo',
            'draw': 'acordo mútuo entre os jogadores',
        };
        const result = g.winner === null ? '🤝 Empate' : g.winner === HUMAN ? '🏆 Vitória' : 'Derrota';
        return `${result}: ${reasons[g.endReason]}.`;
    }

    log(text) {
        const list = byId('msg-log');
        const item = document.createElement('li');
        item.textContent = text;
        list.prepend(item);
        while (list.children.length > 6) list.lastElementChild.remove();
    }

    // Aviso temporário (jogadas inválidas)
    flash(text) {
        const alert = byId('msg-alert');
        alert.textContent = text;
        clearTimeout(this.flashTimer);
        this.flashTimer = setTimeout(() => { alert.textContent = ''; }, 3000);
    }
}

// Inicia de forma robusta (só no navegador)
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => new App());
    else new App();
}
