# Alquerque — Tecnologias Web 2026/27

Versão web do Alquerque contra o computador (1.ª entrega do trabalho prático).
Enunciado: <https://www.dcc.fc.up.pt/~zp/SeWenta/TW-26-27/> (Práticas → Trabalho).

## Como jogar

Abrir `index.html` num navegador. Não há dependências nem *frameworks*.

## Ficheiros

| Ficheiro | Conteúdo |
|---|---|
| `index.html` | Página única com as áreas: logotipo, identificação, configuração, comandos, tabuleiro, mensagens, instruções e classificações |
| `estilos.css` | Formatação e posicionamento |
| `jogo.js` | Modelo, regras, IA e interface |

## Organização do código (`jogo.js`)

- `Board`: casas do tabuleiro (matriz com `'W'`, `'B'` ou `null`) e grafo de ligações entre posições.
- `Rules`: movimentos simples, capturas e capturas múltiplas.
- `Game`: estado de um jogo (vez, modos de interação, sopro, propostas de empate, fim).
- `AI`: jogadas do computador em 3 níveis:
  - Fácil: jogada aleatória.
  - Médio: alterna ao acaso entre aleatória e a que mais captura.
  - Difícil: minimax com cortes alfa-beta.
- `BoardView`: gera o tabuleiro na DOM a partir de um `Board`.
- `Ranking`: tabela classificativa dos jogos desta sessão.
- `App`: liga as áreas da página entre si.

A lógica (`Board`, `Rules`, `Game`, `AI`) não depende da DOM.

## Decisões sobre as regras

Seguem as páginas de Regras e da 1.ª entrega do site do enunciado.

- **Fim do jogo:** perde quem fica sem peças ou sem jogadas válidas. Não existe "passar a vez".
- **Empate por acordo mútuo:**
  - O jogador propõe e o computador aceita se já não puder haver capturas (há uma fila de intervalo entre as peças), se não houver capturas há 20 jogadas ou se tiver menos peças.
  - O computador propõe nas duas primeiras situações. Jogar equivale a recusar.
- **Capturas:** a jogada só termina quando o jogador volta a clicar na peça que capturou. Se ainda pudesse saltar, fica sujeita a sopro.
- **Linha de fundo:** é a fila inicial do adversário, onde as peças só se movem na horizontal.
- **Tabuleiro:** o jogo das regras é o 5×5 com 12 peças por jogador. 7×7 e 9×9 são variantes, com a mesma disposição inicial.

## Entrega

```sh
zip trabalho.zip index.html *.{css,js}
```
