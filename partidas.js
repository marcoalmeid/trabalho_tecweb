// Gestão das partidas online: join, update, notify, draw, leave e timeout

const crypto = require('crypto');
const utilizadores = require('./utilizadores.js');
const classificacoes = require('./classificacoes.js');
const regras = require('./regras.js');

const { validarObjeto, validarTexto } = utilizadores;
const { validarGrupo } = classificacoes;
const { BRANCO, PRETO, outraCor, igual, contem, Tabuleiro, paraPecas } = regras;

const TEMPO_LIMITE = 2 * 60 * 1000; // 2 minutos por jogada
const CABECALHOS_SSE = {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*',
    'Connection': 'keep-alive'
};

const jogos = {};  // gameId -> estado do jogo
const espera = {}; // group -> jogo à espera de segundo jogador
let sequencia = 0;

function gerarId(nick, group) {
    sequencia++;
    return crypto.createHash('md5')
        .update(nick + ':' + group + ':' + Date.now() + ':' + sequencia)
        .digest('hex');
}

function estadoAtual(jogo) {
    const estado = {
        pieces: jogo.pieces,
        initial: jogo.initial,
        turn: jogo.turn,
        players: jogo.players
    };
    if (jogo.acceptedDraw.length > 0) estado.acceptedDraw = [...jogo.acceptedDraw];
    return estado;
}

function enviar(jogo, dados) {
    const mensagem = 'data: ' + JSON.stringify(dados) + '\n\n';
    for (const ligacao of [...jogo.ligacoes]) ligacao.write(mensagem);
}

function fecharLigacoes(jogo) {
    for (const ligacao of [...jogo.ligacoes]) ligacao.end();
    jogo.ligacoes = [];
}

function finalizar(jogo, vencedor, extra = {}) {
    if (jogo.terminado) return;
    jogo.terminado = true;
    clearTimeout(jogo.temporizador);
    jogo.temporizador = null;
    if (jogo.players) {
        const [j1, j2] = Object.keys(jogo.players);
        classificacoes.registarJogo(jogo.group, j1, j2, vencedor);
    }
    enviar(jogo, Object.assign(extra, { winner: vencedor }));
    fecharLigacoes(jogo);
}

function desistir(jogo, nick) {
    if (!jogo.players) {
        if (espera[jogo.group] === jogo) delete espera[jogo.group];
        return finalizar(jogo, null);
    }
    finalizar(jogo, adversarioDe(jogo, nick));
}

function reiniciarTemporizador(jogo) {
    clearTimeout(jogo.temporizador);
    jogo.temporizador = setTimeout(() => {
        if (!jogo.terminado) desistir(jogo, jogo.turn);
    }, TEMPO_LIMITE);
}

function validarPosicao(dados) {
    if (dados.position === undefined) return 'position is undefined';
    const pos = dados.position;
    if (!pos || typeof pos !== 'object' || Array.isArray(pos)) return 'Invalid position';
    for (const eixo of ['row', 'column']) {
        if (pos[eixo] === undefined) return 'position is missing ' + eixo;
        if (!Number.isInteger(pos[eixo])) return eixo + ' position is not an integer';
        if (pos[eixo] < 0) return eixo + ' position is negative';
        if (pos[eixo] > 4) return eixo + ' position is out of bounds';
    }
    return null;
}

function validarCredenciais(dados, extra, response, responder) {
    const erro = validarObjeto(dados) || validarTexto(dados, 'nick') || validarTexto(dados, 'password') || extra(dados);
    if (erro) {
        responder(response, 400, { error: erro });
        return false;
    }
    if (!utilizadores.autenticar(dados.nick, dados.password)) {
        responder(response, 401, { error: 'User registered with a different password' });
        return false;
    }
    return true;
}

function jogadorPertence(jogo, nick) {
    if (jogo.players) return Object.hasOwn(jogo.players, nick);
    return jogo.initial === nick;
}

function adversarioDe(jogo, nick) {
    for (const jogador in jogo.players)
        if (jogador !== nick) return jogador;
    return null;
}

