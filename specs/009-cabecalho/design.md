---
feature: Cabeçalho — cole o cabeçalho de um e-mail e entenda quem o enviou, sem nada sair do navegador
status: concluído
date: 2026-12-14
related: [006-pagina, 007-hospedagem, 008-ingles]
origin: concepção
---

# 009 — Cabeçalho: design

## Visão geral

A ferramenta nova é uma página própria em cada idioma, com uma folha de estilo, uma entrada e um catálogo de textos que só ela carrega. O texto colado passa por três passos, cada um num lugar: **ler** (texto vira dados), **apresentar** (dados e catálogo viram o que a tela mostra) e **desenhar** (isso vira elementos). Os dois primeiros são puros, sem DOM e sem rede. Nada é assíncrono: não há o que esperar, porque nada é consultado.

```text
cabecalho-de-email/index.html ─► js/cabecalho/entrada-pt.js ─┬─► pagina.js ─┬─► analise.js      (texto → dados; puro)
                                                             │              ├─► apresentacao.js (dados + textos → cartões; puro)
                                                             │              └─► desenho.js, dom.js (comuns às duas ferramentas)
                                                             └─► textos/pt.js (o catálogo, injetado como parâmetro)
en/email-header/index.html ───► js/cabecalho/entrada-en.js ──┴─► o mesmo pagina.js, com textos/en.js
```

A página inicial não importa nada de `js/cabecalho/`, e a nova não importa nada que consulte DNS. O que as duas usam é uma lista fechada de módulos (ADR-2).

### Interface

O desenho de referência cobre as telas a 390 e 1280 px, claro e escuro, com conferências a 320, 720 e 1024 px: vazio, resultado, exemplo, campo com erro, texto não reconhecido, texto grande demais e sem JavaScript. Decisões e motivos:

- **A resposta vem primeiro.** O título do resultado é a frase principal (RF-06), seguida de uma linha de sentido, quando há, e do aviso de quem afirma. Só depois vêm os três cartões, um abaixo do outro: "O que foi registrado", "Os endereços do remetente" e "O caminho da mensagem". Quem recebeu um e-mail estranho quer a resposta, e o caminho é detalhe de quem investiga.
- **Ordem dos registros: DMARC, SPF, DKIM**, a mesma dos cartões da página inicial. Na frase, a ordem é SPF, DKIM, DMARC, porque o DMARC depende dos outros dois.
- **O título da página é "De onde veio este e-mail e por onde ele passou?"**: promete o que a ferramenta responde, sem prometer um veredito. Tem o tamanho do título da verificação de domínio; a imagem de compartilhamento fica com a pergunta curta. O `<title>` segue o modelo da outra ferramenta: o nome do site e o que a página faz.
- **As abas ficam no topo, entre a marca e o idioma**, num `<nav>` próprio. A partir de 720 px, no centro da página, numa grade `1fr auto 1fr`, com o topo de 84 px. Abaixo disso, ocupam a segunda linha do topo, que passa a 104 px. A atual tem um sublinhado de 3 px sobre a linha do topo; cada uma tem pelo menos 44 px de altura e 16 px de fonte (14 px abaixo de 360 px de largura).
- **O campo usa a fonte do site**, e não a de código: 200 px de altura, ajustável na vertical. O aviso de privacidade fica junto dos botões, em texto, sem ícone.
- **Frase principal** em 22 px (24 px a partir de 720 px); textos de apoio dos cartões em 14 px, como nos cartões que já existem.
- **O caminho usa traço cheio e tracejado** (ADR-7). A diferença também é dita em texto para quem usa leitor de tela.
- **A relação entre domínios é um selo cinza**, com um ícone próprio para cada uma. Amarelo ou vermelho afirmariam uma suspeita que os nomes não provam (RF-08).
- **A página 404 não tem abas**: ela serve qualquer endereço errado, e os links dela já levam à página inicial.
- **Alto contraste** (`forced-colors`): a aba que não é a atual perde a borda transparente, que o sistema pintaria, e a atual usa `Highlight`.

## Componentes

