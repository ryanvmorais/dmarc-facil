# A stack, e o porquê

Cada tecnologia que sustenta o DMARC Fácil: o que faz, por que foi escolhida no lugar da alternativa e os poucos conceitos que valem estudar primeiro.

Este mapa não é exaustivo: o grafo completo de versões está no `pnpm-lock.yaml` e as decisões de cada marco vão nos blocos `### ADR-N` de `specs/*/design.md`. Aqui está a forma do projeto e o raciocínio por trás de cada peça. Hoje ele cobre os marcos até o `v0.8`; depois do `v0.2`, só o `v0.6` (a página: fontes locais, CSP por `<meta>`, History API e Lighthouse CI), o `v0.7` (a hospedagem: Workers Static Assets, `_headers`, HSTS e o deploy por `wrangler`) e o `v0.8` (o inglês: catálogo de textos por idioma, `hreflang` e links reais de idioma) trouxeram tecnologia nova.

O projeto é um site estático e um conjunto de ferramentas que só existem na máquina de quem desenvolve:

```text
public/js/*.js (módulos ES, sem build)  ──►  o navegador carrega direto
        ▲
        │ os mesmos arquivos
test/*.test.js (node:test, Node 26)
        ▲
        │ conferidos por
Prettier · ESLint · tsc (JSDoc)  ──►  pre-commit local e job `qualidade` do CI
```

---

## Linguagem e módulos

### JavaScript (ES2024, módulos nativos)

O código do site. Cada arquivo de `public/js/` é um módulo ES (`import`/`export`) que o navegador carrega direto, sem bundler. O `"type": "module"` do `package.json` faz o Node ler os mesmos arquivos do mesmo jeito nos testes.

**Por que este:** o site é pequeno e a promessa é "sem dependência de runtime". Um framework ou um bundler custaria peso, superfície de ataque e um passo de build para uma página que faz uma consulta e mostra o resultado. Alternativa descartada: TypeScript compilado, que exigiria build.

**Como se divide:** sem bundler, cada `import` é um pedido de rede, então a divisão dos arquivos é também a do peso. O que serve a qualquer página fica em módulos comuns (`dom.js`, `desenho.js`, `preencher.js`, `dominio.js`) e em `css/pagina.css`; o que só a verificação de domínio usa, nos outros módulos e em `css/verificacao.css`. O `test/modulos-por-pagina.test.js` segue os `import` de cada entrada e o `test/folhas-de-estilo.test.js` confere as folhas de cada página: nenhuma baixa o que não usa.

**Estudar:** `import`/`export` e módulos ES no navegador (`<script type="module">`), `fetch`, `URL` (a plataforma já converte domínio internacional em punycode), `textContent` contra `innerHTML`.

**Docs:** [MDN: módulos JavaScript](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Modules).

### JSDoc com `// @ts-check` e TypeScript como verificador

Os tipos vivem em comentários JSDoc (`@param {string}`, `@returns`, `@typedef`) dentro dos próprios `.js`. O `tsc --noEmit` lê os comentários e confere o código em modo `strict`; nada é compilado, e o que vai ao navegador é o arquivo que está no repositório.

**Por que este:** dá a segurança de tipos do TypeScript sem o passo de build. Alternativa descartada: arquivos `.ts`, que o navegador não executa sem transpilar. O `tsconfig.json` liga `noUncheckedIndexedAccess`, que obriga a tratar o `undefined` de um índice fora do limite.

**Estudar:** `@typedef` e `@param` com tipos de união, `// @ts-check`, `strict` e `noUncheckedIndexedAccess`.

**Docs:** [TypeScript: JSDoc em arquivos JS](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html).

---

## Rede

### DNS-over-HTTPS (DoH) com `fetch`

O navegador não fala DNS direto, então a página pergunta a um resolvedor público por HTTPS: `fetch` de uma URL com `name` e `type=TXT`, e o resolvedor devolve JSON. A Cloudflare (`cloudflare-dns.com/dns-query`) é a primeira; o Google (`dns.google/resolve`) é o fallback. A consulta vai sem cookie nem `Referer`, com tempo limite (`AbortSignal.timeout`) e sem seguir redirecionamento.

