// Alquerque (Tecnologias Web): contra o computador, o jogador tem as brancas (em baixo)

const BRANCO = 'B';
const PRETO = 'P';
const NOMES = { B: 'As brancas', P: 'As pretas' };
const NIVEIS = { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' };
const ESPERA = 800; // ms entre passos do computador
const DURACAO = 300; // ms que uma peça demora a deslizar na animação
const COR_PECA = { branca: '#fbf7ef', preta: '#222', azul: '#2f6fde', vermelha: '#d33a2c' }; // as do CSS, para o Canvas
const SERVIDOR = 'http://twserver.alunos.dcc.fc.up.pt/grupo15/';
const GRUPO = 15; // número do grupo na pauta, para só emparelhar com jogadores do grupo
const CORES = { Blue: 'azuis', Red: 'vermelhas' }; // cores das peças nos jogos online

function $(id) { return document.getElementById(id); }
function outraCor(cor) { return cor === BRANCO ? PRETO : BRANCO; }
function igual(a, b) { return a && b && a.l === b.l && a.c === b.c; }
function contem(lista, p) { return lista.some(q => igual(q, p)); }
function aleatorio(lista) { return lista[Math.floor(Math.random() * lista.length)]; }
function dentro(l, c) { return l >= 0 && l < 5 && c >= 0 && c < 5; }

// Direções das linhas que saem de (l, c): as posições com l + c par também têm diagonais
function direcoes(l, c) {
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    if ((l + c) % 2 === 0) dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    return dirs;
}


// ---------------- Tabuleiro ----------------
// casas[l][c] é BRANCO, PRETO ou null. Um passo é { de, para, capturada } e uma jogada é uma lista de passos

class Tabuleiro {
    constructor() {
        this.casas = [
            [PRETO, PRETO, PRETO, PRETO, PRETO],
            [PRETO, PRETO, PRETO, PRETO, PRETO],
            [PRETO, PRETO, null, BRANCO, BRANCO],
            [BRANCO, BRANCO, BRANCO, BRANCO, BRANCO],
            [BRANCO, BRANCO, BRANCO, BRANCO, BRANCO],
        ];
    }

    copiar() {
        const t = new Tabuleiro();
        t.casas = this.casas.map(linha => [...linha]);
        return t;
    }

    posicoes(cor) {
        const lista = [];
        for (let l = 0; l < 5; l++)
            for (let c = 0; c < 5; c++)
                if (this.casas[l][c] === cor) lista.push({ l, c });
        return lista;
    }

    contar(cor) { return this.posicoes(cor).length; }

    // Movimentos simples: para uma posição vizinha vazia, sem andar para trás (na última fila, só na horizontal)
    movimentos(l, c) {
        const tras = this.casas[l][c] === BRANCO ? 1 : -1; // as brancas sobem, as pretas descem
        const lista = [];
        for (const [dl, dc] of direcoes(l, c)) {
            const para = { l: l + dl, c: c + dc };
            if (dl !== tras && dentro(para.l, para.c) && this.casas[para.l][para.c] === null)
                lista.push({ de: { l, c }, para, capturada: null });
        }
        return lista;
    }

    // Capturas: saltar sobre uma peça adversária, sem voltar às posições em `visitadas`
    capturas(l, c, visitadas = []) {
        const adversario = outraCor(this.casas[l][c]);
        const lista = [];
        for (const [dl, dc] of direcoes(l, c)) {
            const meio = { l: l + dl, c: c + dc };
            const para = { l: l + 2 * dl, c: c + 2 * dc };
            if (dentro(para.l, para.c) && this.casas[meio.l][meio.c] === adversario
                && this.casas[para.l][para.c] === null && !contem(visitadas, para))
                lista.push({ de: { l, c }, para, capturada: meio });
        }
        return lista;
    }

    podemCapturar(cor) {
        return this.posicoes(cor).filter(p => this.capturas(p.l, p.c).length > 0);
    }

    // Passos possíveis da peça em p. A meio de uma captura (visitadas não é null) só pode continuar a capturar
    passos(p, visitadas) {
        if (visitadas) return this.capturas(p.l, p.c, visitadas);
        return this.capturas(p.l, p.c).concat(this.movimentos(p.l, p.c));
    }

    // Peças adversárias que `cor` pode capturar nesta jogada: só com a peça selecionada, se houver
    capturaveis(cor, selecionada, visitadas) {
        if (selecionada) {
            return this.passos(selecionada, visitadas).filter(p => p.capturada).map(p => p.capturada);
        }
        const lista = [];
        for (const p of this.posicoes(cor)) {
            for (const passo of this.capturas(p.l, p.c)) {
                if (!contem(lista, passo.capturada)) lista.push(passo.capturada);
            }
        }
        return lista;
    }

    // Todas as capturas múltiplas completas que começam em (l, c)
    sequencias(l, c, visitadas = [{ l, c }]) {
        const resultado = [];
        for (const passo of this.capturas(l, c, visitadas)) {
            const t = this.copiar();
            t.aplicar(passo);
            const resto = t.sequencias(passo.para.l, passo.para.c, visitadas.concat([passo.para]));
            if (resto.length === 0) resultado.push([passo]);
            for (const r of resto) resultado.push([passo].concat(r));
        }
        return resultado;
    }

    // Todas as jogadas de `cor`. Com soCapturas, se houver capturas ignora os movimentos simples
    jogadas(cor, soCapturas = false) {
        let capturas = [];
        let movimentos = [];
        for (const p of this.posicoes(cor)) {
            capturas = capturas.concat(this.sequencias(p.l, p.c));
            movimentos = movimentos.concat(this.movimentos(p.l, p.c).map(m => [m]));
        }
        if (soCapturas && capturas.length > 0) return capturas;
        return capturas.concat(movimentos);
    }

    aplicar(passo) {
        this.casas[passo.para.l][passo.para.c] = this.casas[passo.de.l][passo.de.c];
        this.casas[passo.de.l][passo.de.c] = null;
        if (passo.capturada) this.casas[passo.capturada.l][passo.capturada.c] = null;
    }
}


// ---------------- Inteligência artificial (joga com as pretas) ----------------

class IA {
    constructor(nivel) {
        this.nivel = nivel;
    }

    // Fácil: jogada ao acaso. Médio: metade das vezes prefere capturas. Difícil: minimax
    escolher(tab) {
        if (this.nivel === 'dificil') return this.minimax(tab, 6, -Infinity, Infinity, true).jogada;
        const preferirCapturas = this.nivel === 'medio' && Math.random() < 0.5;
        return aleatorio(tab.jogadas(PRETO, preferirCapturas));
    }

    // Minimax com cortes alfa-beta. Avalia o tabuleiro pela diferença de peças (pretas - brancas)
    minimax(tab, profundidade, alfa, beta, maximizar) {
        if (profundidade === 0) return { valor: tab.contar(PRETO) - tab.contar(BRANCO) };
        const jogadas = tab.jogadas(maximizar ? PRETO : BRANCO, true);
        if (jogadas.length === 0) return { valor: maximizar ? -100 : 100 }; // quem não pode jogar perde

        let melhor = { valor: maximizar ? -Infinity : Infinity };
        for (const jogada of jogadas) {
            const t = tab.copiar();
            jogada.forEach(passo => t.aplicar(passo));
            const valor = this.minimax(t, profundidade - 1, alfa, beta, !maximizar).valor;
            if (maximizar ? valor > melhor.valor : valor < melhor.valor) melhor = { valor, jogada };
            if (maximizar) alfa = Math.max(alfa, valor);
            else beta = Math.min(beta, valor);
            if (alfa >= beta) break;
        }
        return melhor;
    }
}


// ---------------- Jogo ----------------

class Jogo {
    constructor(primeiro, nivel) {
        this.tab = new Tabuleiro();
        this.vez = primeiro;
        this.nivel = nivel;
        this.ia = new IA(nivel);
        this.selecionada = null;     // peça escolhida pelo jogador
        this.visitadas = null;       // posições percorridas na captura em curso (null se não está a capturar)
        this.podiamCapturar = [];    // peças que podiam capturar no início da jogada
        this.soprar = [];            // peças do adversário que o jogador da vez pode soprar
        this.semCapturas = 0;        // jogadas seguidas sem capturas
        this.empateProposto = false; // o computador propôs empate
        this.jaPropos = false;
        this.fim = false;
    }

    // Passos possíveis da peça na posição p
    passos(p) {
        return this.tab.passos(p, this.visitadas);
    }

    // Peças do computador que o jogador pode capturar nesta jogada
    capturaveis() {
        if (this.fim || this.vez !== BRANCO) return [];
        return this.tab.capturaveis(BRANCO, this.selecionada, this.visitadas);
    }

    // Clique do jogador na posição (l, c)
    clicar(l, c) {
        aviso('');
        if (this.fim) return aviso('O jogo terminou. Carregue em «Iniciar jogo» para jogar outra vez.');
        if (this.vez !== BRANCO) return aviso('Espere pela jogada do computador.');
        const pos = { l, c };

        // soprar uma peça do computador
        if (contem(this.soprar, pos)) {
            this.tab.casas[l][c] = null;
            this.soprar = [];
            aviso('Soprou uma peça do computador.');
            this.verificarFim();
            return this.atualizar();
        }

        // a meio de uma captura: continuar a saltar ou clicar na peça para terminar
        if (this.visitadas) {
            if (igual(pos, this.selecionada)) {
                const podiaContinuar = this.passos(pos).length > 0;
                return this.terminarJogada(podiaContinuar ? [pos] : [], true);
            }
            const passo = this.passos(this.selecionada).find(p => igual(p.para, pos));
            if (passo) return this.fazerPasso(passo);
            return aviso('Continue a capturar com a mesma peça, ou clique nela para terminar.');
        }

        // escolher (ou largar) uma peça
        if (this.tab.casas[l][c] === BRANCO) {
            if (igual(pos, this.selecionada)) this.selecionada = null;
            else if (this.passos(pos).length > 0) this.selecionada = pos;
            else aviso('Essa peça não se pode mover.');
            return this.atualizar();
        }

        // escolher o destino
        const passo = this.selecionada && this.passos(this.selecionada).find(p => igual(p.para, pos));
        if (passo) this.fazerPasso(passo);
        else aviso(this.selecionada ? 'Jogada inválida.' : 'Escolha primeiro uma das suas peças.');
    }

    // Um passo do jogador (movimento ou salto de uma captura)
    fazerPasso(passo) {
        if (!this.visitadas) {
            // início da jogada: ao jogar perde o sopro e recusa o empate proposto
            this.podiamCapturar = this.tab.podemCapturar(BRANCO);
            this.soprar = [];
            this.empateProposto = false;
        }
        this.tab.aplicar(passo);
        deslizar(passo.de, passo.para, 'branca');

        if (!passo.capturada) {
            // não capturou: as peças que podiam ter capturado podem ser sopradas
            const sopro = this.podiamCapturar.map(p => igual(p, passo.de) ? passo.para : p);
            return this.terminarJogada(sopro, false);
        }
        this.visitadas = (this.visitadas || [passo.de]).concat([passo.para]);
        this.selecionada = passo.para;
        if (this.tab.contar(PRETO) === 0) return this.terminarJogada([], true);
        this.atualizar();
    }

    jogaComputador() {
        if (this.fim) return;

        // sopra sempre que pode
        if (this.soprar.length > 0) {
            const p = aleatorio(this.soprar);
            this.tab.casas[p.l][p.c] = null;
            this.soprar = [];
            aviso('O computador soprou uma peça sua.');
            this.verificarFim();
            this.atualizar();
            if (this.fim) return;
            setTimeout(() => this.executarJogadaIA(), ESPERA);
            return;
        }

        this.executarJogadaIA();
    }

    executarJogadaIA() {
        if (this.fim) return;

        // propõe empate (só uma vez) se já não há capturas há muito tempo
        if (this.semCapturas >= 20 && !this.jaPropos) {
            this.empateProposto = true;
            this.jaPropos = true;
        }

        const jogada = this.ia.escolher(this.tab);
        const podiam = this.tab.podemCapturar(PRETO);
        let i = 0;

        const passoSeguinte = () => {
            if (this.fim) return;
            const passo = jogada[i];
            this.tab.aplicar(passo);
            deslizar(passo.de, passo.para, 'preta');
            i++;
            if (i < jogada.length) {
                this.atualizar();
                setTimeout(passoSeguinte, ESPERA);
            } else {
                const primeiro = jogada[0];
                if (primeiro.capturada) {
                    aviso('O computador capturou ' + jogada.length + (jogada.length > 1 ? ' peças.' : ' peça.'));
                    this.terminarJogada([], true);
                } else {
                    this.terminarJogada(podiam.map(p => igual(p, primeiro.de) ? primeiro.para : p), false);
                }
            }
        };

        passoSeguinte();
    }

    // Passa a vez ao adversário, que pode soprar as peças em `sopro`
    terminarJogada(sopro, capturou) {
        this.semCapturas = capturou ? 0 : this.semCapturas + 1;
        this.selecionada = null;
        this.visitadas = null;
        this.vez = outraCor(this.vez);
        this.soprar = sopro;
        this.verificarFim();
        this.continuar();
    }

    // Atualiza a página e, se for a vez do computador, joga daqui a pouco
    continuar() {
        this.atualizar();
        if (!this.fim && this.vez === PRETO) setTimeout(() => this.jogaComputador(), ESPERA);
    }

    // Perde quem fica sem peças, ou sem jogadas quando é a sua vez
    verificarFim() {
        for (const cor of [BRANCO, PRETO])
            if (this.tab.contar(cor) === 0) return this.terminar(outraCor(cor), NOMES[cor] + ' ficaram sem peças.');
        if (this.soprar.length === 0 && this.tab.jogadas(this.vez).length === 0)
            this.terminar(outraCor(this.vez), NOMES[this.vez] + ' ficaram sem jogadas.');
    }

    // Botão de empate: aceitar o empate do computador ou propor um
    empate() {
        if (this.empateProposto) return this.terminar(null, 'Aceitou o empate proposto pelo computador.');
        if (this.semCapturas >= 20 || this.tab.contar(PRETO) < this.tab.contar(BRANCO))
            return this.terminar(null, 'O computador aceitou o empate.');
        aviso('O computador recusou o empate.');
    }

    desistir() {
        this.terminar(PRETO, 'Desistiu do jogo.');
    }

    // vencedor é BRANCO, PRETO ou null (empate)
    terminar(vencedor, motivo) {
        this.fim = true;
        if (vencedor === BRANCO) this.textoFim = 'Ganhou! ' + motivo;
        else if (vencedor === PRETO) this.textoFim = 'Perdeu! ' + motivo;
        else this.textoFim = 'Empate. ' + motivo;
        registar(this.nivel, vencedor);
        this.atualizar();
    }

    atualizar() {
        const destinos = this.selecionada ? this.passos(this.selecionada) : [];
        desenhar(this.tab, this.selecionada, destinos, this.vez === BRANCO ? this.soprar : [], this.capturaveis());

        $('btn-iniciar').disabled = !this.fim;
        $('btn-desistir').disabled = this.fim;
        $('btn-empate').disabled = this.fim || this.vez !== BRANCO || this.visitadas !== null;
        $('btn-empate').textContent = this.empateProposto ? 'Aceitar empate' : 'Propor empate';
        $('mensagem').textContent = this.mensagem();
    }

    // Mensagem que diz ao jogador o que fazer a seguir
    mensagem() {
        if (this.fim) return this.textoFim;
        if (this.vez === PRETO) return 'O computador está a pensar...';
        if (this.visitadas) return 'Captura: clique no próximo salto, ou na própria peça para terminar a jogada.';
        if (this.selecionada) return 'Escolha o destino (a verde).';

        let texto = 'A sua vez: escolha uma peça.';
        if (this.soprar.length > 0) texto = 'Pode soprar uma peça do computador (contorno vermelho tracejado) ou jogar normalmente.';
        if (this.empateProposto) texto = 'O computador propôs empate: aceite, ou jogue para recusar. ' + texto;
        return texto;
    }
}


// ---------------- Jogo contra outro jogador ----------------

// As regras ficam todas no servidor: cada clique é um notify e a página desenha o que chega nos updates
class JogoOnline {
    constructor(id) {
        this.id = id;          // identificador do jogo no servidor, devolvido pelo join
        this.jogadores = null; // cor de cada nick ('Blue' ou 'Red')
        this.vez = null;       // nick de quem tem a vez
        this.pecas = null;     // pieces do último update, null enquanto não há adversário
        this.selecao = [];     // selected do último update: a primeira casa é a da peça que se está a mover
        this.propostas = [];   // último acceptedDraw: quem já propôs o empate
        this.soprada = null;   // casa soprada nesta vez, que o pieces só esvazia no fim da jogada
        this.fim = false;

        // o servidor envia um update por Server-Sent Events sempre que o jogo muda
        this.fonte = new EventSource(SERVIDOR + 'update?nick=' + encodeURIComponent(utilizador)
            + '&game=' + encodeURIComponent(id));
        this.fonte.onmessage = evento => this.receberUpdate(JSON.parse(evento.data));
        this.fonte.onerror = () => this.erroUpdate();
        this.fonte.onopen = () => aviso('');
        $('btn-iniciar').disabled = true;
        $('btn-desistir').disabled = false;
        $('mensagem').textContent = 'À espera de um adversário...';
    }

    // Cada update traz o estado do jogo (o pieces só muda no fim de cada jogada) e, no fim, o winner
    receberUpdate(dados) {
        if (dados.pieces) {
            // a vez mudou: a peça andou da primeira casa selecionada até à última casa clicada
            if (dados.position && dados.turn !== this.vez && this.selecao.length > 0) {
                const de = { l: this.selecao[0].row, c: this.selecao[0].column };
                const para = { l: dados.position.row, c: dados.position.column };
                deslizar(de, para, this.jogadores[this.vez] === 'Blue' ? 'azul' : 'vermelha');
            }
            // sopro: a vez não mudou e a única casa selecionada tem uma peça de quem não tem a vez
            const sel = dados.selected || [];
            if (dados.turn !== this.vez) this.soprada = null;
            else if (sel.length === 1) {
                const cor = dados.pieces[sel[0].row][sel[0].column];
                if (cor && cor !== dados.players[dados.turn]) this.soprada = { l: sel[0].row, c: sel[0].column };
            }
            this.pecas = dados.pieces;
            this.jogadores = dados.players;
            this.vez = dados.turn;
            this.selecao = sel;
            desenharOnline(this.pecas, this.selecao, this.soprada);
        }
        if (dados.acceptedDraw) this.propostas = dados.acceptedDraw;
        if ('winner' in dados) return this.terminar(dados.winner);
        this.mostrarMensagem();
    }

    // De quem é a vez, a cor das peças e as propostas de empate
    mostrarMensagem() {
        let texto = 'Vez de ' + this.vez + '.';
        if (this.vez === utilizador) {
            texto = 'É a sua vez (tem 2 minutos para jogar): clique na peça e depois no destino. '
                + 'Numa captura, clique nos saltos e outra vez na última casa para terminar.';
        }
        texto += ' As suas peças são as ' + CORES[this.jogadores[utilizador]] + '.';
        // com os dois nicks no acceptedDraw o jogo acaba logo, por isso aqui há no máximo um
        const adversarioPropos = this.propostas.length > 0 && !this.propostas.includes(utilizador);
        if (adversarioPropos) texto += ' O adversário propôs empate.';
        else if (this.propostas.length > 0) texto += ' Propôs empate, falta o adversário aceitar.';
        $('mensagem').textContent = texto;
        $('btn-empate').disabled = false;
        $('btn-empate').textContent = adversarioPropos ? 'Aceitar empate' : 'Propor empate';
    }

    // No fim de cada jogo é preciso fechar o EventSource. Sem vencedor (null) é empate ou saída na espera
    terminar(vencedor) {
        this.fim = true;
        this.fonte.close();
        if (this.pecas) desenharOnline(this.pecas, [], this.soprada); // último tabuleiro, sem casas destacadas
        $('btn-iniciar').disabled = false;
        $('btn-empate').disabled = true;
        $('btn-empate').textContent = 'Propor empate';
        $('btn-desistir').disabled = true;
        if (vencedor === null) $('mensagem').textContent = 'O jogo terminou sem vencedor.';
        else if (vencedor === utilizador) $('mensagem').textContent = 'Ganhou!';
        else $('mensagem').textContent = 'Perdeu! Ganhou ' + vencedor + '.';
    }

    // Se o servidor recusar o update, a ligação fecha de vez; se só cair, o navegador volta a ligar sozinho
    erroUpdate() {
        if (this.fonte.readyState === EventSource.CONNECTING) {
            aviso('Perdeu-se a ligação ao servidor. A tentar de novo...');
        } else {
            this.terminar(null);
            aviso('O servidor recusou a ligação ao jogo.');
        }
    }

    clicar(l, c) {
        if (this.fim) return aviso('O jogo terminou. Carregue em «Iniciar jogo» para jogar outra vez.');
        if (!this.pecas) return aviso('Espere que apareça um adversário.');
        if (this.vez !== utilizador) return aviso('Espere pela jogada do adversário.');
        pedido('notify', { nick: utilizador, password: senha, game: this.id, position: { row: l, column: c } })
            .then(dados => aviso(dados.error || ''))
            .catch(() => aviso('Não foi possível contactar o servidor.'));
    }

    // O draw serve para propor e para aceitar, mesmo fora da vez. O jogo empata quando os dois o fizerem
    empate() {
        pedido('draw', { nick: utilizador, password: senha, game: this.id })
            .then(dados => aviso(dados.error || ''))
            .catch(() => aviso('Não foi possível contactar o servidor.'));
    }

    // leave: na espera cancela-a, com o jogo a decorrer dá a vitória ao adversário
    desistir() {
        pedido('leave', { nick: utilizador, password: senha, game: this.id })
            .then(dados => aviso(dados.error || ''))
            .catch(() => aviso('Não foi possível contactar o servidor.'));
    }
}


// ---------------- Servidor ----------------

// Pedido POST ao servidor. A resposta é um objeto JSON, que traz `error` se o pedido falhou
function pedido(nome, dados) {
    return fetch(SERVIDOR + nome, { method: 'POST', body: JSON.stringify(dados) })
        .then(resposta => resposta.json());
}


// ---------------- Animação ----------------

let animada = null; // casa de destino da peça que está a deslizar, escondida até a animação acabar

// Desenha no Canvas a peça a deslizar de `de` para `para`. `cor` é a classe CSS da peça
function deslizar(de, para, cor) {
    const tela = $('animacao');
    const ctx = tela.getContext('2d');
    ctx.fillStyle = COR_PECA[cor];
    ctx.shadowColor = '#555';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    animada = para;
    casasDiv[para.l][para.c].classList.add('escondido');

    let inicio = null;
    function passo(tempo) {
        if (inicio === null) inicio = tempo;
        const t = Math.min((tempo - inicio) / DURACAO, 1); // parte do caminho já feita, de 0 a 1
        ctx.clearRect(0, 0, tela.width, tela.height);
        if (t < 1) {
            // as casas estão a 75 px umas das outras, e o Canvas começa 20 px antes da primeira
            const x = 20 + 75 * (de.c + (para.c - de.c) * t);
            const y = 20 + 75 * (de.l + (para.l - de.l) * t);
            ctx.beginPath();
            ctx.arc(x, y, 20, 0, 2 * Math.PI);
            ctx.fill();
            requestAnimationFrame(passo);
        } else {
            animada = null;
            casasDiv[para.l][para.c].classList.remove('escondido');
        }
    }
    requestAnimationFrame(passo);
}


// ---------------- Interface ----------------

let jogo = null;
let utilizador = null;
let senha = null;
// classificações contra o computador, por jogador e nível, guardadas no localStorage
const resultados = JSON.parse(localStorage.getItem('classificacoes-alquerque')) || {};

// Gera o tabuleiro na DOM: as linhas em SVG e uma div por cada posição
function criarTabuleiro() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 4 4');
    svg.setAttribute('stroke', '#5c3a21');
    svg.setAttribute('stroke-width', '0.03');

    // cada linha é [x1, y1, x2, y2]
    const linhas = [[0, 0, 4, 4], [0, 4, 4, 0], [0, 2, 2, 0], [2, 0, 4, 2], [4, 2, 2, 4], [2, 4, 0, 2]];
    for (let i = 0; i < 5; i++) linhas.push([0, i, 4, i], [i, 0, i, 4]);
    for (const [x1, y1, x2, y2] of linhas) {
        const linha = document.createElementNS(svgNS, 'line');
        linha.setAttribute('x1', x1);
        linha.setAttribute('y1', y1);
        linha.setAttribute('x2', x2);
        linha.setAttribute('y2', y2);
        svg.appendChild(linha);
    }
    $('tabuleiro').appendChild(svg);

    // Canvas da animação: fica entre as linhas e as casas, que são criadas depois
    const tela = document.createElement('canvas');
    tela.id = 'animacao';
    tela.width = 340;
    tela.height = 340;
    $('tabuleiro').appendChild(tela);

    const casas = [];
    for (let l = 0; l < 5; l++) {
        casas.push([]);
        for (let c = 0; c < 5; c++) {
            const casa = document.createElement('div');
            casa.style.left = c * 25 + '%';
            casa.style.top = l * 25 + '%';
            casa.onclick = () => {
                if (jogo) jogo.clicar(l, c);
                else aviso('Carregue em «Iniciar jogo» para começar.');
            };
            $('tabuleiro').appendChild(casa);
            casas[l].push(casa);
        }
    }
    return casas;
}