| Componente                                                                                      | O que faz                                                                                                                                                                 | Muda como            |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `public/cabecalho-de-email/index.html`, `public/en/email-header/index.html`                     | As duas páginas, escritas à mão, com o mesmo esqueleto e a CSP sem conexões                                                                                               | Novos                |
| `public/js/cabecalho/campos.js`                                                                 | Texto → lista de campos: fins de linha, dobras, repetição, corpo, linhas soltas (RF-04). Também separa comentários, aspas e palavras de um valor, para os leitores abaixo | Novo (puro)          |
| `public/js/cabecalho/autenticacao.js`                                                           | Um `Authentication-Results` → servidor e resultados (RF-05)                                                                                                               | Novo (puro)          |
| `public/js/cabecalho/caminho.js`                                                                | Os `Received` → etapas, horários e esperas (RF-07)                                                                                                                        | Novo (puro)          |
| `public/js/cabecalho/enderecos.js`                                                              | `From`, `Reply-To` e `Return-Path` → nome, endereço e relação; e os textos codificados da RFC 2047 (RF-04, RF-08)                                                         | Novo (puro)          |
| `public/js/cabecalho/analise.js`                                                                | `analisarCabecalho(texto)`: o limite, o reconhecimento e a reunião dos quatro acima                                                                                       | Novo (puro)          |
| `public/js/cabecalho/apresentacao.js`                                                           | A análise e o catálogo → frase, selos, linhas e avisos, prontos para desenhar                                                                                             | Novo (puro)          |
| `public/js/cabecalho/pagina.js`                                                                 | `iniciarCabecalho(textos)`: o formulário, o exemplo e o desenho do resultado. O único da ferramenta que toca o DOM                                                        | Novo                 |
| `public/js/cabecalho/entrada-pt.js`, `entrada-en.js`                                            | A entrada de cada página, como as da spec 008                                                                                                                             | Novos                |
| `public/js/cabecalho/textos/pt.js`, `en.js`, `tipos.js`                                         | O catálogo da ferramenta e o tipo, derivado do português                                                                                                                  | Novos                |
| `public/js/desenho.js`                                                                          | O que as duas páginas desenham igual: `pegar`, `c`, `trechos`, `icone`, `desenharSelo`, `irAoResultado`                                                                   | Novo (código movido) |
| `public/js/pagina.js`                                                                           | Passa a importar o `desenho.js`; o comportamento não muda                                                                                                                 | Muda                 |
| `public/js/preencher.js`                                                                        | Ganha `partirCodigo` e `cortarTexto`, que hoje moram no `apresentacao.js` e trariam com ele os leitores de DNS                                                            | Muda (código movido) |
| `public/css/pagina.css`                                                                         | Fica com o que é das duas ferramentas e das 404: fontes, tokens, base, topo, abas, formulário, selos, cartões, apoio e rodapé                                             | Muda                 |
| `public/css/verificacao.css`                                                                    | O que só a verificação de domínio usa: escada, DKIM, linha de selos, esqueleto de espera                                                                                  | Novo (código movido) |
| `public/css/cabecalho.css`                                                                      | O que só a ferramenta nova usa: campo de várias linhas, frase, linhas, caminho                                                                                            | Novo                 |
| `public/index.html`, `public/en/index.html`                                                     | Ganham as abas e a segunda folha de estilo                                                                                                                                | Mudam                |
| `public/fonts/Sora-800-latin.woff2`                                                             | Perde os caracteres que nenhum título usa (ADR-3)                                                                                                                         | Muda                 |
| `public/_headers`, `public/sitemap.xml`                                                         | A política das páginas novas (ADR-4) e os quatro endereços                                                                                                                | Mudam                |
| `public/social-cabecalho-pt.png`, `social-cabecalho-en.png` e as fontes delas em `docs/images/` | A imagem de compartilhamento de cada página, feita e testada como as duas que existem (ADR-8 da spec 008)                                                                 | Novos                |
| `eslint.config.mjs`                                                                             | A proibição de rede, endereço e histórico nos módulos que a página nova carrega (ADR-5)                                                                                   | Muda                 |
| `scripts/conferir-hospedagem.mjs`, `.github/lighthouse/producao-*.json`                         | Conferem e medem também as duas páginas                                                                                                                                   | Mudam                |

## Modelo de dados

```js
/** @typedef {{ nome: string, valor: string }} Campo  nome em minúsculas, valor já desdobrado */
/** @typedef {{ campos: Campo[], linhasIgnoradas: number, corpoIgnorado: boolean }} Leitura */

/** @typedef {"pass" | "fail" | "softfail" | "none" | "neutral" | "policy" | "temperror"
 *   | "permerror" | "desconhecido"} Codigo */
/** @typedef {{ codigo: Codigo, cru: string, dominio: string | null, origem: string | null }} Resultado */
/**
 * @typedef {object} Registro       Um Authentication-Results.
 * @property {string | null} servidor     O authserv-id, ou null se o campo não o traz.
 * @property {boolean} nadaVerificado     O campo diz só "none": nenhuma verificação foi feita.
 * @property {{ spf: Resultado[], dkim: Resultado[], dmarc: Resultado[] }} metodos
 */

/**
 * @typedef {object} Etapa          Um Received, do primeiro servidor ao último.
 * @property {string | null} de
 * @property {string | null} ip
 * @property {string | null} por
 * @property {number | null} instante     Milissegundos em UTC, ou null se falta ou é ilegível.
 * @property {number | null} espera       Milissegundos desde a etapa anterior, ou null.
 * @property {"primeira" | "sem-horario" | "anterior-sem-horario" | "relogio" | null} semEspera
 * @property {boolean} desdeORegistro     Se vai do servidor que registrou o resultado em diante.
 */

/**
 * @typedef {object} Endereco       From, Reply-To ou Return-Path.
 * @property {"um" | "ausente" | "repetido" | "varios" | "vazio" | "ilegivel"} situacao
 * @property {string | null} nome         Só no From.
 * @property {string[]} enderecos
 * @property {"mesmo" | "subdominio" | "diferente" | null} relacao   null quando não se compara.
 */

/** @typedef {{ ok: false, motivo: "vazio" | "grande-demais" | "nao-reconhecido", valor?: number }} RecusaCabecalho */
/** @typedef {{ ok: true, assunto: string | null, instante: number | null, registros: Registro[],
 *   etapas: Etapa[], enderecos: Record<"from" | "replyTo" | "returnPath", Endereco>,
 *   linhasIgnoradas: number, corpoIgnorado: boolean }} Analise */
```

`registros[0]` é o primeiro de cima, o que alimenta os selos. Os códigos (`Codigo`, `semEspera`, `situacao`, `relacao`, `motivo`) são listas fechadas, exportadas pelo módulo que as emite: é delas que o teste de cobertura do catálogo parte (RF-11).

**Os selos** (RF-05), com o texto em português:

| Resultado                       | Selo            | Estado e cor            |
| ------------------------------- | --------------- | ----------------------- |
| `pass`                          | Passou          | `ok`, verde             |
| `fail`                          | Falhou          | `problema`, vermelho    |
| `softfail`                      | Falha leve      | `atencao`, amarelo      |
| `policy`                        | Regra local     | `atencao`, amarelo      |
| `temperror`, `permerror`        | Erro            | `atencao`, amarelo      |
| `neutral`                       | Neutro          | `nao-verificado`, cinza |
| `none` no SPF e no DKIM         | Não usado       | `nao-verificado`, cinza |
| `none` no DMARC                 | Não encontrado  | `nao-verificado`, cinza |
| fora da RFC 8601                | Não reconhecido | `nao-verificado`, cinza |
| método ausente, ou nenhum campo | Sem registro    | `nao-verificado`, cinza |

