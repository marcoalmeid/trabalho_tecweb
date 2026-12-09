// Utilizadores: register, autenticação e persistência em utilizadores.json

const fs = require('fs');
const crypto = require('crypto');
const { responder } = require('./respostas.js');

const FICHEIRO = __dirname + '/utilizadores.json';

// nick -> hash da senha. Da primeira vez o ficheiro ainda não existe e começa-se vazio
function carregar() {
    try {
        return JSON.parse(fs.readFileSync(FICHEIRO, 'utf8'));
    } catch (erro) {
        return {};
    }
}

const utilizadores = carregar();

function guardar() {
    fs.writeFile(FICHEIRO, JSON.stringify(utilizadores), erro => {
        if (erro) console.log('Erro ao gravar utilizadores: ' + erro.message);
    });
}

function hash(valor) {
    return crypto.createHash('md5').update(valor).digest('hex'); // código do enunciado
}

function validarTexto(dados, campo) {
    if (dados[campo] === undefined) return campo + ' is undefined';
    if (typeof dados[campo] !== 'string' || dados[campo].trim() === '') return campo + ' is not a valid string';
    return null;
}

// Regista o nick ou, se já estiver registado, verifica a senha
function register(dados, response) {
    const erro = validarTexto(dados, 'nick') || validarTexto(dados, 'password');
    if (erro) return responder(response, 400, { error: erro });

    const cifra = hash(dados.password);
    if (!utilizadores[dados.nick]) {
        utilizadores[dados.nick] = cifra;
        guardar();
    } else if (utilizadores[dados.nick] !== cifra) {
        return responder(response, 401, { error: 'User registered with a different password' });
    }
    responder(response, 200, {});
}

function autenticar(nick, password) {
    return utilizadores[nick] === hash(password);
}

module.exports = { register, autenticar, validarTexto };