const casasDiv = criarTabuleiro();

function desenhar(tab, selecionada = null, destinos = [], soprar = [], capturaveis = []) {
    for (let l = 0; l < 5; l++) {
        for (let c = 0; c < 5; c++) {
            const p = { l, c };
            let classe = 'casa';
            if (tab.casas[l][c] === BRANCO) classe += ' branca';
            if (tab.casas[l][c] === PRETO) classe += ' preta';
            if (igual(p, selecionada)) classe += ' selecionada';
            if (destinos.some(d => igual(d.para, p))) classe += ' destino';
            if (contem(soprar, p)) classe += ' soprar';
            if (contem(capturaveis, p)) classe += ' capturavel';
            if (igual(p, animada)) classe += ' escondido';
            casasDiv[l][c].className = classe;
        }
    }
}

// Tabuleiro online como vem do servidor ('Blue', 'Red' ou null), com as casas do selected destacadas
// e a casa soprada já vazia
function desenharOnline(pecas, selecionadas, soprada) {
    for (let l = 0; l < 5; l++) {
        for (let c = 0; c < 5; c++) {
            const cor = igual({ l, c }, soprada) ? null : pecas[l][c];
            let classe = 'casa';
            if (cor === 'Blue') classe += ' azul';
            if (cor === 'Red') classe += ' vermelha';
            if (selecionadas.some(p => p.row === l && p.column === c)) classe += ' selecionada';
            if (igual({ l, c }, animada)) classe += ' escondido';
            casasDiv[l][c].className = classe;
        }
    }
}