O significado de cada código vem da norma, e a explicação muda com o método: `none` no SPF é "não foi encontrado um registro SPF", no DKIM é "a mensagem não estava assinada" e no DMARC é "o domínio do remetente não publica DMARC" (RFC 7208, seção 2.6; RFC 8601, seção 2.7.1; RFC 9989, seção 9.2).

## Interfaces

- **Endereços:** `/cabecalho-de-email/` e `/en/email-header/`. Sem barra no fim, a hospedagem redireciona. Nenhum parâmetro é lido (RF-09).
- **`analisarCabecalho(texto)`** → `Analise` ou `RecusaCabecalho`. Nunca lança, para nenhum texto.
- **`apresentarCabecalho(textos, analise, { fuso })`** → `{ mensagem, frase, sentido, quemAfirma, registros, outros, enderecos, caminho, avisos }`, só com textos e códigos de selo. O `fuso` existe para o teste; a página não o passa, e vale o do aparelho.
- **`iniciarCabecalho(textos)`**: o contrato entre a entrada e a página.
- **Abas (HTML estático, igual nas quatro páginas fora o idioma):**

  ```html
  <nav class="ferramentas" aria-label="Ferramentas">
    <a href="/">Verificar domínio</a>
    <a href="/cabecalho-de-email/" aria-current="page">Analisar cabeçalho</a>
  </nav>
  ```

- **Política das páginas novas**, na `<meta>` e, com `frame-ancestors 'none'`, no `_headers`:

  ```text
  default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'
  ```

## ADRs

### ADR-1 — Ler, apresentar e desenhar separados, sem esperar nada (RF-04, RF-10, RNF-01)

**Decisão.** `analisarCabecalho` devolve dados e códigos, sem frase; `apresentarCabecalho` escolhe as frases; `pagina.js` só monta elementos com o `criar` de `dom.js`. A leitura roda na própria página, no clique.

**Alternativas.** (a) um módulo só; (b) a leitura num Web Worker; (c) um leitor pronto de cabeçalhos.

**Porquê.** é a divisão que o projeto já usa, e cada parte é testada sem navegador. O Worker evitaria travar a tela com um texto lento de ler, mas a leitura é linear e o texto tem limite (ADR-6); ele traria mensagens assíncronas e um arquivo a mais para resolver um problema que os dois limites já resolvem. O leitor pronto seria a primeira dependência de runtime do projeto (RNF-05).

**Trade-off.** se a leitura deixasse de ser linear, a página travaria. O teste de tempo com entradas hostis guarda isso.

### ADR-2 — Arquivos próprios por ferramenta e uma lista fechada do que é comum (RF-09, RNF-03, RNF-07)

**Decisão.** tudo o que é só da ferramenta nova mora em `public/js/cabecalho/` e em `cabecalho.css`. O que é só da verificação de domínio sai do `pagina.css` para o `verificacao.css`. Módulos comuns são quatro: `dom.js`, `desenho.js`, `preencher.js` e `dominio.js`. Um teste segue os `import` a partir de cada entrada e falha se a página nova alcançar um módulo fora de `js/cabecalho/` e dessa lista, ou se a inicial alcançar `js/cabecalho/`.

**Alternativas.** (a) copiar para a ferramenta nova o que ela usa do `pagina.js`; (b) importar `apresentacao.js` e `selo.js` como estão; (c) uma folha de estilo só.

**Porquê.** a cópia envelhece sem aviso. Importar o `apresentacao.js` arrastaria os leitores de DNS para uma página que não consulta nada. A folha única faria cada ferramenta baixar o estilo da outra (RNF-03).

**Trade-off.** a página inicial passa a fazer dois pedidos a mais (`desenho.js` e `verificacao.css`), cerca de 1 KB cada um só de cabeçalhos HTTP. O ADR-3 paga isso.

### ADR-3 — A folga de peso vem da fonte dos títulos (RNF-03)

**Decisão.** a Sora 800 fica só com o Latin-1 e a pontuação tipográfica dos dois idiomas (aspas curvas, travessão, reticências), mantidos o espaçamento entre pares e as ligaduras. Medido: de 14.864 para 11.072 bytes.

**Alternativas.** (a) subir o limite de 150 KB; (b) juntar módulos pequenos; (c) minificar.

**Porquê.** a página inicial transfere 150.960 bytes, de 153.600 possíveis: sobram 2.640, menos do que as abas e os dois pedidos novos gastam. O limite existe para não subir. Juntar módulos mistura assuntos para poupar cabeçalhos HTTP, e minificar seria um passo de build. A fonte tinha 25 caracteres que nenhum título usa e recursos de composição que o português e o inglês não pedem.

**Trade-off.** um título com um caractere fora desse conjunto usa a fonte reserva, como já acontecia com qualquer alfabeto não latino. O tamanho e o hash em `docs/stack.md` mudam junto, e os títulos das páginas são comparados antes e depois.

### ADR-4 — A política sem conexões por página, com remoção da herdada (RF-09, RNF-02)

**Decisão.** o `_headers` ganha uma regra para `/cabecalho-de-email/*` e outra para `/en/email-header/*`, depois da regra `/*`. Cada uma remove a política herdada (`! Content-Security-Policy`) e define a sua. A `<meta>` da página repete a mesma política, menos o `frame-ancestors`, que só vale no cabeçalho HTTP.

**Alternativas.** (a) só a `<meta>`; (b) só acrescentar o cabeçalho novo, sem remover; (c) `connect-src 'none'` no site inteiro.

**Porquê.** com a (a), o cabeçalho HTTP diria que os resolvedores são permitidos, e quem conferisse por ele leria uma promessa diferente da tela. Com a (b), a hospedagem une os dois valores por vírgula: o navegador aplicaria as duas políticas, e a soma ainda bloquearia tudo, mas leria-se uma permissão que não existe. A (c) quebra a verificação de domínio.

