// Gestão de utilizadores, autenticação e persistência em JSON

const fs = require('fs');
const crypto = require('crypto');

const FICHEIRO = __dirname + '/utilizadores.json';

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
        if (erro) console.error('Erro ao gravar utilizadores:', erro);
    });
}

function hash(valor) {
    return crypto.createHash('md5').update(valor).digest('hex'); // código do enunciado
}

function validarObjeto(dados) {
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return 'Invalid JSON request';
    return null;
}

function validarTexto(dados, campo) {
    if (dados[campo] === undefined) return campo + ' is undefined';
    if (typeof dados[campo] !== 'string' || dados[campo].trim() === '') return campo + ' is not a valid string';
    return null;
}

function register(dados, response, responder) {
    const erro = validarObjeto(dados) || validarTexto(dados, 'nick') || validarTexto(dados, 'password');
    if (erro) return responder(response, 400, { error: erro });

    const cifra = hash(dados.password);
    if (!Object.hasOwn(utilizadores, dados.nick)) {
        utilizadores[dados.nick] = cifra;
        guardar();
        return responder(response, 200, {});
    }
    if (utilizadores[dados.nick] !== cifra)
        return responder(response, 401, { error: 'User registered with a different password' });

    responder(response, 200, {});
}

function autenticar(nick, password) {
    return Object.hasOwn(utilizadores, nick) && utilizadores[nick] === hash(password);
}

module.exports = { register, autenticar, validarObjeto, validarTexto, hash, carregar };
