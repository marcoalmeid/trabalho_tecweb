// Classificações (ranking) por grupo e persistência em classificacoes.json

const fs = require('fs');
const { responder } = require('./respostas.js');

const FICHEIRO = __dirname + '/classificacoes.json';

// group -> nick -> { nick, games, victories }. Da primeira vez o ficheiro ainda não existe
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
        if (erro) console.log('Erro ao gravar classificações: ' + erro.message);
    });
}

function validarGrupo(dados) {
    if (dados.group === undefined) return 'Undefined group';
    if (!Number.isInteger(dados.group) || dados.group <= 0) return "Invalid group '" + dados.group + "'";
    return null;
}

// Chamada no fim de cada jogo online. O vencedor é null num empate
function registarJogo(group, jogador1, jogador2, vencedor) {
    if (!tabelas[group]) tabelas[group] = {};
    const grupo = tabelas[group];
    for (const nick of [jogador1, jogador2]) {
        if (!grupo[nick]) grupo[nick] = { nick, games: 0, victories: 0 };
        grupo[nick].games++;
        if (nick === vencedor) grupo[nick].victories++;
    }
    guardar();
}

// Os 10 jogadores do grupo com mais vitórias (com o mesmo número de vitórias, primeiro quem tem menos jogos)
function ranking(dados, response) {
    const erro = validarGrupo(dados);
    if (erro) return responder(response, 400, { error: erro });

    const grupo = tabelas[dados.group] || {};
    const lista = [];
    for (const nick in grupo) lista.push(grupo[nick]);
    lista.sort((a, b) => b.victories - a.victories || a.games - b.games);
    responder(response, 200, { ranking: lista.slice(0, 10) });
}

module.exports = { ranking, registarJogo, validarGrupo };