**Trade-off.** a regra depende de um recurso da hospedagem. Conferido no simulador local dela: a página nova recebe só a própria política, e as outras continuam com a atual. O `conferir-hospedagem.mjs` confere no endereço real depois de cada deploy.

### ADR-5 — "Nada sai do navegador" é proibido no código, além de bloqueado pelo navegador (RF-09, RNF-02)

**Decisão.** para `public/js/cabecalho/**` e os quatro módulos comuns, o lint proíbe também `fetch`, `XMLHttpRequest`, `WebSocket`, `WebTransport`, `EventSource`, `RTCPeerConnection`, `sendBeacon`, `Worker`, `import()`, `location`, `history` e `open`. O campo não tem `name`, e o preenchimento automático fica desligado. Ao abrir ou recarregar, a página começa pelo campo vazio.

**Alternativas.** confiar só na CSP; ou só em convenção.

**Porquê.** a CSP não cobre tudo o que a spec promete: o `history` e o `location` põem texto no endereço sem abrir conexão. As duas camadas falham de jeitos diferentes. Sem `name`, o navegador não tem o que enviar mesmo se o formulário for acionado sem JavaScript.

**Trade-off.** as listas do lint são compostas, porque uma configuração mais específica substitui a geral em vez de somar. O teste alimenta cada proibição nova e as antigas no mesmo arquivo, para uma não apagar a outra.

### ADR-6 — Limites: 1 MB de entrada e um teto do que é desenhado (RF-02, RF-10)

**Decisão.** o texto tem no máximo 1.048.576 caracteres, conferidos pelo tamanho, antes de qualquer leitura; acima disso a recusa diz o tamanho, arredondado para cima, e o limite. A leitura percorre o texto uma vez, sem expressão regular que volte atrás, e conta a profundidade dos comentários em vez de chamar a si mesma. A tela mostra até 100 etapas (as mais recentes), 20 outros registros, 20 assinaturas e 500 caracteres por valor; o que passar disso é contado numa linha de aviso.

**Alternativas.** (a) sem limite de desenho; (b) limite menor, de 100 KB; (c) cortar o texto e avisar.

**Porquê.** copiar a mensagem inteira, com anexos, é comum, então o limite tem de caber uma mensagem normal e recusar com uma instrução útil. Um texto de 1 MB feito só de `Received` curtos teria dezenas de milhares de etapas: lê-se rápido, mas desenhar tudo travaria a página. Cem é o número que a RFC 5321 (seção 6.3) sugere como mínimo para um servidor concluir que a mensagem está em círculo, então uma mensagem entregue quase nunca chega lá. A (c) contraria o RF-02.

**Trade-off.** o limite conta caracteres, e não bytes; num cabeçalho, quase todo ASCII, dá no mesmo.

### ADR-7 — Qual etapa é "do servidor que registrou o resultado" (RF-07)

**Decisão.** de cima para baixo, a primeira etapa cujo `by` é o nome do servidor do primeiro `Authentication-Results`, ou um subdomínio dele. Dela até o topo, traço cheio; abaixo dela, tracejado. Sem essa correspondência, tudo é tracejado, e a nota do cartão diz isso. Para o leitor de tela, cada etapa tracejada diz que pode ter sido escrita por quem enviou.

**Alternativas.** (a) procurar de baixo para cima; (b) usar a posição do `Authentication-Results` entre os `Received`; (c) não distinguir.

**Porquê.** quem envia escreve o que quiser abaixo do que o seu provedor acrescenta. Procurando de baixo, um `Received` falso com o nome do provedor pintaria como registradas todas as etapas falsas acima dele. A posição é só indício, porque há servidores que reordenam os campos (RFC 8601, seção 7.3). Aceitar o subdomínio vem da própria norma, que recomenda usar como nome o domínio da organização (seção 2.5).

**Trade-off.** se o provedor passa a mensagem por dois servidores com o mesmo nome, só o último trecho fica cheio. O erro é para o lado cauteloso.

### ADR-8 — Os selos vêm só do primeiro registro, mesmo que falte um método nele (RF-05)

**Decisão.** quando o primeiro `Authentication-Results` não traz um dos três e outro campo traz, o selo é "Sem registro" e a explicação aponta o outro: diz que servidor o escreveu e que o resultado está em "Outros registros". Dentro do mesmo campo, com mais de um resultado do mesmo método: no DKIM, basta um `pass`; no SPF, vale o do endereço de envio (`smtp.mailfrom`) antes do nome de apresentação (`smtp.helo`); no mais, vale o mais cauteloso, com `fail` na frente.

**Alternativas.** juntar num só os campos seguidos que trazem o mesmo nome de servidor.

**Porquê.** a norma permite ao servidor escrever um campo por verificação (RFC 8601, seção 4), então a junção atenderia quem recebe assim. Mas o nome repetido não prova a autoria: se o provedor não registra o DMARC e não apaga os campos falsos, um `dmarc=pass` escrito por quem enviou completaria o que falta e viraria um selo verde. O RF-05 manda o primeiro alimentar os selos, e o aviso evita que o resultado se perca.

**Trade-off.** quem usa um servidor que escreve um campo por verificação vê um selo preenchido e os outros dois na lista abaixo.

### ADR-9 — O servidor sem nome é reconhecido pela forma (RF-05)

**Decisão.** o nome do servidor é a primeira palavra do campo, seguida ou não de uma versão. Se essa palavra vem seguida de `=`, ela é um método, e o campo não tem nome de servidor. O campo que só diz `none` depois do nome vira "nenhuma verificação foi feita". Método e resultado são lidos sem diferenciar maiúsculas; propriedades de métodos que a página não mostra são puladas.

**Alternativas.** recusar o campo fora da gramática.

**Porquê.** a gramática da norma exige o nome (RFC 8601, seção 2.2), mas há servidores que não o escrevem, e recusar o campo esconderia justamente o que a pessoa veio ler.

**Trade-off.** nenhum relevante: o RF-05 já pede a página dizendo que o servidor não se identificou.

