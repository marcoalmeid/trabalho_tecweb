// Partidas online: join, update, notify, draw, leave e timeout de 2 minutos

const crypto = require('crypto');
const utilizadores = require('./utilizadores.js');
const classificacoes = require('./classificacoes.js');
const { BRANCO, PRETO, outraCor, igual, contem, Tabuleiro, paraPecas } = require('./regras.js');

const { validarObjeto, validarTexto } = utilizadores;
const { validarGrupo } = classificacoes;

const TEMPO_LIMITE = 2 * 60 * 1000; // 2 minutos por jogada
const CABECALHOS_SSE = {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*',
    'Connection': 'keep-alive'
};

const jogos = {};  // game -> jogo a decorrer ou à espera de adversário
const espera = {}; // group -> jogo à espera de adversário

function posicao(p) { return { row: p.l, column: p.c }; }

function adversarioDe(jogo, nick) {
    for (const jogador in jogo.players)
        if (jogador !== nick) return jogador;
}

function pertence(jogo, nick) {
    if (jogo.players) return jogo.players[nick] !== undefined;
    return jogo.initial === nick;
}

// Estado do jogo, enviado a cada jogada válida e a cada proposta de empate
function estado(jogo) {
    return {
        position: jogo.position,
        selected: jogo.selected,
        pieces: jogo.pieces,
        initial: jogo.initial,
        turn: jogo.turn,
        players: jogo.players,
        acceptedDraw: jogo.acceptedDraw
    };
}

function enviar(jogo, dados) {
    const mensagem = 'data: ' + JSON.stringify(dados) + '\n\n';
    for (const ligacao of jogo.ligacoes) ligacao.write(mensagem);
}

// Fim do jogo: regista o resultado (se já havia adversário), envia o winner e fecha as ligações.
// O vencedor é null num empate ou quando se sai na espera
function terminar(jogo, vencedor, dados) {
    clearTimeout(jogo.temporizador);
    delete jogos[jogo.id];
    if (jogo.players) {
        const nicks = Object.keys(jogo.players);
        classificacoes.registarJogo(jogo.group, nicks[0], nicks[1], vencedor);
    }
    dados.winner = vencedor;
    enviar(jogo, dados);
    for (const ligacao of jogo.ligacoes) ligacao.end();
}

// Quem tem a vez tem 2 minutos para jogar. Se não jogar, é como se fizesse leave
function reiniciarTemporizador(jogo) {
    clearTimeout(jogo.temporizador);
    jogo.temporizador = setTimeout(() => terminar(jogo, adversarioDe(jogo, jogo.turn), {}), TEMPO_LIMITE);
}

// Valida um pedido feito durante um jogo (nick, password e game). Se houver erro, responde e devolve null
function verificarPedido(dados, response, responder) {
    const erro = validarObjeto(dados) || validarTexto(dados, 'nick') || validarTexto(dados, 'password')
        || validarTexto(dados, 'game');
    if (erro) {
        responder(response, 400, { error: erro });
        return null;
    }
    if (!utilizadores.autenticar(dados.nick, dados.password)) {
        responder(response, 401, { error: 'User registered with a different password' });
        return null;
    }
    const jogo = jogos[dados.game];
    if (!jogo || !pertence(jogo, dados.nick)) {
        responder(response, 400, { error: 'Invalid game reference' });
        return null;
    }
    return jogo;
}

function validarPosicao(dados) {
    if (dados.position === undefined) return 'position is undefined';
    const pos = dados.position;
    if (!pos || typeof pos !== 'object') return 'Invalid position';
    for (const eixo of ['row', 'column']) {
        if (pos[eixo] === undefined) return 'position is missing ' + eixo;
        if (!Number.isInteger(pos[eixo])) return eixo + ' position is not an integer';
        if (pos[eixo] < 0) return eixo + ' position is negative';
        if (pos[eixo] > 4) return eixo + ' position is out of bounds';
    }
    return null;
}