function aviso(texto) {
    $('aviso').textContent = texto;
}

function registar(nivel, vencedor) {
    const nome = utilizador || 'Anónimo';
    const id = nome + '|' + nivel;
    if (!resultados[id]) resultados[id] = { nome, nivel, vitorias: 0, derrotas: 0, empates: 0 };
    if (vencedor === BRANCO) resultados[id].vitorias++;
    else if (vencedor === PRETO) resultados[id].derrotas++;
    else resultados[id].empates++;
    localStorage.setItem('classificacoes-alquerque', JSON.stringify(resultados));
    mostrarClassificacao();
}

// Tabela dos jogos contra o computador, ordenada por número de vitórias
function mostrarClassificacao() {
    const tabela = $('tabela-computador');
    tabela.innerHTML = '';
    const linhas = Object.values(resultados).sort((a, b) => b.vitorias - a.vitorias);
    for (const r of linhas) {
        const tr = tabela.insertRow();
        for (const valor of [r.nome, NIVEIS[r.nivel], r.vitorias, r.derrotas, r.empates])
            tr.insertCell().textContent = valor;
    }
}

// Classificação online: os 10 jogadores do grupo com mais vitórias, já ordenados pelo servidor
function mostrarRanking() {
    pedido('ranking', { group: GRUPO })
        .then(dados => {
            if (dados.error) return aviso(dados.error);
            const tabela = $('tabela-online');
            tabela.innerHTML = '';
            for (const r of dados.ranking) {
                const tr = tabela.insertRow();
                for (const valor of [r.nick, r.victories, r.games])
                    tr.insertCell().textContent = valor;
            }
        })
        .catch(() => aviso('Não foi possível contactar o servidor.'));
}