**Por que este:** não há servidor nosso no meio, então nenhum servidor nosso vê o domínio consultado. Os dois resolvedores liberam CORS para qualquer origem, o que foi medido no navegador. Alternativa descartada: um backend que fizesse a consulta, que passaria a ver (e a poder registrar) cada domínio. O resolvedor vê o domínio e o IP do visitante, e a página diz isso.

**Estudar:** `fetch` e `AbortSignal.timeout`, CORS (por que `Accept` não dispara preflight), os códigos de `Status` do DNS (0 sem erro, 2 SERVFAIL, 3 NXDOMAIN), tipo de registro TXT e como um TXT longo vira vários pedaços de 255 bytes.

**Docs:** [Cloudflare: DNS sobre HTTPS em JSON](https://developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/make-api-requests/dns-json/) · [Google: DNS-over-HTTPS (JSON)](https://developers.google.com/speed/public-dns/docs/doh/json).

---

## Página

### Fontes locais (Sora 800 e JetBrains Mono 400)

O corpo do texto usa a fonte do sistema (`system-ui`); só dois arquivos `woff2` do subconjunto latino vêm de `public/fonts/`: a Sora 800 (títulos e o nome) e a JetBrains Mono 400 (registros e trechos de código). O CSS os declara em `@font-face` com `font-display: swap` e URL relativa à própria folha.

**Origem e conferência (baixados em 2026-10-31):** o endereço que o CSS do Google Fonts devolve para o subconjunto latino, em `fonts.gstatic.com`, com o cabeçalho `wOF2` conferido. A JetBrains Mono foi reduzida depois com `pyftsubset` (fonttools) para ASCII, Latin-1, aspas e reticências, sem as tabelas de layout (ligaduras `calt`, `kern`), `STAT`, `GDEF`, `gasp` e `prep`: de 21 168 para 7244 bytes. Sem as ligaduras, o `==` do fim de uma chave DKIM aparece como dois sinais, como no registro. Caractere fora do subconjunto cai na fonte monoespaçada do sistema.

A Sora foi reduzida ao Latin-1 e à pontuação tipográfica do português e do inglês (travessões, aspas curvas e reticências), com o espaçamento entre pares (`kern`) e as ligaduras (`liga`), sem a tabela `STAT`, que só serve a uma família variável: de 14 864 para 11 068 bytes. Saíram 25 caracteres que nenhum título usa; a largura e o desenho dos que ficaram não mudam. O `test/fonte-dos-titulos.test.js` confere que todo caractere dos títulos e dos catálogos existe nela. O comando, com o fonttools 4.69.1 e o brotli 1.2, sobre o arquivo original (SHA-256 `b3058cd014993defb5c446d9ccdeba7f994c4b7f0ff2b50b2b213944af0f176e`):

```bash
pyftsubset Sora-800-latin.woff2 --flavor=woff2 --layout-features=kern,liga,mark,ccmp --drop-tables+=STAT --unicodes=U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026 --output-file=Sora-800-reduzida.woff2
```

| Arquivo                         | Bytes  | SHA-256                                                            | Licença                                                                                                     |
| ------------------------------- | ------ | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `Sora-800-latin.woff2`          | 11 068 | `52ffb968f454919d7dc1d3af14179e4e74662005c5ea4f41d9a6ba0641b028c3` | OFL 1.1, `OFL-Sora.txt` (de [sora-xor/sora-font](https://github.com/sora-xor/sora-font))                    |
| `JetBrainsMono-400-latin.woff2` | 7 244  | `66cdc7887a7b6c3edd1555514f84251a3c9a6209fee8eb1d446d6fcd87157d21` | OFL 1.1, `OFL-JetBrainsMono.txt` (de [JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono)) |

**Fontes de reserva:** com `swap`, o texto aparece primeiro numa fonte do sistema, mais estreita, e o título pulava de linha quando a Sora chegava (CLS no celular). Cada fonte nossa tem, logo depois dela na `font-family`, uma `@font-face` sobre uma fonte do aparelho (`local()`) esticada até as medidas dela com `size-adjust` e os `*-override`; o comentário em `pagina.css` diz quais fontes e como a conta foi feita. Se o texto dos títulos mudar muito, refaça a conta.

**Por que estas:** zero requisição ao Google Fonts (privacidade e `font-src 'self'` da CSP) e só uns 18 KB de fonte, o que ajuda o orçamento de 150 KB da página (o Lighthouse do endereço real mede os bytes transferidos). Alternativa descartada: uma fonte do corpo local (Inter somaria uns 100 KB).

**Estudar:** `@font-face` e `font-display`, subconjunto `unicode-range`, a licença OFL (o que ela exige ao redistribuir), os descritores de medida da `@font-face` (`size-adjust`, `ascent-override`) e o CLS.

**Docs:** [MDN: @font-face](https://developer.mozilla.org/pt-BR/docs/Web/CSS/@font-face).

### Tema escuro por `prefers-color-scheme`

A página segue o tema do sistema, sem botão e sem guardar escolha no navegador. As cores são tokens (`--cor-*`, `--selo-*`) em `:root`; um bloco `@media (prefers-color-scheme: dark)` redefine os mesmos nomes, e nenhuma outra regra do CSS conhece o tema. Por isso o hover do botão, o botão desabilitado e o logo também são tokens. A `<meta name="color-scheme" content="light dark">` das páginas e o `color-scheme` do CSS fazem campo, barra de rolagem e fundo inicial já nascerem no tema certo. O `favicon.svg` usa o latão do logo, que passa de 3:1 nos dois temas, então não precisa da própria `@media`. `test/tema-escuro.test.js` exige que o bloco escuro cubra todo token de cor e mede o contraste dos pares de texto e fundo nos dois temas.

**Por que este:** quem usa o sistema no escuro não toma um flash branco, e a escolha não precisa de JavaScript nem de armazenamento (a página promete não guardar nada). Alternativa descartada: botão de tema com `localStorage`, que traria estado, mais um controle e script antes da pintura.

**Estudar:** a media query `prefers-color-scheme`, a propriedade `color-scheme`, contraste WCAG (4,5:1 para texto, 3:1 para bordas e foco).

**Docs:** [MDN: prefers-color-scheme](https://developer.mozilla.org/pt-BR/docs/Web/CSS/@media/prefers-color-scheme) · [MDN: color-scheme](https://developer.mozilla.org/pt-BR/docs/Web/CSS/color-scheme).

### Content-Security-Policy por `<meta>`

Cada página declara no `<head>`, logo depois do `charset`, uma política que só deixa carregar script, estilo, imagem e fonte do próprio site e só deixa o JavaScript falar com os dois resolvedores DoH (`connect-src https://cloudflare-dns.com https://dns.google`). Nas páginas da análise de cabeçalho o `connect-src` é `'none'`: o texto colado não tem como sair, mesmo que o nosso código tenha um erro. Sem `unsafe-inline` nem `unsafe-eval`: por isso a página não usa `style=` nem script inline, e a largura dos esqueletos de "verificando" é classe do CSS. `test/pagina-estatica.test.js` compara o `connect-src` com os hosts de `RESOLVEDORES` em `doh.js`.

**Por que esta:** defesa em profundidade contra o que a regra de lint e o `criar` do `dom.js` não previrem (um registro TXT pode conter `<script>`). Alternativa descartada: cabeçalho HTTP, que depende da hospedagem (ela pode reforçar). Limite: o `<meta>` não aceita `frame-ancestors` nem `report-uri`, e só vale para o que vem depois dele.

**Estudar:** `default-src`, `script-src`, `connect-src`, por que `style=` conta como estilo inline, `base-uri` e `form-action`.

**Docs:** [MDN: Content-Security-Policy](https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Headers/Content-Security-Policy).

### DOM sem `innerHTML` (`dom.js` e a regra de lint)

Todo nó da página nasce de `criar(documento, tag, atributos, filhos)`: tag e atributo de uma lista fixa, texto sempre como nó de texto, `href` só `https`. O ESLint proíbe em `public/**` `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` e `new Function`. O teste usa um documento falso (`test/ajudas/documento-falso.js`) que lança se alguém atribuir `innerHTML`, e alimenta registros TXT hostis.

**Por que este:** o ⚠️ do `CLAUDE.md` pede duas camadas, proibir a forma e testar o ataque. Alternativa descartada: `jsdom` como dependência, só para testar uma função de 60 linhas.

**Estudar:** `textContent` contra `innerHTML`, XSS refletido e armazenado, por que `javascript:` num `href` executa.

**Docs:** [MDN: Node.textContent](https://developer.mozilla.org/pt-BR/docs/Web/API/Node/textContent).

### Versões por idioma: catálogo injetado, `hreflang` e links reais

A página existe em português (`/`) e em inglês (`/en/`), com o mesmo código. Nenhum módulo puro carrega frase: cada um devolve códigos e dados, e o texto mora num catálogo por idioma (`public/js/textos/pt/` e `textos/en/`, a mesma forma nos dois), que a entrada do idioma (`entrada-pt.js`, `entrada-en.js`) entrega a `iniciarPagina(textos)` e as funções de apresentação recebem como primeiro parâmetro. Os dois HTMLs são escritos à mão com o mesmo esqueleto, e um teste compara ids, classes e ordem. O seletor PT/EN são dois links reais; o script só acrescenta o `?dominio=` neles. Para o buscador, cada página cita as duas e a si mesma em `<link rel="alternate" hreflang>`, e o `sitemap.xml` repete a relação com `xhtml:link`.

**Por que estas:** o idioma é o endereço, então o clique do meio e o "copiar link" funcionam sem script e o buscador indexa cada língua. Alternativas descartadas: uma página só com o texto trocado por JavaScript (sem texto até o script rodar e um endereço para dois idiomas), `navigator.language` ou cookie (a página promete não guardar nada; a regra de lint proíbe) e um gerador de HTML (o projeto é sem build).

**Estudar:** `hreflang` e `x-default`, `<link rel="canonical">`, o atributo `lang` e a pronúncia do leitor de tela, injeção de dependência por parâmetro, `aria-current="page"`.

**Docs:** [Google: versões de uma página por idioma](https://developers.google.com/search/docs/specialty/international/localized-versions) · [MDN: hreflang](https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/a#hreflang) · [MDN: aria-current](https://developer.mozilla.org/pt-BR/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-current).

### History API (`history.replaceState`)

Ao verificar, a página troca o endereço para `?dominio=exemplo.com.br` sem criar entrada no histórico, para o resultado poder ser compartilhado. Abrir o link só preenche o campo; quem decide quando o domínio sai do navegador é o visitante, apertando o botão.

**Por que esta:** `replaceState` em vez de `pushState`, para o botão Voltar não andar por verificações. Alternativa descartada: verificar ao abrir o link, que dispararia uma consulta ao resolvedor sem o visitante pedir.

**Estudar:** `history.replaceState` contra `pushState`, `URLSearchParams`, `location.search`.

**Docs:** [MDN: History.replaceState()](https://developer.mozilla.org/pt-BR/docs/Web/API/History/replaceState).

## Ferramentas de desenvolvimento

### Node 26 e `node:test`

O Node só roda as ferramentas e os testes; ele não está no site. O runner nativo (`node --test`) acha os arquivos `test/*.test.js` e roda sem instalar nada; `--experimental-test-coverage` dá a cobertura.

**Por que este:** zero dependência de teste. Alternativas descartadas: Jest e Vitest, que trariam uma árvore grande de dependências para testar funções puras.

**Estudar:** `describe`/`it`, `node:assert/strict` (`assert.equal`, `assert.match`, `assert.doesNotMatch`), tabelas de casos (um array de pares entrada/saída percorrido num laço).

**Docs:** [Node.js: test runner](https://nodejs.org/api/test.html).

### pnpm 12

O gerenciador de pacotes das ferramentas de desenvolvimento. A versão fica no campo `packageManager` do `package.json`, e o CI a lê de lá. A configuração mora em `pnpm-workspace.yaml`: `minimumReleaseAge` (espera uma semana antes de aceitar uma release nova) e a lista de exceções do `pnpm audit`.

**Por que este:** lockfile estrito e o `minimumReleaseAge`, que dá ao `pnpm install` o mesmo cooldown de uma semana do Dependabot: uma release recém-publicada pode estar quebrada ou comprometida no dia em que sai.

**Estudar:** `pnpm install --frozen-lockfile` (o que o CI roda), `pnpm audit`, `minimumReleaseAge`.

**Docs:** [pnpm](https://pnpm.io/pt/).

### ESLint 10

Encontra erro de lógica no código (variável não definida, `==` no lugar de `===`, `var`). A configuração em `eslint.config.mjs` separa os globais do navegador (`public/`) dos do Node (`test/` e `scripts/`), para o `no-undef` não reclamar do que cada ambiente tem.

**Por que este:** é o linter padrão do ecossistema. O estilo fica com o Prettier, então não há regra de formatação no ESLint. As regras extras são `eqeqeq`, `no-var` e `prefer-const`, mais duas listas de proibição: em `public/**`, inserir HTML e guardar dado do visitante; nos módulos da análise de cabeçalho, também rede, endereço e histórico. As listas são compostas de propósito, porque um bloco mais específico do ESLint substitui as opções de uma regra, em vez de somar.

**Estudar:** configuração flat (`eslint.config.mjs`) e a ordem dos blocos, `globals`, `no-undef`, `no-restricted-globals` e `no-restricted-properties`.

**Docs:** [ESLint](https://eslint.org/docs/latest/).

### Prettier 3

Formata JavaScript, JSON, YAML e Markdown. O `pnpm format:check` falha se algum arquivo estiver fora do padrão e o `pnpm format` corrige.

**Por que este:** acaba com a discussão de estilo e deixa o diff do PR só com mudança de verdade.

**Estudar:** `.prettierrc.json`, `.prettierignore`, a diferença entre `--check` e `--write`.

**Docs:** [Prettier](https://prettier.io/docs/).

---

## Hospedagem

### Workers Static Assets (Cloudflare)

O site é a pasta `public/` servida como um Worker só de arquivos (uma pasta por endereço, com as páginas em inglês em `public/en/` e CSS, fontes e módulos compartilhados): o `wrangler.json` não tem `main`, só o nome, a pasta (`./public`), a rota do domínio `dmarc-facil.ryanmorais.com.br` e `not_found_handling: "404-page"`, que serve a `404.html` com status 404 em qualquer caminho que não existe. Nenhum código de servidor. O `workers_dev` e as pré-visualizações públicas ficam desligados, para o domínio ser o único endereço.

**Por que estes:** a zona `ryanmorais.com.br` já está na Cloudflare, requisição a arquivo estático é grátis e ilimitada, `_headers` vale, e a doc da Cloudflare manda começar projeto novo por Workers, não por Pages. Alternativas descartadas: Cloudflare Pages e outra hospedagem estática (sem ganho aqui).

**Estudar:** o que é um Worker, `assets.directory`, `not_found_handling`, domínio personalizado (`custom_domain`) e a diferença entre `workers.dev` e a rota própria.

**Docs:** [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/).

### `_headers`: cabeçalhos de segurança e cache

`public/_headers` dá ao servidor o que a `<meta>` não consegue: a `Content-Security-Policy` com `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy`. A CSP repete a da `<meta>` de cada página (um teste compara): a regra geral traz a da verificação de domínio, e as pastas da análise de cabeçalho removem a herdada (`! Content-Security-Policy`) e põem a delas, sem conexões. Sem a remoção, a plataforma juntaria as duas políticas num cabeçalho só. O cache segue a regra "revalidar o código, guardar as fontes": HTML, CSS e JS ficam com o padrão da plataforma e só `/fonts/*` leva `max-age` de um ano. O arquivo é consumido pela hospedagem e não é publicado.

**Por que este:** um cabeçalho para o site todo é o mais simples de testar. Os módulos ES importam uns aos outros por caminho fixo; cache longo neles misturaria versões.

**Estudar:** como várias regras do `_headers` se somam no mesmo endereço, `Content-Security-Policy` (`frame-ancestors`, `connect-src`), `Cache-Control` (`must-revalidate`, `immutable`), `ETag` e resposta 304.

### HSTS (`Strict-Transport-Security`)

`max-age=31536000` (um ano), sem `includeSubDomains` e sem `preload`: o navegador passa a falar só HTTPS com este subdomínio.

**Por que este:** o escopo é um subdomínio só deste site, e nada mais de `ryanmorais.com.br` é afetado. `preload` é quase irreversível e fica de fora.

**Estudar:** o que o HSTS protege (o primeiro acesso por `http://`), por que `preload` e `includeSubDomains` ampliam o alcance.

**Docs:** [MDN: Strict-Transport-Security](https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security).

### `wrangler` por `npx` e o ambiente `producao`

O `deploy.yml` publica com `npx --yes wrangler@<versão fixa> deploy`; o `wrangler` não é dependência do `package.json`, porque a árvore dele derrubaria o `pnpm audit` (o mesmo caso do `@lhci/cli`). Sem lockfile, a árvore é resolvida a cada deploy; a variável `npm_config_min_release_age` dá ao `npx` a mesma carência de 7 dias do `minimumReleaseAge`, para uma dependência indireta recém-publicada não rodar no passo que tem o token. E o `wrangler` é baixado num passo sem segredo, antes de publicar: os scripts de instalação da árvore dele rodam longe do token, e o passo que publica só reaproveita o cache do `npx`. Os segredos da Cloudflare (`CLOUDFLARE_API_TOKEN`, com o menor escopo possível, e `CLOUDFLARE_ACCOUNT_ID`) vivem só no **ambiente** `producao` do GitHub, restrito à `main`. O workflow roda depois do `CI` verde (`workflow_run`) e depois de publicar confere o que está no ar (`scripts/conferir-hospedagem.mjs --aguardar`, que repete por até um minuto, porque a hospedagem ainda serve a versão anterior por alguns segundos) e mede o endereço real com o Lighthouse.

**Por que este:** o deploy encadeia no CI sem repeti-lo, e PR ou fork nunca toca o segredo. Alternativas descartadas: `cloudflare/wrangler-action` (mais uma ação de terceiro no caminho do segredo) e a integração Git da Cloudflare (build e conferência ficariam fora do nosso CI).

**Estudar:** `workflow_run` contra `push`, ambientes e segredos de ambiente do GitHub, `wrangler rollback`, por que um token se limita à conta e à zona, e o `min-release-age` do npm.

**Docs:** [Wrangler](https://developers.cloudflare.com/workers/wrangler/), [ambientes do GitHub](https://docs.github.com/pt/actions/deployment/targeting-different-environments).

---

## Automação e segurança

### GitHub Actions

O CI tem o job `qualidade` (Prettier, ESLint, `tsc`, testes: o mesmo do pre-commit) e o job `seguranca` (`pnpm audit`). Toda `uses:` é fixada por SHA de commit, com a versão no comentário, e o runner é `ubuntu-26.04`, nunca `ubuntu-latest`. Um terceiro workflow, semanal (`links-dkim.yml`), abre os links de documentação da lista de seletores DKIM e acusa o que quebrou ou deixou de citar o seletor (ou, na página do provedor que define a chave, o tamanho de 2048 bits); não é check obrigatório, porque depende de sites de terceiros.

**Por que este:** é grátis em repositório público e fica ao lado do código. Fixar por SHA impede que uma tag movida troque o código que roda no CI sem ninguém ver.

**Estudar:** `on: pull_request`, `permissions: contents: read`, `concurrency`, pin por SHA.

**Docs:** [GitHub Actions](https://docs.github.com/pt/actions).

### CodeQL e `dependency-review`

O CodeQL analisa o código-fonte em busca de padrões de vulnerabilidade (sem build, `build-mode: none`). O `dependency-review` avisa no PR quando uma dependência nova traz vulnerabilidade conhecida. Nenhum dos dois é exigido pelo ruleset: um alerta novo não deve travar o PR que o conserta.

**Estudar:** a aba Security do GitHub, o que é um alerta de code scanning.

**Docs:** [CodeQL](https://docs.github.com/pt/code-security/code-scanning).

### Dependabot

Abre um PR por semana (domingo, 09:00, horário de Brasília) com as atualizações minor e patch agrupadas, para o npm e para as Actions. Release nova espera sete dias antes de ser proposta.

**Por que este:** os SHAs fixados das Actions envelhecem sozinhos; sem o Dependabot ninguém os atualiza. O cooldown dá tempo de uma versão quebrada ou comprometida ser retirada.

**Estudar:** `groups`, `cooldown`, a diferença entre atualização de versão e de segurança.

**Docs:** [Dependabot](https://docs.github.com/pt/code-security/dependabot).

### Lighthouse CI

Roda o Lighthouse sobre a pasta `public/` (`lhci autorun`, servidor estático embutido) nas seis páginas (a inicial, a de cabeçalho e a 404, em cada idioma), em celular e em desktop, três medições e a mediana. Limites em `.github/lighthouse/{mobile,desktop}.json`: acessibilidade = 1 e desempenho, boas práticas e SEO a partir de 0,95, além de contraste, console, CLS e peso (150 KB). Não é check obrigatório: a nota varia em runner compartilhado. Depois de cada deploy, o `deploy.yml` mede também o endereço real, com os mesmos limites (`producao-{mobile,desktop}.json`). O `@lhci/cli` entra por `npx` numa variável do workflow, e não no `package.json`, porque a árvore dele traz vulnerabilidades altas que derrubariam o `pnpm audit` do job `seguranca`. A auditoria `robots-txt` fica de fora: a CSP sem `connect-src 'self'` impede o Lighthouse de baixar o arquivo.

**Por que este:** pega regressão de carga, de acessibilidade e de estrutura antes do deploy. Não exercita a consulta DoH real.

**Estudar:** as quatro categorias do Lighthouse, `median-run`, o que mede o CLS.

**Docs:** [Lighthouse CI](https://googlechrome.github.io/lighthouse-ci/).

---

## Peças menores

| Peça             | Para quê                                                           |
| ---------------- | ------------------------------------------------------------------ |
| `@eslint/js`     | Preset `recommended` do ESLint.                                    |
| `globals`        | Lista dos globais do navegador e do Node para o `no-undef`.        |
| `@types/node`    | Tipos do Node para o `tsc` entender `node:test` e `node:assert`.   |
| `.githooks/`     | Hook de pre-commit versionado: o mesmo portão do CI.               |
| `.gitattributes` | Fim de linha `LF` em todo arquivo de texto, no Windows e no Linux. |

---

## O que deliberadamente não está na stack

- **Framework de interface (React, Vue, Svelte):** a página é uma entrada e um resultado; o framework custaria peso e um build.
- **Bundler (Vite, esbuild, webpack):** os módulos ES rodam no navegador sem empacotar.
- **Biblioteca de DNS ou de punycode:** o `URL` da plataforma converte domínio internacional, e a consulta é um `fetch`.
- **Servidor ou banco de dados:** a promessa é que nenhum servidor nosso vê o domínio digitado.
- **Rastreador, analytics de terceiros, CDN de fonte ou de script:** a página não carrega nada de fora; só a estatística agregada da hospedagem.
- **`wrangler` como dependência, Cloudflare Pages e ações de terceiros para o deploy:** o `wrangler` entra por `npx` numa versão fixa; o Pages foi preterido pelos Workers Static Assets.
- **Jest ou Vitest:** o `node:test` basta para funções puras.
