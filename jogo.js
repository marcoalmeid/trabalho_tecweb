/**
 * Jogo do Alquerque vs Inteligência Artificial (Minimax)
 */

const BOARD_SIZE = 5;
const WHITE = 'W';
const BLACK = 'B';
const EMPTY = null;

const graph = {};
let board = [];
let currentPlayer = WHITE;
let selectedPiece = null;
let currentMustContinueFrom = null;
let gameOver = false;
const vsAI = true; // Forçado para jogar sempre contra IA

function initGraph() {
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            const key = `${r},${c}`;
            graph[key] = [];
            const orthogonalDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
            orthogonalDirs.forEach(([dr, dc]) => {
                const nr = r + dr, nc = c + dc;
                if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) graph[key].push({ r: nr, c: nc, dr, dc });
            });
            if ((r + c) % 2 === 0) {
                const diagonalDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
                diagonalDirs.forEach(([dr, dc]) => {
                    const nr = r + dr, nc = c + dc;
                    if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) graph[key].push({ r: nr, c: nc, dr, dc });
                });
            }
        }
    }
}

function setupBoard() {
    board = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(EMPTY));
    for (let r = 0; r < 2; r++) for (let c = 0; c < BOARD_SIZE; c++) board[r][c] = BLACK;
    board[2][0] = BLACK; board[2][1] = BLACK; board[2][2] = EMPTY; board[2][3] = WHITE; board[2][4] = WHITE;
    for (let r = 3; r < 5; r++) for (let c = 0; c < BOARD_SIZE; c++) board[r][c] = WHITE;
    currentPlayer = WHITE;
    selectedPiece = null;
    currentMustContinueFrom = null;
    gameOver = false;
}

// Funções de busca de movimentos
function getCapturesForState(b, r, c, player) {
    const opponent = player === WHITE ? BLACK : WHITE;
    const captures = [];
    const neighbors = graph[`${r},${c}`] || [];
    for (const n of neighbors) {
        if (b[n.r][n.c] === opponent) {
            const landingR = n.r + n.dr, landingC = n.c + n.dc;
            if (landingR >= 0 && landingR < BOARD_SIZE && landingC >= 0 && landingC < BOARD_SIZE && b[landingR][landingC] === EMPTY) {
                captures.push({ fromR: r, fromC: c, toR: landingR, toC: landingC, capturedR: n.r, capturedC: n.c });
            }
        }
    }
    return captures;
}

function getSimpleMovesForState(b, r, c, player) {
    const moves = [];
    const neighbors = graph[`${r},${c}`] || [];
    for (const n of neighbors) {
        if (b[n.r][n.c] === EMPTY) {
            // Impedir movimento para trás dependendo do jogador:
            // Brancas (WHITE) movem-se para cima (linhas menores), logo n.r > r é para trás
            if (player === WHITE && n.r > r) continue; 
            // Pretas (BLACK) movem-se para baixo (linhas maiores), logo n.r < r é para trás
            if (player === BLACK && n.r < r) continue;

            moves.push({ fromR: r, fromC: c, toR: n.r, toC: n.c });
        }
    }
    return moves;
}

function getCapturesFor(r, c) { return getCapturesForState(board, r, c, board[r][c]); }
function getSimpleMovesFor(r, c) { return getSimpleMovesForState(board, r, c, board[r][c]); }

function getAllCapturesForPlayer(player) {
    let captures = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (board[r][c] === player) captures = captures.concat(getCapturesFor(r, c));
        }
    }
    return captures;
}

function getAvailableMoves(r, c) {
    if (board[r][c] !== currentPlayer) return [];
    if (currentMustContinueFrom) {
        if (currentMustContinueFrom.r !== r || currentMustContinueFrom.c !== c) return [];
        return getCapturesFor(r, c);
    }
    const allPlayerCaptures = getAllCapturesForPlayer(currentPlayer);
    if (allPlayerCaptures.length > 0) return getCapturesFor(r, c);
    return getSimpleMovesFor(r, c);
}

// -------------------------------------------------------------------------------------
// LÓGICA DA IA (MINIMAX COM ALPHA-BETA)
// -------------------------------------------------------------------------------------
function cloneBoard(b) { return b.map(row => [...row]); }

