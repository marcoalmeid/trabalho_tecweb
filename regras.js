// Regras do Alquerque no servidor (a classe Tabuleiro do jogo.js, sem o que só a IA usa)

const BRANCO = 'B';
const PRETO = 'P';

function outraCor(cor) { return cor === BRANCO ? PRETO : BRANCO; }
function igual(a, b) { return a && b && a.l === b.l && a.c === b.c; }
function contem(lista, p) { return lista.some(q => igual(q, p)); }
function dentro(l, c) { return l >= 0 && l < 5 && c >= 0 && c < 5; }

// As posições com l + c par também têm diagonais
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

    posicoes(cor) {
        const lista = [];
        for (let l = 0; l < 5; l++)
            for (let c = 0; c < 5; c++)
                if (this.casas[l][c] === cor) lista.push({ l, c });
        return lista;
    }

    contar(cor) { return this.posicoes(cor).length; }

    // Movimentos simples: para uma posição vizinha vazia, sem andar para trás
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

    // Capturas: saltar sobre uma peça adversária, sem voltar às posições em `visitadas`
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

    // Passos possíveis da peça em p. A meio de uma captura (visitadas não é null) só pode continuar a capturar
    passos(p, visitadas) {
        if (visitadas) return this.capturas(p.l, p.c, visitadas);
        return this.capturas(p.l, p.c).concat(this.movimentos(p.l, p.c));
    }

    // Se alguma peça de `cor` se pode mover ou capturar
    temJogadas(cor) {
        return this.posicoes(cor).some(p => this.passos(p, null).length > 0);
    }

    aplicar(passo) {
        this.casas[passo.para.l][passo.para.c] = this.casas[passo.de.l][passo.de.c];
        this.casas[passo.de.l][passo.de.c] = null;
        if (passo.capturada) this.casas[passo.capturada.l][passo.capturada.c] = null;
    }
}

// Tabuleiro no formato do pieces: o jogador inicial tem as azuis
function paraPecas(tab) {
    return tab.casas.map(linha => linha.map(c => c === BRANCO ? 'Blue' : c === PRETO ? 'Red' : null));
}

module.exports = { BRANCO, PRETO, outraCor, igual, contem, Tabuleiro, paraPecas };