### ADR-10 — Horário: leitor próprio, e fuso desconhecido é horário desconhecido (RF-07)

**Decisão.** o horário é lido pela gramática da RFC 5322 (seções 3.3 e 4.3), inclusive os fusos antigos com nome (`GMT`, `EST`...), e conferido no calendário. Um fuso que a norma não define deixa a etapa sem horário. A espera só existe quando a etapa e a anterior têm horário e a ordem faz sentido; a soma conta só essas e diz quantas ficaram de fora. A tela mostra os horários no fuso do aparelho, no formato do idioma da página, e avisa disso.

**Alternativas.** (a) `Date.parse`; (b) tratar o fuso desconhecido como UTC, como a norma sugere; (c) mostrar cada horário no fuso original.

**Porquê.** o `Date.parse` aceita formatos que mudam de um navegador para outro e, sem fuso, usa o do aparelho, o que inventaria uma espera. A (b) também inventaria, e o RF-07 proíbe. Com a (c), a pessoa teria de fazer a conta que a ferramenta existe para poupar.

**Trade-off.** o mesmo cabeçalho mostra horários diferentes em aparelhos de fusos diferentes. As esperas são iguais.

### ADR-11 — Endereços: separar primeiro, decodificar depois, comparar pelo nome (RF-04, RF-08, RF-10)

**Decisão.** o valor é separado em nome e endereço antes de qualquer decodificação, e só o nome e o assunto são decodificados (RFC 2047), também quando vêm entre aspas. A comparação usa o `normalizarDominio` de `dominio.js`, que iguala maiúsculas e as duas escritas de um domínio com acento. Domínio que ele recusa não é comparado. "Subdomínio" exige um ponto na fronteira. Mais de um endereço no mesmo campo, ou o campo repetido, é mostrado sem comparação.

**Alternativas.** (a) decodificar tudo e depois separar; (b) uma lista de sufixos públicos, para dizer "mesma organização".

**Porquê.** decodificar antes deixaria um nome codificado fabricar um `<endereço>` falso. A norma proíbe texto codificado entre aspas, mas ele é comum, e nesse ponto já não pode virar endereço. A lista de sufixos foi descartada nos requisitos.

**Trade-off.** dois domínios irmãos da mesma empresa aparecem como "diferentes"; o texto diz que isso é comum.

### ADR-12 — Texto de terceiros contido na tela (RF-10)

**Decisão.** todo valor passa pelo `cortarTexto`, que troca caracteres de controle e de inversão de sentido por um marcador visível. Em endereço, domínio e nome de servidor, os demais caracteres invisíveis de formato também viram marcador; no nome e no assunto eles ficam, porque há emojis que dependem deles. No CSS, cada valor fica isolado (`unicode-bidi: isolate`). Nada do cabeçalho vira link, e o `criar` de `dom.js` não ganha tag nem atributo.

**Alternativas.** apagar os caracteres invisíveis.

**Porquê.** apagar esconderia justamente um sinal estranho: dois endereços que parecem iguais ficariam iguais de fato na tela.

**Trade-off.** um nome em árabe ou hebraico que use marcas de direção mostra o marcador. O texto continua legível.

### ADR-13 — A frase principal e o sentido são montados por código (RF-06)

**Decisão.** a frase junta o servidor e o trecho de cada método, na ordem SPF, DKIM, DMARC; os métodos sem registro vão para o fim ("; DMARC sem registro"). A linha de sentido é no máximo uma, na primeira condição que valer: nenhum registro; nada verificado; os três passaram (RF-06); DMARC falhou com SPF ou DKIM passando por outro domínio; servidor sem nome. Um teste varre os dois catálogos por palavras de veredito ("seguro", "legítimo", "falso", "golpe", "suspeito" e as inglesas) e só aceita as frases de uma lista escrita no próprio teste.

**Alternativas.** uma frase pronta por combinação; ou nenhum sentido.

**Porquê.** são nove resultados em três métodos, com e sem servidor: centenas de combinações. A lista de exceções obriga quem acrescentar uma frase com essas palavras a decidir isso de propósito.

**Trade-off.** a frase montada precisa soar natural nos dois idiomas. O teste compara por extenso as combinações do desenho de referência, e a revisão humana cobre as demais (RNF-06).

### ADR-14 — A chegada do resultado é o foco no título (RF-02, RNF-04)

**Decisão.** depois da análise, o foco vai ao título do resultado, que é a frase principal, e a tela rola até ele com o `irAoResultado` que a página inicial usa. Na recusa por campo vazio ou texto grande demais, o foco volta ao campo, com `aria-invalid` e o erro ligado por `aria-describedby`. Toda análise, recusa, exemplo ou volta ao texto apaga antes o resultado da tela.

**Alternativas.** uma região `aria-live`, como na verificação de domínio.

**Porquê.** lá a região existe porque a resposta demora. Aqui ela chega na hora, e o leitor de tela leria a mesma frase duas vezes.

**Trade-off.** depende de o foco em um título ser lido. É conferido com o NVDA nos dois idiomas.

### ADR-15 — O exemplo não apaga o texto de ninguém (RF-03)

**Decisão.** "Ver um exemplo" põe no campo o cabeçalho fictício do catálogo do idioma e o analisa. Se o campo tinha um texto que não era o exemplo, ele fica guardado numa variável da página, e aparecem o aviso "O seu texto continua aqui." e o botão "Voltar ao meu texto". Voltar devolve o texto, apaga o resultado do exemplo e põe o foco no campo. O guardado é descartado quando outro texto é analisado.

**Alternativas.** (a) desligar o botão com o campo cheio; (b) perguntar antes; (c) mostrar o exemplo fora do campo.

**Porquê.** a (a) não explica o motivo, a (b) interrompe, e a (c) não mostra como é um cabeçalho, que é metade da utilidade do exemplo.

