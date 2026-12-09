// Respostas JSON, com os mesmos cabeçalhos do twserver

const CABECALHOS = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*'
};

function responder(response, estado, objeto) {
    response.writeHead(estado, CABECALHOS);
    response.end(JSON.stringify(objeto));
}

module.exports = { responder };