function join(dados, response, responder) {
    const erro = validarObjeto(dados) || validarTexto(dados, 'nick') || validarTexto(dados, 'password')
        || validarGrupo(dados);
    if (erro) return responder(response, 400, { error: erro });
    if (!utilizadores.autenticar(dados.nick, dados.password))
        return responder(response, 401, { error: 'User registered with a different password' });

    const pendente = espera[dados.group];
    // quem já está à espera (por exemplo, depois de recarregar a página) recebe o mesmo jogo
    if (pendente && pendente.initial === dados.nick) return responder(response, 200, { game: pendente.id });

    if (pendente) {
        delete espera[dados.group];
        pendente.players = {};
        pendente.players[pendente.initial] = 'Blue';
        pendente.players[dados.nick] = 'Red';
        responder(response, 200, { game: pendente.id });
        enviar(pendente, estado(pendente));
        reiniciarTemporizador(pendente);
        return;
    }

    const tab = new Tabuleiro();
    const jogo = {
        id: crypto.createHash('md5').update(dados.nick + ':' + dados.group + ':' + Date.now()).digest('hex'),
        group: dados.group,
        initial: dados.nick, // tem as brancas do Tabuleiro (azuis no pieces) e começa a jogar
        players: null,       // null enquanto não há adversário
        turn: dados.nick,
        tab,
        pieces: paraPecas(tab), // só muda no fim de cada jogada
        selecionada: null,      // peça escolhida por quem tem a vez
        visitadas: null,        // casas por onde passou a captura em curso (null se não está a capturar)
        soprar: [],             // peças que quem tem a vez pode soprar
        position: null,
        selected: [],
        acceptedDraw: [],
        ligacoes: [],
        temporizador: null
    };
    jogos[jogo.id] = jogo;
    espera[dados.group] = jogo;
    responder(response, 200, { game: jogo.id });
}

function update(query, request, response, responder) {
    const erro = validarTexto(query, 'nick') || validarTexto(query, 'game');
    if (erro) return responder(response, 400, { error: erro });
    const jogo = jogos[query.game];
    if (!jogo || !pertence(jogo, query.nick)) return responder(response, 400, { error: 'Invalid game reference' });

    response.writeHead(200, CABECALHOS_SSE);
    jogo.ligacoes.push(response);
    request.on('close', () => {
        const i = jogo.ligacoes.indexOf(response);
        if (i > -1) jogo.ligacoes.splice(i, 1);
    });
    // o segundo jogador abre o update depois do join, por isso precisa logo do estado
    if (jogo.players) response.write('data: ' + JSON.stringify(estado(jogo)) + '\n\n');
}

// ---------------- Jogada ----------------
// Cada notify é uma casa: a peça a soprar (opcional), a peça a mover, o destino e, numa captura,
// os outros saltos e a última casa outra vez. Cada função devolve o erro, ou nada se a casa é válida

function jogar(jogo, p) {
    const cor = jogo.turn === jogo.initial ? BRANCO : PRETO;
    const casa = jogo.tab.casas[p.l][p.c];
    if (jogo.visitadas) return continuarCaptura(jogo, p);
    if (casa === cor) return escolherPeca(jogo, p);
    if (casa === null) return moverPeca(jogo, cor, p);
    return soprarPeca(jogo, p);
}

function soprarPeca(jogo, p) {
    if (jogo.selecionada) return 'final position already occupied';
    if (!contem(jogo.soprar, p)) return 'you cannot blow this piece away!';
    jogo.tab.casas[p.l][p.c] = null;
    jogo.soprar = [];
    jogo.selected = [posicao(p)];
}

// Clicar outra vez na peça escolhida larga-a
function escolherPeca(jogo, p) {
    if (igual(p, jogo.selecionada)) {
        jogo.selecionada = null;
        jogo.selected = [];
    } else {
        jogo.selecionada = p;
        jogo.selected = [posicao(p)];
    }
}

// Destino de um movimento simples ou primeiro salto de uma captura
function moverPeca(jogo, cor, p) {
    if (!jogo.selecionada) return 'no piece selected';
    const de = jogo.selecionada;
    const passo = jogo.tab.passos(de, null).find(x => igual(x.para, p));
    if (!passo) return 'Invalid move';

    if (passo.capturada) {
        jogo.tab.aplicar(passo);
        jogo.visitadas = [de, p];
        jogo.selecionada = p;
        jogo.selected.push(posicao(p));
        return;
    }
    // não capturou: o adversário pode soprar as peças que podiam ter capturado
    const podiam = jogo.tab.podemCapturar(cor);
    jogo.tab.aplicar(passo);
    mudarVez(jogo, podiam.map(q => igual(q, de) ? p : q));
    jogo.selected = [posicao(de), posicao(p)];
}