function getFullTurnsForPiece(b, r, c, player, isConsecutive) {
    let moves = isConsecutive ? getCapturesForState(b, r, c, player) : 
                (getCapturesForState(b, r, c, player).length > 0 ? getCapturesForState(b, r, c, player) : getSimpleMovesForState(b, r, c, player));

    
    if (moves.length === 0) return [];
    
    let fullTurns = [];
    for (let m of moves) {
        let nb = cloneBoard(b);
        nb[m.toR][m.toC] = player;
        nb[m.fromR][m.fromC] = EMPTY;
        if (m.capturedR !== undefined) {
            nb[m.capturedR][m.capturedC] = EMPTY;
            let nextCaps = getCapturesForState(nb, m.toR, m.toC, player);
            if (nextCaps.length > 0) {
                let subTurns = getFullTurnsForPiece(nb, m.toR, m.toC, player, true);
                for (let sub of subTurns) fullTurns.push([m, ...sub]);
                continue;
            }
        }
        fullTurns.push([m]);
    }
    return fullTurns;
}

function getAllPossibleTurns(b, player, mustContinueFromObj) {
    if (mustContinueFromObj) return getFullTurnsForPiece(b, mustContinueFromObj.r, mustContinueFromObj.c, player, true);
    
    let allTurns = [];
    let anyCapture = false;
    for(let r=0; r<BOARD_SIZE; r++) {
        for(let c=0; c<BOARD_SIZE; c++) {
            if(b[r][c] === player && getCapturesForState(b, r, c, player).length > 0) anyCapture = true;
        }
    }

    for(let r=0; r<BOARD_SIZE; r++) {
        for(let c=0; c<BOARD_SIZE; c++) {
            if(b[r][c] === player) {
                if(anyCapture) {
                    let caps = getCapturesForState(b, r, c, player);
                    if(caps.length > 0) allTurns.push(...getFullTurnsForPiece(b, r, c, player, true));
                } else {
                    let moves = getSimpleMovesForState(b, r, c, player);
                    for(let m of moves) allTurns.push([m]);
                }
                
            }
        }
    }
    return allTurns;
}

function applyTurn(b, turnMoves, player) {
    let nb = cloneBoard(b);
    for (let m of turnMoves) {
        nb[m.toR][m.toC] = player;
        nb[m.fromR][m.fromC] = EMPTY;
        if (m.capturedR !== undefined) nb[m.capturedR][m.capturedC] = EMPTY;
    }
    return nb;
}

function minimax(b, depth, alpha, beta, isMaximizing, player, mustContinueFromObj) {
    let white = 0, black = 0;
    for(let r=0; r<BOARD_SIZE; r++) {
        for(let c=0; c<BOARD_SIZE; c++) {
            if(b[r][c] === WHITE) white++;
            if(b[r][c] === BLACK) black++;
        }
    }

    if (white === 0) return 1000 + depth;
    if (black === 0) return -1000 - depth;
    if (depth === 0) return black - white;

    let validTurns = getAllPossibleTurns(b, player, mustContinueFromObj);
    if (validTurns.length === 0) return isMaximizing ? -1000 : 1000;

    if (isMaximizing) {
        let maxEval = -Infinity;
        for (let turn of validTurns) {
            let nb = applyTurn(b, turn, player);
            let ev = minimax(nb, depth - 1, alpha, beta, false, player === WHITE ? BLACK : WHITE, null);
            maxEval = Math.max(maxEval, ev);
            alpha = Math.max(alpha, ev);
            if (beta <= alpha) break;
        }
        return maxEval;
    } else {
        let minEval = Infinity;
        for (let turn of validTurns) {
            let nb = applyTurn(b, turn, player);
            let ev = minimax(nb, depth - 1, alpha, beta, true, player === WHITE ? BLACK : WHITE, null);
            minEval = Math.min(minEval, ev);
            beta = Math.min(beta, ev);
            if (beta <= alpha) break;
        }
        return minEval;
    }
}

function makeAIMove() {
    if (gameOver) return;
    document.getElementById('game-status').innerText = "A IA está a pensar...";
    
    setTimeout(() => {
        let validTurns = getAllPossibleTurns(board, BLACK, currentMustContinueFrom);
        if (validTurns.length === 0) return;

        let bestTurn = validTurns[0];
        if (validTurns.length > 1) {
            let bestValue = -Infinity;
            for (let turn of validTurns) {
                let nextBoard = applyTurn(board, turn, BLACK);
                let moveVal = minimax(nextBoard, 4, -Infinity, Infinity, false, WHITE, null);
                moveVal += Math.random() * 0.05; 
                if (moveVal > bestValue) {
                    bestValue = moveVal;
                    bestTurn = turn;
                }
            }
        }
        executeMove(bestTurn[0]);
    }, 100);
}

