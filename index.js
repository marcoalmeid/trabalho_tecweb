// Servidor do Alquerque (3.ª fase de Tecnologias Web)

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const utilizadores = require('./utilizadores.js');
const classificacoes = require('./classificacoes.js');
const partidas = require('./partidas.js');

const PORTA = 8115;
const CABECALHOS = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*'
};

// Apenas os ficheiros estáticos do cliente podem ser servidos (nunca os .json nem os módulos do servidor)
const ESTATICOS = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/estilos.css': 'estilos.css',
    '/jogo.js': 'jogo.js'
};

const TIPOS = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8'
};

function responder(response, estado, objeto) {
    response.writeHead(estado, CABECALHOS);
    response.end(JSON.stringify(objeto));
}

function servirEstatico(caminho, response) {
    if (!Object.hasOwn(ESTATICOS, caminho))
        return responder(response, 404, { error: 'Unknown GET request' });

    const ficheiro = path.normalize(ESTATICOS[caminho]);
    const destino = path.join(__dirname, ficheiro);
    const tipo = TIPOS[path.extname(ficheiro)];

    fs.readFile(destino, (erro, conteudo) => {
        if (erro) return responder(response, 404, { error: 'Unknown GET request' });
        response.writeHead(200, { 'Content-Type': tipo, 'Access-Control-Allow-Origin': '*' });
        response.end(conteudo);
    });
}

// Se o encaminhamento do twserver mantiver o prefixo /grupo15, remove-se antes de escolher a rota
function obterCaminho(urlPedido) {
    const partes = new URL(urlPedido, 'http://localhost');
    const caminho = partes.pathname.replace(/^\/grupo15(?=\/|$)/, '') || '/';
    const query = Object.fromEntries(partes.searchParams);
    return { caminho, query };
}

function lerCorpo(request, callback) {
    let corpo = '';
    request.on('data', bocado => corpo += bocado);
    request.on('end', () => {
        try {
            callback(null, JSON.parse(corpo));
        } catch (erro) {
            callback(erro);
        }
    });
}

function tratarPedido(request, response) {
    const { caminho, query } = obterCaminho(request.url);

    if (request.method === 'GET') {
        if (caminho === '/update') return partidas.update(query, request, response, responder);
        return servirEstatico(caminho, response);
    }

    if (request.method === 'POST') {
        return lerCorpo(request, (erro, dados) => {
            if (erro) return responder(response, 400, { error: 'Error parsing JSON request: ' + erro.message });
            switch (caminho) {
                case '/register': return utilizadores.register(dados, response, responder);
                case '/ranking': return classificacoes.ranking(dados, response, responder);
                case '/join': return partidas.join(dados, response, responder);
                case '/leave': return partidas.leave(dados, response, responder);
                case '/draw': return partidas.draw(dados, response, responder);
                case '/notify': return partidas.notify(dados, response, responder);
                default: return responder(response, 404, { error: 'Unknown POST request' });
            }
        });
    }

    responder(response, 404, { error: 'Unknown request' });
}

const servidor = http.createServer(tratarPedido);

if (require.main === module) {
    servidor.listen(PORTA, () => {
        console.log('Servidor do Alquerque à escuta na porta ' + PORTA);
    });
}

module.exports = { servidor, tratarPedido, responder };