// A meio de uma captura: outro salto, ou a última casa outra vez para terminar a jogada.
// Se ainda podia saltar, o adversário pode soprar a peça
function continuarCaptura(jogo, p) {
    const saltos = jogo.tab.capturas(jogo.selecionada.l, jogo.selecionada.c, jogo.visitadas);
    if (igual(p, jogo.selecionada)) return mudarVez(jogo, saltos.length > 0 ? [p] : []);

    const salto = saltos.find(x => igual(x.para, p));
    if (!salto) return 'Invalid capture move';
    jogo.tab.aplicar(salto);
    jogo.visitadas.push(p);
    jogo.selecionada = p;
    jogo.selected.push(posicao(p));
}

// Fim da jogada: o pieces passa a ter o tabuleiro novo e a vez passa ao adversário
function mudarVez(jogo, sopro) {
    jogo.pieces = paraPecas(jogo.tab);
    jogo.turn = adversarioDe(jogo, jogo.turn);
    jogo.soprar = sopro;
    jogo.selecionada = null;
    jogo.visitadas = null;
    jogo.selected = [];
    reiniciarTemporizador(jogo);
}

// Vencedor depois de uma casa (null se o jogo continua). Ganha quem sopra a última peça do adversário,
// e perde quem tem a vez e não pode mover, capturar nem soprar (o que inclui ficar sem peças)
function vencedor(jogo) {
    const cor = jogo.turn === jogo.initial ? BRANCO : PRETO;
    if (jogo.tab.contar(outraCor(cor)) === 0) return jogo.turn;
    if (jogo.soprar.length === 0 && !jogo.tab.temJogadas(cor)) return adversarioDe(jogo, jogo.turn);
    return null;
}

function notify(dados, response, responder) {
    const jogo = verificarPedido(dados, response, responder);
    if (!jogo) return;
    const erro = validarPosicao(dados);
    if (erro) return responder(response, 400, { error: erro });
    if (!jogo.players) return responder(response, 400, { error: 'Game has not started yet' });
    if (dados.nick !== jogo.turn) return responder(response, 400, { error: 'not your turn to play' });

    const erroJogada = jogar(jogo, { l: dados.position.row, c: dados.position.column });
    if (erroJogada) return responder(response, 400, { error: erroJogada });
    responder(response, 200, {});
    jogo.position = dados.position;

    // a meio de uma captura o jogo nunca acaba: só quando se repete a última casa
    const fim = jogo.visitadas ? null : vencedor(jogo);
    if (fim === null) return enviar(jogo, estado(jogo));
    jogo.pieces = paraPecas(jogo.tab);
    terminar(jogo, fim, estado(jogo));
}

// O draw serve para propor e para aceitar, mesmo fora da vez. Empata quando os dois o fizerem
function draw(dados, response, responder) {
    const jogo = verificarPedido(dados, response, responder);
    if (!jogo) return;
    if (!jogo.players) return responder(response, 400, { error: 'Game has not started yet' });

    if (!jogo.acceptedDraw.includes(dados.nick)) jogo.acceptedDraw.push(dados.nick);
    responder(response, 200, {});
    if (jogo.acceptedDraw.length === 2) return terminar(jogo, null, estado(jogo));
    enviar(jogo, estado(jogo));
}

// Na espera, sair não tem consequências. Com o jogo a decorrer, ganha o adversário
function leave(dados, response, responder) {
    const jogo = verificarPedido(dados, response, responder);
    if (!jogo) return;
    responder(response, 200, {});
    if (!jogo.players) {
        delete espera[jogo.group];
        return terminar(jogo, null, {});
    }
    terminar(jogo, adversarioDe(jogo, dados.nick), {});
}

module.exports = { join, update, notify, draw, leave };
