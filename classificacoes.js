// Classificações (ranking) por grupo e persistência em JSON

const fs = require('fs');
const { validarObjeto } = require('./utilizadores.js');

const FICHEIRO = __dirname + '/classificacoes.json';

function carregar() {
    try {
        return JSON.parse(fs.readFileSync(FICHEIRO, 'utf8'));
    } catch (erro) {
        return {};
    }
}

const tabelas = carregar();

function guardar() {
    fs.writeFile(FICHEIRO, JSON.stringify(tabelas), erro => {
        if (erro) console.error('Erro ao gravar classificações:', erro);
    });
}

function validarGrupo(dados) {
    if (dados.group === undefined) return 'group is undefined';
    if (!Number.isInteger(dados.group) || dados.group <= 0) return "Invalid group '" + dados.group + "'";
    return null;
}

function registarJogo(group, jogador1, jogador2, vencedor) {
    if (!Object.hasOwn(tabelas, group)) tabelas[group] = {};
    const grupo = tabelas[group];
    for (const nick of [jogador1, jogador2]) {
        if (!Object.hasOwn(grupo, nick)) grupo[nick] = { nick, games: 0, victories: 0 };
        grupo[nick].games++;
        if (nick === vencedor) grupo[nick].victories++;
    }
    guardar();
}

function ranking(dados, response, responder) {
    const erro = validarObjeto(dados) || validarGrupo(dados);
    if (erro) return responder(response, 400, { error: erro });

    const grupo = Object.hasOwn(tabelas, dados.group) ? tabelas[dados.group] : {};
    const lista = Object.values(grupo)
        .map(r => ({ nick: r.nick, games: r.games, victories: r.victories }))
        .sort((a, b) => b.victories - a.victories || a.games - b.games)
        .slice(0, 10);

    responder(response, 200, { ranking: lista });
}

module.exports = { ranking, registarJogo, validarGrupo, carregar };