// Identificação: o register serve para registar e também para verificar a senha
$('form-login').onsubmit = function (e) {
    e.preventDefault();
    const nick = $('nick').value;
    const password = $('senha').value;
    pedido('register', { nick, password })
        .then(dados => {
            if (dados.error) return aviso(dados.error);
            utilizador = nick;
            senha = password;
            $('nome').textContent = nick;
            $('form-login').classList.add('escondido');
            $('sessao').classList.remove('escondido');
            aviso('');
        })
        .catch(() => aviso('Não foi possível contactar o servidor.'));
};

$('btn-sair').onclick = function () {
    if (jogo && !jogo.fim) jogo.desistir(); // sair a meio de um jogo é desistir
    utilizador = null;
    senha = null;
    $('form-login').reset();
    $('form-login').classList.remove('escondido');
    $('sessao').classList.add('escondido');
};

// Jogo contra outro jogador: o join responde logo com o id do jogo, mesmo que ainda não haja adversário
function juntar() {
    pedido('join', { group: GRUPO, nick: utilizador, password: senha })
        .then(dados => {
            if (dados.error) return aviso(dados.error);
            jogo = new JogoOnline(dados.game);
            aviso('');
        })
        .catch(() => aviso('Não foi possível contactar o servidor.'));
}

// Configuração: o primeiro a jogar e o nível só contam contra o computador
$('adversario').onchange = function () {
    const online = $('adversario').value === 'jogador';
    $('primeiro').disabled = online;
    $('nivel').disabled = online;
};

// Comandos
$('btn-iniciar').onclick = function () {
    if ($('adversario').value === 'jogador') {
        if (!utilizador) return aviso('Entre com o seu nick e senha para jogar contra outro jogador.');
        return juntar();
    }
    const primeiro = $('primeiro').value === 'computador' ? PRETO : BRANCO;
    jogo = new Jogo(primeiro, $('nivel').value);
    aviso('');
    jogo.continuar();
};
$('btn-empate').onclick = () => jogo.empate();
$('btn-desistir').onclick = () => jogo.desistir();
$('btn-instrucoes').onclick = () => $('instrucoes').classList.remove('escondido');
// a classificação online pede-se sempre que se abre o painel, para estar atualizada
$('btn-classificacoes').onclick = function () {
    mostrarRanking();
    $('classificacoes').classList.remove('escondido');
};
for (const botao of document.querySelectorAll('.fechar'))
    botao.onclick = () => botao.parentElement.classList.add('escondido');

desenhar(new Tabuleiro());
mostrarClassificacao();