**Trade-off.** só o último texto fica guardado. Os dois exemplos, português e inglês, mudam só no nome e no assunto: um teste confere que os dados lidos são os mesmos.

### ADR-16 — Entrega em etapas, com a página publicada por último (RF-01, RF-12, RNF-07)

**Decisão.** primeiro a divisão do que é comum e a folga da fonte, com a página inicial idêntica; depois a leitura, parte por parte, cada uma com a sua apresentação e os seus textos nos dois idiomas; depois as páginas, as abas, a política e a descoberta, num mesmo merge.

**Alternativas.** um PR só; ou publicar a página com partes faltando.

**Porquê.** cada merge na `main` publica o site. A aba, a página e a política têm de chegar juntas: uma página no ar sem a própria política quebraria a promessa principal.

**Trade-off.** os módulos de leitura vão para o ar antes de alguma página os usar. São arquivos estáticos, que ninguém baixa até lá.

## Impacto

- **Página inicial:** ganha as abas e troca uma folha de estilo por duas. O conteúdo desce 19 px no celular e nada no desktop. O peso previsto fica perto de 149,8 mil bytes, contra 150.960 hoje: menos 3.792 da fonte, mais cerca de 2 mil dos dois pedidos e 600 das abas. O valor medido é registrado na etapa.
- **Testes com a lista de páginas escrita à mão:** `pagina-estatica`, `descoberta`, `cabecalhos`, `conferir-hospedagem`, `lighthouse-producao` e os ajudantes `site-falso` e `fetch-falso` passam de duas para quatro páginas. `tema-escuro`, `tipografia` e `estados-controles` passam a ler as três folhas de estilo. `paridade-textos`, `textos-injecao` e `textos-achados` passam a percorrer uma lista de catálogos, para o novo não ficar de fora em silêncio.
- **Conferência da hospedagem:** a leitura do `_headers` passa a resolver as regras por endereço, com a remoção (`! Nome`), e há duas páginas a mais para conferir.
- **Documentação:** `CLAUDE.md` (mapa de `public/`, a proibição de rede), `docs/stack.md` (fonte e módulos), os dois READMEs e a linha 009 de `specs/README.md`.
- **Não muda:** `wrangler.json`, as dependências, a política da página inicial, os leitores de DMARC, SPF e DKIM por DNS.

## Riscos

| Risco                                                             | Mitigação                                                                                                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A divisão do CSS e do `pagina.js` muda algo na página inicial     | Comparação de imagem antes e depois, nas quatro páginas de hoje, claro e escuro, do celular ao desktop: zero diferença na etapa da divisão |
| A pessoa lê "passou" como "pode confiar"                          | O sentido do RF-06 aparece junto da frase, e o aviso de quem afirma vem antes dos cartões; o teste do ADR-13 barra veredito                |
| Um provedor escreve os campos de um jeito que nenhum teste prevê  | A leitura nunca lança: o que não entende vira "não reconhecido", "sem registro" ou linha ignorada e contada                                |
| Um texto montado para travar a página                             | Leitura linear, limite de entrada e teto de desenho (ADR-6), com teste de tempo no limite                                                  |
| A hospedagem passa a tratar a remoção de cabeçalho de outro jeito | A conferência pós-deploy falha; enquanto isso, a `<meta>` mantém a política sem conexões, porque o navegador aplica todas as que recebe    |
| Os menus do Gmail e do Outlook mudam de nome                      | Os passos ficam num lugar só por idioma, e a página mostra também como é um cabeçalho, para a pessoa reconhecer o texto certo              |
| O exemplo ou um teste ganha um cabeçalho real por descuido        | Um teste confere que todo domínio e IP do exemplo e dos cabeçalhos de teste é reservado para documentação                                  |

## Testes

**Pontos de encaixe** (onde cada teste observa o comportamento):

| Ponto                                                        | O que pega                                                                                            | O que deixa passar                                |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `analisarCabecalho(texto)`                                   | Erro de leitura: dobra, corpo, fuso, forja, entrada hostil e lenta                                    | Frase errada, dado certo mostrado no lugar errado |
| `apresentarCabecalho(textos, analise)`, nos dois idiomas     | Selo, frase, sentido, aviso e relação trocados; veredito; diferença entre idiomas                     | Erro ao montar o elemento                         |
| `iniciarCabecalho(textos)`, com o documento falso dos testes | Marcação virando elemento, link indevido, resultado de duas mensagens, texto perdido no exemplo, foco | Aparência, rolagem e leitura em voz               |

A aparência é conferida contra o desenho de referência, a 390 e 1280 px, nos dois temas. O que depende do navegador de verdade é conferido nele: rede sem nenhum pedido ao analisar, campo vazio ao recarregar, NVDA, e o Lighthouse nas quatro páginas.

1. **Leitura:** cada critério do RF-04 ao RF-08 tem um caso, com cabeçalho montado no próprio teste e só com nomes e IPs de documentação.
2. **Forja:** um `Received` falso com o nome do provedor não ganha traço cheio (ADR-7); um `dmarc=pass` num segundo campo não vira selo (ADR-8); um nome codificado com `<endereço>` dentro não vira endereço (ADR-11).
3. **Tempo:** no limite de 1 MB, milhares de campos, de dobras, de comentários aninhados e aspas abertas terminam em menos de um segundo cada, e o desenho respeita o teto.
4. **Privacidade:** a política das duas páginas na `<meta>` e no `_headers`; o lint recusando cada item do ADR-5; os `import` a partir de cada entrada (ADR-2). Cada proibição tem o controle positivo: um arquivo de exemplo que a viola e é recusado.
5. **Catálogo:** mesmas chaves, marcadores e trechos entre crases nos dois idiomas; todo código das listas fechadas com texto, e todo texto com código; nenhuma palavra de veredito fora da lista.
6. **Páginas:** esqueleto igual entre idiomas, abas com o `aria-current` certo e sem parâmetro, `canonical`, `hreflang` recíproco, `og:*` e o sitemap com quatro endereços.
7. **Regressão:** os testes da página inicial passam sem mudar o que esperam, fora a lista de arquivos e as abas (RNF-07).
8. **Portão** (`format:check`, `lint`, `typecheck`, `test`) no fim de cada etapa, com o resultado registrado.

