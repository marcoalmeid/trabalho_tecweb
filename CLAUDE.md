# CLAUDE.md

Trabalho prático de Tecnologias Web (FCUP, 2026/27): o jogo do Alquerque numa página web.
Somos estudantes universitários e o trabalho tem de parecer feito por estudantes: código simples, que cumpre o enunciado sem ir além dele.

- Enunciado: <https://www.dcc.fc.up.pt/~zp/SeWenta/TW-26-27/> (Práticas → Trabalho). O site carrega
  as páginas por JavaScript, por isso convém ler diretamente os ficheiros `.mdown`, por exemplo
  `praticas/trabalho/fase1/index.mdown` e `praticas/trabalho/regras_alquerque/sopro.mdown`.
- As decisões sobre as regras estão no `README.md`. Se alguma mudar, atualizar o README.

## Língua

- Tudo em português de Portugal (ptPT, Acordo Ortográfico de 1990): interface, comentários, nomes
  de classes, funções e variáveis, ids e classes CSS, README e mensagens de commit.
- Os termos técnicos ficam em inglês: DOM, callback, array, minimax, alfa-beta, SVG, `setTimeout`, etc.
- Usar vocabulário de Portugal: ecrã (não tela), ficheiro (não arquivo), utilizador (não usuário),
  registar (não registrar), equipa (não time).
- Na interface usa-se o imperativo formal: «Clique numa peça», «Escolha o destino».
- Os identificadores não levam acentos: `posicoes`, `jaPropos`, `semCapturas`.
- Responder ao utilizador também em ptPT.

## Código

### Princípios

- As funções devem fazer o que o enunciado pede, e não mais do que isso. Não generalizar para casos
  que não existem (o tabuleiro é só 5×5, por isso não se parametriza o tamanho).
- Preferir o código direto e fácil de ler ao código "elegante". Um ciclo `for` simples é melhor do
  que uma cadeia de `reduce`/`flatMap`.
- Não acrescentar funcionalidades, animações ou opções que ninguém pediu.
- Não fazer verificações defensivas para situações que não podem acontecer, nem `try/catch` sem motivo.
- Não criar camadas de abstração, classes utilitárias genéricas nem padrões de desenho (Factory,
  Observer, etc.).
- A orientação a objetos é valorizada pelo enunciado, mas com poucas classes. Neste momento são
  `Tabuleiro` (peças e regras), `IA`, `Jogo` (estado e página) e `JogoOnline` (jogo contra outro
  jogador), e o resto são funções simples.
- Se for fácil, manter a lógica do jogo separada da DOM: na 2.ª entrega as jogadas vão passar pelo servidor.

### Estilo JavaScript

- Um só ficheiro (`jogo.js`), carregado com `<script>` no fim do `body`. Não usar módulos ES,
  frameworks, bibliotecas, TypeScript nem ferramentas de build.
- 4 espaços de indentação, ponto e vírgula, aspas simples, `const`/`let` (nunca `var`).
- Constantes em MAIÚSCULAS (`BRANCO`, `ESPERA`). Classes em PascalCase e funções e variáveis em camelCase.
- Os eventos ligam-se com `elemento.onclick = ...`, como no resto do código. Para obter elementos
  usa-se o atalho `$(id)`.
- Usar o que se ensina nas aulas. Evitar campos privados (`#x`), getters e setters, generators,
  `Symbol`, `Proxy`, `async`/`await` sem pedidos ao servidor, e encadear `?.` e `??` por todo o lado.
  Usar `Map` e `Set` só quando um array ou objeto não chegar.
- As posições são objetos `{ l, c }` e os passos são `{ de, para, capturada }`. Seguir estas
  convenções em vez de inventar novas.

### Comentários

- Curtos, em português, e só onde a lógica não é óbvia (por exemplo as regras do sopro ou o minimax).
- Não usar JSDoc, comentários que repetem o código (`// incrementa o contador`), cabeçalhos
  enormes nem explicações com várias linhas.
- Um separador simples por secção chega: `// ---------------- Tabuleiro ----------------`.

## HTML e CSS

- Uma página única (`index.html`) com as áreas pedidas: logotipo, identificação, configuração,
  comandos, tabuleiro, mensagens, instruções e classificações. As instruções e as classificações
  são painéis que se abrem por cima e fecham no ×.
- O tabuleiro é gerado em JavaScript pela DOM (é um requisito): as linhas em SVG e uma `div` por posição.
- O HTML e o CSS têm de passar nos validadores do W3C. O validador de CSS3 não conhece propriedades
  SVG como `stroke`, por isso estas definem-se em JavaScript com `setAttribute`.
- HTML simples: não encher de `aria-*`, `role`, `autocomplete` nem atributos que não fazem falta.
- CSS curto: cores em hexadecimal, poucas regras, sem variáveis CSS, sem animações, sem gradientes
  elaborados e sem `media queries` complicadas. Os ids e as classes ficam em português, em minúsculas
  com hífen (`btn-iniciar`, `form-login`).

## Escrita (README, mensagens do jogo, commits)

- Frases curtas e diretas, como um estudante escreveria.
- Nada de emojis, travessões longos (—), linguagem de marketing ("robusto", "intuitivo", "elegante")
  nem negrito em excesso.
- Não ser excessivamente polido nem exaustivo. Um README de estudante explica o essencial e as
  decisões tomadas, nada mais.
- Mensagens de commit curtas em português (por exemplo "Simplifica a IA", "Corrige o sopro").

## Como trabalhar

- Quando não for claro se algo é importante (um requisito do enunciado, uma regra do jogo, algo
  que se quer tirar ou acrescentar), perguntar ao utilizador antes de decidir. O utilizador responde
  às perguntas que forem precisas.
- Ao simplificar, confirmar no enunciado que não se está a tirar nada obrigatório.
- Testar as alterações antes de as dar como feitas: abrir o `index.html` no navegador, ou simular
  jogos em Node com uma DOM falsa. Atenção que há jogos que nunca acabam sem empate (peças a andar
  para os lados na última fila), e isso está certo.
- O jogo online testa-se sempre com uma cópia local do servidor (`node index.js` numa pasta
  temporária, com o `SERVIDOR` do `jogo.js` a apontar para `localhost`). Os testes em massa fazem-se
  só localmente. No servidor publicado (twserver) fazem-se no máximo um ou dois testes.
- Não fazer commits nem push sem o utilizador pedir.