// -------------------------------------------------------------------------------------
// EXECUÇÃO DO JOGO
// -------------------------------------------------------------------------------------
function executeMove(move) {
    board[move.toR][move.toC] = currentPlayer;
    board[move.fromR][move.fromC] = EMPTY;

    if (move.capturedR !== undefined) {
        board[move.capturedR][move.capturedC] = EMPTY;
        const nextCaptures = getCapturesFor(move.toR, move.toC);
        if (nextCaptures.length > 0) {
            currentMustContinueFrom = { r: move.toR, c: move.toC };
            selectedPiece = { r: move.toR, c: move.toC };
            renderUI();
            if (vsAI && currentPlayer === BLACK && !gameOver) setTimeout(makeAIMove, 600);
            return;
        }
    }

    currentMustContinueFrom = null;
    selectedPiece = null;
    currentPlayer = currentPlayer === WHITE ? BLACK : WHITE;

    renderUI();
    if (checkGameOver()) return;

    if (vsAI && currentPlayer === BLACK && !gameOver) {
        setTimeout(makeAIMove, 600);
    }
}

function countPieces() {
    let white = 0, black = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (board[r][c] === WHITE) white++;
            if (board[r][c] === BLACK) black++;
        }
    }
    return { white, black };
}

function checkGameOver() {
    const counts = countPieces();
    
    if (counts.white === 1 && counts.black === 1) { 
        endGame(null, "Empate! Resta apenas 1 peça a cada jogador."); 
        return true; 
    }

    if (counts.white === 0) { endGame(BLACK, "A IA (Pretas) capturou todas as suas peças!"); return true; }
    if (counts.black === 0) { endGame(WHITE, "Você (Brancas) capturou todas as peças da IA!"); return true; }

    let hasMove = false;
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (board[r][c] === currentPlayer) {
                if (getAvailableMoves(r, c).length > 0) { hasMove = true; break; }
            }
        }
        if (hasMove) break;
    }

    if (!hasMove) {
        const winner = currentPlayer === WHITE ? BLACK : WHITE;
        endGame(winner, `${currentPlayer === WHITE ? 'Você está' : 'A IA está'} sem movimentos! Vitória das ${winner === WHITE ? 'Brancas (Você)' : 'Pretas (IA)'}!`);
        return true;
    }
    return false;
}

function endGame(winner, message) {
    gameOver = true;
    if (winner === null) {
        document.getElementById('turn-text').innerHTML = `🤝 <strong>Empate!</strong>`;
    } else {
        const winnerName = winner === WHITE ? "Brancas" : "Pretas";
        document.getElementById('turn-text').innerHTML = `🏆 <strong>Vitória das ${winnerName}!</strong>`;
    }
    document.getElementById('game-status').innerText = message;
}

// -------------------------------------------------------------------------------------
// INTERFACE GRÁFICA
// -------------------------------------------------------------------------------------
function renderBoardLines() {
    const svg = document.getElementById('board-lines');
    svg.innerHTML = '';
    const step = 100;
    for (let i = 0; i < 5; i++) {
        const pos = i * step;
        svg.innerHTML += `<line x1="0" y1="${pos}" x2="400" y2="${pos}" />`;
        svg.innerHTML += `<line x1="${pos}" y1="0" x2="${pos}" y2="400" />`;
    }
    svg.innerHTML += `<line x1="0" y1="0" x2="400" y2="400" />`;
    svg.innerHTML += `<line x1="400" y1="0" x2="0" y2="400" />`;
    svg.innerHTML += `<line x1="200" y1="0" x2="400" y2="200" />`;
    svg.innerHTML += `<line x1="400" y1="200" x2="200" y2="400" />`;
    svg.innerHTML += `<line x1="200" y1="400" x2="0" y2="200" />`;
    svg.innerHTML += `<line x1="0" y1="200" x2="200" y2="0" />`;
    svg.innerHTML += `<line x1="0" y1="200" x2="200" y2="0" />`;
    svg.innerHTML += `<line x1="200" y1="0" x2="400" y2="200" />`;
    svg.innerHTML += `<line x1="0" y1="200" x2="200" y2="400" />`;
    svg.innerHTML += `<line x1="200" y1="400" x2="400" y2="200" />`;
}