## Ajustes feitos na implementação

1. **ADR-2, a lista recolhida:** a regra `.tentados summary` ficou no `pagina.css`, e não no `verificacao.css` com o resto do DKIM: o desenho de referência usa a mesma lista recolhida nos outros registros da página nova.
2. **ADR-2, o que mais saiu do `pagina.css`:** além do que a tabela de componentes lista, foram para o `verificacao.css` os achados com as gravidades, o título do resultado, a linha de cima do cartão de registro e o convite do MailVigil, que também só a verificação de domínio usa.
3. **ADR-3, a fonte:** a tabela `STAT` também saiu, porque só serve a uma família variável. O arquivo ficou com 11.068 bytes, 4 a menos que a medida do ADR; os caracteres são os mesmos.
4. **Conferência da hospedagem:** o `conferir-hospedagem.mjs` compara as duas folhas com o que está no ar já na etapa 1. Sem isso, as regras que mudaram de arquivo deixariam de ser conferidas até a etapa 5.
5. **Teste da linha de selos:** o `test/linha-de-selos.test.js` não mudou, porque `desenharVeredito` é só da verificação de domínio e continua em `pagina.js`.
6. **ADR-3 e Impacto, o peso:** a fonte menor paga a divisão, mas não abre a folga prevista. Os arquivos divididos comprimem pior e cada pedido custa cerca de 900 bytes de cabeçalhos HTTP, então os dois pedidos novos somam perto de 3,9 mil bytes, e não 2 mil. Com as abas, a inicial deve ficar perto de 151,8 mil bytes, abaixo do limite de 153.600; o valor do endereço real é medido na etapa 6.
7. **ADR-5, o lint:** proíbe também `SharedWorker` e `Image`. A política da página deixa carregar imagem do próprio site, então um endereço de imagem montado com o texto colado chegaria à hospedagem.
8. **ADR-6, os tetos:** os 20 valem também para os resultados dentro de cada um dos outros registros, com o resto contado ("mais 1.500"). As assinaturas que passaram vêm antes das outras, para a que explica o selo não ficar fora do corte.
9. **ADR-8, o modelo de dados:** o `Resultado` ganhou `origem`, a propriedade de onde veio o domínio. É o que distingue o SPF do endereço de envio do SPF do nome de apresentação.
10. **ADR-12, o marcador:** vale também para o separador de linha, para o que o Unicode manda ignorar e para a crase, que separa os trechos de código no catálogo.
11. **ADR-13, um caso a mais:** o primeiro registro pode existir e não trazer nenhum dos três métodos. A frase passa a ser "`{servidor}` não registrou SPF, DKIM nem DMARC", com o mesmo sentido de quando não há registro.
12. **RF-02, o que é um cabeçalho:** o texto é reconhecido se tem ao menos um dos campos que a página mostra (`Authentication-Results`, `Received`, `From`, `Reply-To`, `Return-Path`). Só `Subject` ou `To` não bastam: os três cartões ficariam vazios.
13. **Impacto, os testes de catálogo:** o `textos-achados` não mudou, porque só trata dos achados da verificação de domínio. A cobertura dos códigos novos ficou no `paridade-textos`, e o `fonte-dos-titulos` também passou a percorrer a lista de catálogos, já que a frase principal é um título.
14. **ADR-13, o registro cortado:** aspas ou parênteses que não fecham vão até o fim do campo, e o que vinha depois não é lido. Para isso não parecer falta de registro, o `Registro` ganhou `incompleto`, e o sentido e a explicação dizem que o resto não foi lido.
15. **RF-04, a dobra:** só espaço e tabulação continuam a linha de cima, como na norma. Uma linha que começa por outro tipo de espaço é solta e contada: o servidor não a leu como parte do registro dele.
16. **ADR-8, o SPF:** com mais de uma identidade no registro, vale a do `smtp.mailfrom` antes de qualquer outra, e não só antes do `smtp.helo`.
17. **Apêndice A, dois textos:** o `none` do DMARC e o `neutral` do DKIM passaram a contar o que o servidor registrou. "Não publica DMARC" afirmava um fato sobre o domínio, e "não conseguiu processá-la" não vale para todo `neutral`.
18. **RF-07, o horário que não se lê:** `semEspera` ganhou o código `horario-ilegivel`. "Este servidor não registrou o horário" seria falso quando há um horário, mas num formato ou num fuso que a leitura não entende. Pelo mesmo motivo, o texto da etapa seguinte passou a ser "A etapa anterior está sem horário".
19. **ADR-10, o relógio:** o horário de uma etapa é comparado com o último conhecido antes dela, e não só com o da etapa anterior. É o que o desenho de referência mostra quando há uma etapa sem horário no meio.
20. **ADR-10, os fusos:** `UTC` é aceito, embora não esteja na norma, porque só tem um significado. Das letras militares só o `Z` vale: a norma avisa que as outras já foram usadas com o sinal trocado. A fração de segundo, que alguns servidores escrevem, é lida e descartada.
21. **ADR-7, a busca interrompida:** uma etapa em que um parêntese sem fim esconde quem recebeu encerra a busca, e tudo fica tracejado. Ela pode ser a etapa procurada, e seguir adiante deixaria um `Received` falso, mais abaixo, tomar o lugar dela.
22. **ADR-7, a nota:** há duas notas para quando tudo é tracejado: uma se o servidor que registrou o resultado não aparece no caminho, outra se o texto não diz quem registrou.
23. **RF-07, quem entregou:** o nome é o que o servidor se deu ao conectar. Se no lugar dele há um IP ou `unknown`, vale o que alguns servidores anotam no comentário (`HELO nome`, `helo=nome`). O IP entre colchetes vale antes do solto, porque o nome reverso, que quem envia controla, pode ser escrito como um endereço.
24. **RF-11, a data em inglês:** usa o formato médio ("Dec 12, 2026"), e não o curto, que deixaria o dia e o mês em dúvida. A duração mostra as duas maiores unidades ("1 h 2 min"), com as abreviações do próprio navegador.
25. **ADR-11, o que é ilegível:** o campo que programas de e-mail diferentes leriam de jeitos diferentes não é adivinhado: dois `@`, palavra solta ao lado do endereço, aspas, parêntese ou `<` sem fim, rota antiga (`<@a:b@c>`) e grupo com nome. Um endereço escrito no lugar do nome (`avisos@example.com <outro@example.net>`) é lido: o nome é o primeiro, e o endereço, o segundo.
26. **ADR-11, nomes fora da norma:** a vírgula sem aspas (`Silva, Ana <ana@example.com>`) e o parêntese no nome são aceitos como parte dele, porque são comuns e não mudam qual é o endereço. Na forma antiga, `ana@example.com (Ana)`, o nome é o do comentário.
27. **ADR-11, o domínio que se compara:** só passa ao `normalizarDominio` o domínio feito de letras, algarismos, ponto e hífen. Aquele módulo foi feito para o que se digita: corta em `/`, desfaz `%61` e descarta caractere invisível, e um domínio com qualquer um deles sairia como "mesmo domínio".
28. **Modelo de dados, o `Endereco`:** ganhou `vezes`, que a frase do campo repetido conta, e `dominio`, o nome como foi comparado, que a frase do subdomínio mostra. No campo repetido `enderecos` fica vazio, como no desenho de referência.
29. **RF-08, o subdomínio:** o selo é o mesmo nos dois sentidos, e a frase diz qual domínio fica dentro de qual. O selo da relação leva o código dela, e não um estado: o ícone depende do código, e a cor é sempre a neutra.
30. **RF-04, o texto codificado:** trechos vizinhos do mesmo conjunto de caracteres são decodificados juntos. Se os bytes não são daquele conjunto, o grupo inteiro aparece como está no texto, em vez de sair com caracteres trocados.
31. **ADR-6, os tetos:** os 20 valem também para os endereços de um campo, com o total na frase e na linha de aviso.
32. **ADR-12, o nome e o assunto:** viram marcador também as marcas de direção (U+061C, U+200E e U+200F), os separadores de linha e a crase. Os outros invisíveis ficam, como o ADR já dizia.
33. **RF-04, o assunto e a data:** a norma permite um `Subject` e um `Date`. Se houver mais, vale o de cima. A data é lida com as regras do ADR-10, e a que não se lê fica fora da linha.
34. **ADR-8, o registro sem nome:** o aviso de quem afirma ganhou um texto próprio para quando o registro não traz o nome do servidor. O geral manda conferir se aquele servidor é o do provedor, e ali não há nome para conferir.
35. **ADR-8, um registro por verificação:** alguns provedores escrevem um `Authentication-Results` para cada método. Só o primeiro vira selo, como decidido; os outros aparecem em "Outros registros", e a explicação do método ausente aponta para lá.
36. **ADR-12, o servidor de origem:** em "recebeu de", o nome do servidor passou a vir entre crases no catálogo, para o CSS o isolar do resto da frase. Na tela ele tem a letra do texto, sem fundo.
37. **ADR-12, o custo do isolamento:** num parágrafo com texto isolado o Chrome não aplica o `text-wrap: pretty`. A última linha de alguns parágrafos fica mais curta que a do desenho de referência; fora isso, as telas são iguais.
38. **ADR-12, o nome citado:** na explicação do remetente, o nome aparece entre aspas e sem elemento próprio. Ele já chega sem caractere de direção, e as aspas com letra latina logo depois impedem que ele troque a ordem do que está em volta; um teste confere que é o único caso.
39. **RF-02, os passos da recusa:** quando o texto não é um cabeçalho, o cartão copia os passos da seção "Onde achar o cabeçalho", que some enquanto isso, para eles não aparecerem duas vezes. O link para a seção passa a levar ao cartão.
40. **Testes, o documento falso:** a árvore da página é montada a partir do HTML de verdade. Um `id` trocado só no HTML ou só no script derruba o teste.
41. **RNF-04, a espera e o horário:** a distância entre os dois é do CSS, e o leitor de tela os lia grudados. Uma vírgula só para ele os separa; na tela nada muda.
42. **RF-04, o resumo do Gmail:** quem copia a tela "Mostrar original" inteira leva junto um resumo com "From:" ou "De:", e a leitura parava nele. O resumo se reconhece pelos rótulos "SPF:", "DKIM:" e "DMARC:", iguais em qualquer idioma, e só acima do primeiro `Received` ou `Authentication-Results` e antes da primeira linha vazia: quem envia a mensagem não consegue fazer a leitura pular o que o servidor escreveu. O aviso é o de linhas não reconhecidas, sem texto novo.
43. **RF-05, o `none` do DMARC:** a norma diz que o domínio não tem registro, mas o que a página lê é a anotação de um servidor. Num e-mail interno do Microsoft 365 ele anotou `dmarc=none` para um domínio com DMARC publicado. A frase passou a dizer que é uma anotação e onde conferir, e o selo é "Não encontrado": "Não usado" afirmava o que a página não sabe. A aba é citada pelo nome, sem link com o domínio, para nada do texto colado sair da página.
44. **RF-08, o `Return-Path` de outro domínio:** a explicação completa (é comum, o que conferir, sozinho não prova golpe) ficou só no `Reply-To`, para onde a pessoa responderia. No `Return-Path` a frase é a do desenho de referência: "É outro domínio. É comum quando a empresa envia por um serviço de e-mail." Esse é o caso normal de quem envia por um serviço, e quem recebe não tem o que conferir ali.
