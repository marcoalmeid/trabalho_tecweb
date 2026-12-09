// Servidor do Alquerque (3.ª fase de Tecnologias Web)

const http = require('http');
const fs = require('fs');
const url = require('url');
const { responder } = require('./respostas.js');
const utilizadores = require('./utilizadores.js');
const classificacoes = require('./classificacoes.js');
const partidas = require('./partidas.js');

const PORTA = 8115;

// Pedidos POST e a função que trata cada um
const FUNCOES = {
    '/register': utilizadores.register,
    '/ranking': classificacoes.ranking,
    '/join': partidas.join,
    '/leave': partidas.leave,
    '/draw': partidas.draw,
    '/notify': partidas.notify
};

// Só se servem os ficheiros do cliente (nunca os .json nem os módulos do servidor)
const ESTATICOS = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/estilos.css': 'estilos.css',
    '/jogo.js': 'jogo.js'
};

const TIPOS = {
    html: 'text/html; charset=utf-8',
    css: 'text/css; charset=utf-8',
    js: 'application/javascript; charset=utf-8'
};

function servirEstatico(caminho, response) {
    const ficheiro = ESTATICOS[caminho];
    if (!ficheiro) return responder(response, 404, { error: 'Unknown GET request' });
    fs.readFile(__dirname + '/' + ficheiro, (erro, conteudo) => {
        if (erro) return responder(response, 404, { error: 'Unknown GET request' });
        response.writeHead(200, { 'Content-Type': TIPOS[ficheiro.split('.')[1]] });
        response.end(conteudo);
    });
}

function tratarPedido(request, response) {
    const partes = url.parse(request.url, true);
    // no twserver, os pedidos podem chegar com o prefixo /grupo15
    let caminho = partes.pathname.replace('/grupo15', '');
    if (caminho === '') caminho = '/';

    if (request.method === 'GET') {
        if (caminho === '/update') return partidas.update(partes.query, request, response);
        return servirEstatico(caminho, response);
    }
    const funcao = FUNCOES[caminho];
    if (request.method !== 'POST' || !funcao) return responder(response, 404, { error: 'Unknown request' });

    let corpo = '';
    request.on('data', bocado => corpo += bocado);
    request.on('end', () => {
        let dados;
        try {
            dados = JSON.parse(corpo);
        } catch (erro) {
            return responder(response, 400, { error: 'Error parsing JSON request: ' + erro.message });
        }
        if (typeof dados !== 'object' || dados === null) return responder(response, 400, { error: 'Invalid JSON request' });
        funcao(dados, response);
    });
}

http.createServer(tratarPedido).listen(PORTA, () => {
    console.log('Servidor do Alquerque à escuta na porta ' + PORTA);
});
