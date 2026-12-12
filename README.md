# Alquerque - Tecnologias Web 2026/27

1.ª e 2.ª entregas do trabalho prático: jogo do Alquerque (5×5) contra o computador e contra outro jogador, com cliente web e servidor próprio em Node.js.
Para arrancar o servidor localmente: `node index.js` (porta 8115).

## Ficheiros

- `index.html`: página única com as áreas pedidas (logotipo, identificação, configuração, comandos, tabuleiro, mensagens, instruções e classificações)
- `estilos.css`: formatação e posicionamento
- `jogo.js`: código do cliente no navegador
- `index.js`: servidor HTTP (porta 8115), encaminhamento e ficheiros estáticos
- `respostas.js`: respostas JSON com os cabeçalhos do twserver
- `utilizadores.js`: `register`, autenticação e persistência em `utilizadores.json`
- `classificacoes.js`: `ranking` por grupo e persistência em `classificacoes.json`
- `partidas.js`: `join`, `update` (SSE), `notify`, `draw`, `leave` e timeout de 2 minutos
- `regras.js`: classe `Tabuleiro` usada pelo servidor para validar jogadas e sopro

## Código

- `Tabuleiro`: guarda as peças numa matriz 5×5 e calcula os movimentos, as capturas e as capturas múltiplas
- `IA`: jogadas do computador:
  - Fácil: jogada aleatória
  - Médio: metade das vezes prefere capturas
  - Difícil: minimax com cortes alfa-beta
- `Jogo`: estado de um jogo (vez, peça selecionada, sopro, empate, fim) e atualização da página
- `JogoOnline`: jogo contra outro jogador, que recebe os updates por `EventSource` e envia cada clique num `notify`

O tabuleiro é gerado em JavaScript: as linhas em SVG e uma `div` por cada posição.

## Decisões

- Para terminar uma captura é preciso clicar outra vez na peça. Se ainda podia continuar a saltar, o adversário pode soprá-la.
- O computador sopra sempre que pode.
- Empate: o computador aceita se não houver capturas há 20 jogadas ou se tiver menos peças. Também propõe empate (uma vez por jogo) ao fim de 20 jogadas sem capturas. Jogar equivale a recusar.
- Contra outro jogador, a página desenha só o que vem do servidor: o `pieces`, que muda no fim de cada jogada, e as casas do `selected` destacadas. Os destinos e as peças que se podem soprar não são assinalados, porque as regras ficam todas no servidor.
- As classificações dos jogos contra o computador ficam guardadas no `localStorage`, por isso não se perdem ao fechar o navegador. As dos jogos contra outros jogadores vêm do servidor (`ranking`).