function join(dados, response, responder) {
    if (!validarCredenciais(dados, validarGrupo, response, responder)) return;

    const pendente = espera[dados.group];
    if (pendente) {
        if (pendente.initial === dados.nick)
            return responder(response, 400, { error: 'Already waiting for an opponent' });

        delete espera[dados.group];
        pendente.players = { [pendente.initial]: 'Blue', [dados.nick]: 'Red' };
        pendente.turn = pendente.initial;
        pendente.tab = new Tabuleiro();
        pendente.pieces = paraPecas(pendente.tab);
        responder(response, 200, { game: pendente.id });
        enviar(pendente, estadoAtual(pendente));
        reiniciarTemporizador(pendente);
        return;
    }

    const id = gerarId(dados.nick, dados.group);
    const jogo = {
        id,
        group: dados.group,
        initial: dados.nick,
        players: null,
        turn: null,
        tab: null,
        tabTurno: null,
        pieces: null,
        selecionada: null,
        visitadas: null,
        soprar: [],
        soprou: false,
        selected: [],
        acceptedDraw: [],
        ligacoes: [],
        temporizador: null,
        terminado: false
    };
    jogos[id] = jogo;
    espera[dados.group] = jogo;
    responder(response, 200, { game: id });
}

function update(query, request, response, responder) {
    const erro = validarTexto(query, 'nick') || validarTexto(query, 'game');
    if (erro) return responder(response, 400, { error: erro });

    const jogo = Object.hasOwn(jogos, query.game) ? jogos[query.game] : null;
    if (!jogo || jogo.terminado || !jogadorPertence(jogo, query.nick))
        return responder(response, 400, { error: 'Invalid game reference' });

    response.writeHead(200, CABECALHOS_SSE);
    jogo.ligacoes.push(response);
    request.on('close', () => {
        const i = jogo.ligacoes.indexOf(response);
        if (i !== -1) jogo.ligacoes.splice(i, 1);
    });

    // O segundo jogador só abre o update depois do join, pelo que precisa logo do estado inicial
    if (jogo.players) response.write('data: ' + JSON.stringify(estadoAtual(jogo)) + '\n\n');
}

function terminarJogada(jogo, pos, dadosPos, sopro, nickAtual, corAtual) {
    const adversario = adversarioDe(jogo, nickAtual);
    const corAdversario = outraCor(corAtual);
    jogo.tab = jogo.tabTurno;
    jogo.tabTurno = null;
    jogo.pieces = paraPecas(jogo.tab);
    jogo.selecionada = null;
    jogo.visitadas = null;
    jogo.soprar = sopro;
    jogo.soprou = false;
    jogo.selected = [];
    jogo.turn = adversario;

    const base = {
        position: dadosPos,
        selected: [],
        pieces: jogo.pieces,
        turn: jogo.turn,
        players: jogo.players
    };

    if (jogo.tab.contar(corAdversario) === 0
        || (jogo.soprar.length === 0 && jogo.tab.jogadas(corAdversario).length === 0)) {
        return finalizar(jogo, nickAtual, base);
    }

    reiniciarTemporizador(jogo);
    enviar(jogo, base);
}

