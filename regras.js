// Regras do Alquerque no servidor (classe Tabuleiro trazida do jogo.js)

const BRANCO = 'B';
const PRETO = 'P';

function outraCor(cor) { return cor === BRANCO ? PRETO : BRANCO; }
function igual(a, b) { return a && b && a.l === b.l && a.c === b.c; }
function contem(lista, p) { return lista.some(q => igual(q, p)); }
function dentro(l, c) { return l >= 0 && l < 5 && c >= 0 && c < 5; }

function direcoes(l, c) {
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    if ((l + c) % 2 === 0) dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    return dirs;
}

class Tabuleiro {
    constructor() {
        this.casas = [
            [PRETO, PRETO, PRETO, PRETO, PRETO],
            [PRETO, PRETO, PRETO, PRETO, PRETO],
            [PRETO, PRETO, null, BRANCO, BRANCO],
            [BRANCO, BRANCO, BRANCO, BRANCO, BRANCO],
            [BRANCO, BRANCO, BRANCO, BRANCO, BRANCO]
        ];
    }

    copiar() {
        const t = new Tabuleiro();
        t.casas = this.casas.map(linha => [...linha]);
        return t;
    }

    posicoes(cor) {
        const lista = [];
        for (let l = 0; l < 5; l++)
            for (let c = 0; c < 5; c++)
                if (this.casas[l][c] === cor) lista.push({ l, c });
        return lista;
    }

    contar(cor) { return this.posicoes(cor).length; }

    movimentos(l, c) {
        const tras = this.casas[l][c] === BRANCO ? 1 : -1;
        const lista = [];
        for (const [dl, dc] of direcoes(l, c)) {
            const para = { l: l + dl, c: c + dc };
            if (dl !== tras && dentro(para.l, para.c) && this.casas[para.l][para.c] === null)
                lista.push({ de: { l, c }, para, capturada: null });
        }
        return lista;
    }

    capturas(l, c, visitadas = []) {
        const adversario = outraCor(this.casas[l][c]);
        const lista = [];
        for (const [dl, dc] of direcoes(l, c)) {
            const meio = { l: l + dl, c: c + dc };
            const para = { l: l + 2 * dl, c: c + 2 * dc };
            if (dentro(para.l, para.c) && this.casas[meio.l][meio.c] === adversario
                && this.casas[para.l][para.c] === null && !contem(visitadas, para))
                lista.push({ de: { l, c }, para, capturada: meio });
        }
        return lista;
    }

    podemCapturar(cor) {
        return this.posicoes(cor).filter(p => this.capturas(p.l, p.c).length > 0);
    }

    sequencias(l, c, visitadas = [{ l, c }]) {
        const resultado = [];
        for (const passo of this.capturas(l, c, visitadas)) {
            const t = this.copiar();
            t.aplicar(passo);
            const resto = t.sequencias(passo.para.l, passo.para.c, visitadas.concat([passo.para]));
            if (resto.length === 0) resultado.push([passo]);
            for (const r of resto) resultado.push([passo].concat(r));
        }
        return resultado;
    }

    jogadas(cor, soCapturas = false) {
        let capturas = [];
        let movimentos = [];
        for (const p of this.posicoes(cor)) {
            capturas = capturas.concat(this.sequencias(p.l, p.c));
            movimentos = movimentos.concat(this.movimentos(p.l, p.c).map(m => [m]));
        }
        if (soCapturas && capturas.length > 0) return capturas;
        return capturas.concat(movimentos);
    }

    aplicar(passo) {
        this.casas[passo.para.l][passo.para.c] = this.casas[passo.de.l][passo.de.c];
        this.casas[passo.de.l][passo.de.c] = null;
        if (passo.capturada) this.casas[passo.capturada.l][passo.capturada.c] = null;
    }
}

function paraPecas(tab) {
    return tab.casas.map(linha => linha.map(c => c === BRANCO ? 'Blue' : c === PRETO ? 'Red' : null));
}

module.exports = { BRANCO, PRETO, outraCor, igual, contem, Tabuleiro, paraPecas };