function renderUI() {
    const boardEl = document.getElementById('board');
    boardEl.innerHTML = '';

    const counts = countPieces();
    document.getElementById('count-white').innerText = `${counts.white} peças`;
    document.getElementById('count-black').innerText = `${counts.black} peças`;

    const cardWhite = document.getElementById('card-white');
    const cardBlack = document.getElementById('card-black');

    if (currentPlayer === WHITE) {
        cardWhite.classList.add('active'); cardBlack.classList.remove('active');
        if (!gameOver) document.getElementById('turn-text').innerHTML = 'Vez das: <strong>Brancas (Você)</strong>';
    } else {
        cardBlack.classList.add('active'); cardWhite.classList.remove('active');
        if (!gameOver) document.getElementById('turn-text').innerHTML = `Vez das: <strong>Pretas (IA)</strong>`;
    }

    const allCaptures = getAllCapturesForPlayer(currentPlayer);
    if (!gameOver) {
        const statusEl = document.getElementById('game-status');
        if (vsAI && currentPlayer === BLACK) {
            // gerido pela função makeAIMove
        } else if (currentMustContinueFrom) {
            statusEl.innerText = "Captura contínua! Faça o próximo salto.";
        } else if (allCaptures.length > 0) {
            statusEl.innerText = "Captura obrigatória disponível!";
        } else {
            statusEl.innerText = "";
        }
    }

    const mustCapturePieces = new Set();
    if (allCaptures.length > 0) allCaptures.forEach(c => mustCapturePieces.add(`${c.fromR},${c.fromC}`));
    const availableMoves = selectedPiece ? getAvailableMoves(selectedPiece.r, selectedPiece.c) : [];

    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            const cell = document.createElement('div');
            cell.className = 'cell';
            // Alinha a célula exatamente em cima da interseção baseando-se no seu r(row) e c(col)
            cell.style.left = `${c * 25}%`;
            cell.style.top = `${r * 25}%`;

            const dot = document.createElement('div');
            dot.className = 'intersection-point';
            cell.appendChild(dot);

            const validMove = availableMoves.find(m => m.toR === r && m.toC === c);
            if (validMove) {
                const moveHint = document.createElement('div');
                moveHint.className = 'valid-move' + (validMove.capturedR !== undefined ? ' valid-capture' : '');
                cell.appendChild(moveHint);
            }

            const pieceType = board[r][c];
            if (pieceType) {
                const piece = document.createElement('div');
                piece.className = `piece ${pieceType === WHITE ? 'white' : 'black'}`;
                if (selectedPiece && selectedPiece.r === r && selectedPiece.c === c) piece.classList.add('selected');
                if (mustCapturePieces.has(`${r},${c}`) && !currentMustContinueFrom) piece.classList.add('must-capture');
                cell.appendChild(piece);
            }

            cell.addEventListener('click', () => handleCellClick(r, c));
            boardEl.appendChild(cell);
        }
    }
}

function handleCellClick(r, c) {
    if (gameOver) return;
    if (vsAI && currentPlayer === BLACK) return; // Bloqueia cliques do humano durante a vez da IA

    if (board[r][c] === currentPlayer) {
        if (currentMustContinueFrom) {
            if (currentMustContinueFrom.r === r && currentMustContinueFrom.c === c) {
                selectedPiece = { r, c }; renderUI();
            }
            return;
        }
        selectedPiece = { r, c };
        renderUI();
        return;
    }

    if (selectedPiece && board[r][c] === EMPTY) {
        const moves = getAvailableMoves(selectedPiece.r, selectedPiece.c);
        const chosenMove = moves.find(m => m.toR === r && m.toC === c);
        if (chosenMove) executeMove(chosenMove);
    }
}

function initGame() {
    initGraph();
    setupBoard();
    renderBoardLines();
    renderUI();

    document.getElementById('btn-reset').addEventListener('click', () => { setupBoard(); renderUI(); });
    
    const modal = document.getElementById('rules-modal');
    document.getElementById('btn-rules').addEventListener('click', () => modal.classList.remove('hidden'));
    document.getElementById('close-modal').addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });
}

// Inicia de forma robusta
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGame);
} else {
    initGame();
}