function notify(dados, response, responder) {
    if (!validarCredenciais(dados, d => validarTexto(d, 'game') || validarPosicao(d), response, responder)) return;

    const jogo = Object.hasOwn(jogos, dados.game) ? jogos[dados.game] : null;
    if (!jogo || jogo.terminado || !jogadorPertence(jogo, dados.nick))
        return responder(response, 400, { error: 'Invalid game reference' });
    if (!jogo.players)
        return responder(response, 400, { error: 'Game has not started yet' });
    if (dados.nick !== jogo.turn)
        return responder(response, 400, { error: 'not your turn to play' });

    const cor = dados.nick === jogo.initial ? BRANCO : PRETO;
    const p = { l: dados.position.row, c: dados.position.column };
    if (!jogo.tabTurno) jogo.tabTurno = jogo.tab.copiar();

    // Passos 4 e 5: a meio de uma captura múltipla, continuar a saltar ou repetir a última casa
    if (jogo.visitadas) {
        if (igual(p, jogo.selecionada)) {
            const podiaContinuar = jogo.tabTurno.capturas(p.l, p.c, jogo.visitadas).length > 0;
            responder(response, 200, {});
            return terminarJogada(jogo, p, dados.position, podiaContinuar ? [p] : [], dados.nick, cor);
        }
        const salto = jogo.tabTurno.capturas(jogo.selecionada.l, jogo.selecionada.c, jogo.visitadas)
            .find(m => igual(m.para, p));
        if (!salto) return responder(response, 400, { error: 'Invalid capture move' });

        jogo.tabTurno.aplicar(salto);
        jogo.visitadas.push(p);
        jogo.selecionada = p;
        jogo.selected.push(dados.position);
        responder(response, 200, {});
        return enviar(jogo, {
            position: dados.position,
            selected: [...jogo.selected],
            pieces: jogo.pieces,
            turn: jogo.turn,
            players: jogo.players
        });
    }

    const casa = jogo.tabTurno.casas[p.l][p.c];

    // Passo 1: soprar uma peça do adversário (só no início da jogada e no máximo uma)
    if (casa === outraCor(cor)) {
        if (jogo.selecionada)
            return responder(response, 400, { error: 'final position already occupied' });
        if (jogo.soprou || !contem(jogo.soprar, p))
            return responder(response, 400, { error: 'you cannot blow this piece away!' });

        jogo.tabTurno.casas[p.l][p.c] = null;
        jogo.soprar = [];
        jogo.soprou = true;
        jogo.selected = [dados.position];
        responder(response, 200, {});

        const adversario = adversarioDe(jogo, dados.nick);
        const base = {
            position: dados.position,
            selected: [...jogo.selected],
            pieces: jogo.pieces,
            turn: jogo.turn,
            players: jogo.players
        };
        if (jogo.tabTurno.contar(outraCor(cor)) === 0) {
            jogo.pieces = paraPecas(jogo.tabTurno);
            base.pieces = jogo.pieces;
            return finalizar(jogo, dados.nick, base);
        }
        if (jogo.tabTurno.jogadas(cor).length === 0) {
            jogo.pieces = paraPecas(jogo.tabTurno);
            base.pieces = jogo.pieces;
            return finalizar(jogo, adversario, base);
        }
        return enviar(jogo, base);
    }

    // Passo 2: escolher ou largar uma peça própria
    if (casa === cor) {
        if (igual(p, jogo.selecionada)) {
            jogo.selecionada = null;
            jogo.selected = [];
        } else {
            jogo.selecionada = p;
            jogo.selected = [dados.position];
        }
        responder(response, 200, {});
        return enviar(jogo, {
            position: dados.position,
            selected: [...jogo.selected],
            pieces: jogo.pieces,
            turn: jogo.turn,
            players: jogo.players
        });
    }

    // Passo 3: casa livre de destino (movimento simples ou primeiro salto de captura)
    if (!jogo.selecionada)
        return responder(response, 400, { error: 'no piece selected' });

    const simples = jogo.tabTurno.movimentos(jogo.selecionada.l, jogo.selecionada.c)
        .find(m => igual(m.para, p));
    if (simples) {
        const podiam = jogo.tabTurno.podemCapturar(cor);
        jogo.tabTurno.aplicar(simples);
        const sopro = podiam.map(q => igual(q, simples.de) ? simples.para : q);
        responder(response, 200, {});
        return terminarJogada(jogo, p, dados.position, sopro, dados.nick, cor);
    }

    const captura = jogo.tabTurno.capturas(jogo.selecionada.l, jogo.selecionada.c)
        .find(m => igual(m.para, p));
    if (!captura)
        return responder(response, 400, { error: 'Invalid move' });

    const de = jogo.selecionada;
    jogo.tabTurno.aplicar(captura);
    jogo.visitadas = [de, p];
    jogo.selecionada = p;
    jogo.selected = [{ row: de.l, column: de.c }, dados.position];
    responder(response, 200, {});
    enviar(jogo, {
        position: dados.position,
        selected: [...jogo.selected],
        pieces: jogo.pieces,
        turn: jogo.turn,
        players: jogo.players
    });
}

function draw(dados, response, responder) {
    if (!validarCredenciais(dados, d => validarTexto(d, 'game'), response, responder)) return;

    const jogo = Object.hasOwn(jogos, dados.game) ? jogos[dados.game] : null;
    if (!jogo || jogo.terminado || !jogadorPertence(jogo, dados.nick))
        return responder(response, 400, { error: 'Invalid game reference' });
    if (!jogo.players)
        return responder(response, 400, { error: 'Game has not started yet' });

    if (!jogo.acceptedDraw.includes(dados.nick)) jogo.acceptedDraw.push(dados.nick);
    responder(response, 200, {});

    if (jogo.acceptedDraw.length === 2)
        return finalizar(jogo, null, { acceptedDraw: [...jogo.acceptedDraw] });

    enviar(jogo, { acceptedDraw: [...jogo.acceptedDraw] });
}

function leave(dados, response, responder) {
    if (!validarCredenciais(dados, d => validarTexto(d, 'game'), response, responder)) return;

    const jogo = Object.hasOwn(jogos, dados.game) ? jogos[dados.game] : null;
    if (!jogo || jogo.terminado || !jogadorPertence(jogo, dados.nick))
        return responder(response, 400, { error: 'Invalid game reference' });

    responder(response, 200, {});
    desistir(jogo, dados.nick);
}

module.exports = {
    join, update, notify, draw, leave, validarPosicao,
    enviar, fecharLigacoes, finalizar, adversarioDe, TEMPO_LIMITE, jogos, espera
};
