# CLAUDE.md

Este arquivo orienta o Claude Code (claude.ai/code) ao trabalhar neste repositório.

## Visão geral do projeto

**DMARC Fácil** é um site estático que consulta o DMARC, o SPF e o DKIM de um domínio, explica cada registro em português e em inglês (duas páginas, `/` e `/en/`) e diz o próximo passo (de `p=none` para `quarantine` e `reject`). Tudo roda no navegador do visitante, por DNS-over-HTTPS: nenhum servidor nosso vê o domínio. Uma segunda ferramenta (spec 009, `/cabecalho-de-email/` e `/en/email-header/`) lê o cabeçalho de um e-mail colado, sem nenhuma conexão. O resultado termina com um convite ao MailVigil, que lê os relatórios DMARC (spec 006, RF-12).

Stack: JavaScript puro (módulos ES, sem build), HTML e CSS, Node 26 e pnpm 12 só para as ferramentas de desenvolvimento. Público, Apache-2.0. Não tem versão numerada: é uma página que se atualiza sozinha, e cada merge na `main` com o CI verde publica a nova (spec 007). Hospedado como Workers Static Assets da Cloudflare em `dmarc-facil.ryanmorais.com.br`.

## Comandos comuns

```bash
# Instala as dependências de desenvolvimento
pnpm install

# Ativa o hook de pre-commit (uma vez por clone)
git config core.hooksPath .githooks

# Roda todos os testes
pnpm test

# Roda um arquivo de teste só
node --test test/dominio.test.js

# Testes com cobertura
pnpm test:coverage

# Confere os links da lista de seletores DKIM
pnpm links:dkim

# Confere o que está no ar contra public/ (rede; endereço lido do wrangler.json)
pnpm hospedagem:conferir
```

O portão de qualidade, na ordem do CI e do pre-commit:

```bash
# Confere a formatação (sem alterar arquivos)
pnpm format:check

# Lint
pnpm lint

# Checagem de tipos do JSDoc (nada é compilado)
pnpm typecheck

# Testes
pnpm test
```

```bash
# Corrige a formatação
pnpm format
```

## Arquitetura

```text
wrangler.json            # projeto de hospedagem (Worker só de assets): rota do domínio, ./public, 404-page; FONTE ÚNICA do endereço
package.json             # scripts do portão, devDependencies, packageManager (pnpm 12) e engines (Node 26)
pnpm-workspace.yaml      # configuração do pnpm 12: minimumReleaseAge e, quando houver, as exceções comentadas do pnpm audit
eslint.config.mjs, tsconfig.json, .prettierrc.json, .prettierignore # configuração do lint, da checagem de tipos e da formatação
CONTRIBUTING.md, SECURITY.md, CODE_OF_CONDUCT.md # como contribuir, como avisar uma vulnerabilidade, código de conduta
public/                  # o site: é o que vai para a hospedagem, sem build
  index.html, 404.html   # as páginas em português (CSP por <meta>, sem style= nem script inline; caminhos absolutos; canonical, hreflang e og:* em todas menos na 404; as abas, o texto de apoio, o rodapé e o seletor de idioma são HTML estático, fora do pagina.js)
  en/index.html, en/404.html # as mesmas em inglês, com o mesmo esqueleto (ids, classes e ordem; `test/pagina-estatica.test.js` compara); só mudam o texto, o `lang`, o `canonical`, a entrada e a imagem social; o resto é o da raiz, por caminho absoluto
  cabecalho-de-email/index.html, en/email-header/index.html # a análise de cabeçalho (spec 009), com a política própria
  _headers               # cabeçalhos de segurança (/*), cache longo das fontes (/fonts/*) e a política das páginas de cabeçalho, que remove a herdada (`! Content-Security-Policy`); a plataforma o consome, não o publica
  robots.txt, sitemap.xml # descoberta; citam o endereço da rota do wrangler.json; o sitemap lista as quatro páginas, cada uma com os `xhtml:link` de idioma
  .well-known/security.txt # contato de segurança (RFC 9116): os avisos privados do GitHub; o Expires vale até um ano à frente, e o teste de descoberta falha a menos de 30 dias do fim
  favicon.svg            # ícone da aba (o latão do logo, o mesmo nos dois temas)
  apple-touch-icon.png   # ícone de tela inicial (180 x 180, a chave em latão sobre branco)
  social-pt.png          # og:image do index (1280 x 640), a mesma da social preview do GitHub
  social-en.png, social-cabecalho-pt.png, social-cabecalho-en.png # o og:image das outras páginas; cada um igual, byte a byte, ao de docs/images/ (gerado do HTML ao lado pelo Chrome)
  css/pagina.css         # a folha comum, de todas as páginas (fontes, tokens claros e escuros, base, formulário, cartões, selos, rodapé, 404); fontes em fonts/ (OFL ao lado)
  css/verificacao.css    # o que só a verificação de domínio usa (linha de selos, registro cru, esqueleto de espera, achados, escada, seletores DKIM); carregada depois da comum
  css/cabecalho.css      # o mesmo, para a análise de cabeçalho; as 404 só carregam a comum
  js/                    # módulos ES carregados direto pelo navegador
    dominio.js           # valida e normaliza o domínio digitado (módulo puro: sem DOM, sem rede)
    nome-dns.js          # valida o nome DNS montado pela ferramenta antes de virar URL (puro)
    resposta-doh.js      # lê o JSON do resolvedor: situação e textos TXT, igual nos dois (puro)
    doh.js               # consultarTxt: fetch com tempo limite, privacidade e fallback Cloudflare → Google
    dmarc.js             # lerDmarc: escolhe o registro entre os TXT, lê as tags e aponta os achados (puro)
    spf.js               # lerSpf: escolhe o registro SPF, valida cada termo e aponta os achados (puro)
    spf-consultas.js     # lerSpfComConsultas: segue include/redirect e conta as consultas (consulta injetada, sem fetch)
    seletor-dkim.js      # normalizarSeletor, juntarSeletores: valida o seletor digitado e monta a lista (puro)
    seletores-dkim.js    # dados: seletores comuns com a documentação do provedor (e `chaveFixa`, onde o provedor define a chave), e orientações
    chave-rsa.js         # lerChaveRsa: mede o módulo da chave pública RSA do p= (leitor ASN.1 mínimo, puro)
    dkim.js              # lerDkim: escolhe o registro de um seletor, lê as tags e aponta os achados (puro)
    dkim-busca.js        # buscarDkim: tenta os seletores com concorrência limitada (consulta injetada, sem fetch)
    chave-fixa.js        # ajustarChaveFixa: chave abaixo de 2048 bits num seletor com `chaveFixa` vira `info`; selo e cartão usam a mesma função (puro)
    tipos.js             # só typedef: a recusa (motivo em código + valor), o estado de cada parte (verificando, pronto, falha) e da verificação
    selo.js              # calcularSelo: a regra única do selo dos três cartões (puro)
    escada.js            # montarEscada: degraus none/quarantine/reject, próximo passo e ressalvas (puro)
    textos/              # o catálogo de textos: dado puro por idioma, mais o código que escolhe a frase
      en/                # o inglês: as mesmas chaves do `pt/` (o tipo `Textos` e `test/paridade-textos.test.js` conferem); chaves em português, valores em inglês
      pt/                # o português, a referência: index.js (`textos = { achados, interface, motivos }`), achados.js (um texto por código de achado, com o `rotuloDoDetalhe` no código que traz `detalhe`, mais o `generico`), interface.js (selos, degraus, anúncios e demais frases montadas por script), motivos.js (a frase de cada código de recusa e falha)
      resolver.js        # textoDoAchado(textos, achado) e textoDoMotivo(textos, recusa): o código vira frase, com a guarda de código sem entrada
      tipos.js           # só typedef: `Textos` (o tipo do catálogo vem do português) e a forma de cada texto
    preencher.js         # preencher, cortarTexto, partirCodigo: {nome} vira o valor, o texto de terceiros sai cortado e limpo, a frase se parte em texto e código (puro)
    apresentacao.js      # cartões de DMARC, SPF e DKIM prontos para desenhar, linha de selos, seletores digitados, anúncios (puro)
    endereco.js          # ?dominio= do endereço compartilhável e `montarEnderecoIdioma` (a base do link de idioma mais o texto do campo, codificado; puro: preenche o campo, não verifica)
    verificador.js       # criarVerificador: as três partes em paralelo, descarta a verificação anterior (consulta injetada)
    dom.js               # criar, urlHttps: o único jeito de um texto virar nó (lista fixa de tags e atributos)
    desenho.js           # o que as páginas desenham igual: pegar, c (atalho de criar), trechos, icone, desenharSelo, irAoResultado; só importa dom.js e preencher.js
    pagina.js            # o único módulo com location/history (document, só ele, o desenho.js e o cabecalho/pagina.js): `iniciarPagina(textos)` liga o formulário e desenha o resultado, e `ligarLinksDeIdioma` faz os links PT/EN levarem o texto do campo; não faz nada ao ser importado
    entrada-pt.js, entrada-en.js # a entrada de cada HTML: chama iniciarPagina com o catálogo do idioma (três linhas; um idioma, uma entrada)
    cabecalho/           # a análise de cabeçalho de e-mail (spec 009); tudo puro, menos o pagina.js
      campos.js          # lerCampos: texto colado → campos; separar: valor → palavras, aspas e comentários
      autenticacao.js    # lerAutenticacao: um Authentication-Results → servidor e resultados; escolherResultado: qual vale
      caminho.js         # lerCaminho: os Received → etapas, horários e esperas; somarEsperas; lerData: o Date
      enderecos.js       # lerEnderecos: From, Reply-To e Return-Path → nome, endereço e relação; decodificar: RFC 2047
      analise.js         # analisarCabecalho: limite de 1 MB, recusas e a reunião dos leitores
      apresentacao.js    # apresentarCabecalho, apresentarRecusa: análise + catálogo → mensagem, frase, selos, endereços, caminho e avisos
      pagina.js          # iniciarCabecalho(textos): o formulário, o exemplo, a recusa e o resultado desenhado
      entrada-pt.js, entrada-en.js # a entrada de cada HTML
      textos/            # o catálogo: pt.js (a referência), en.js e tipos.js, com o exemplo fictício
test/                    # testes com o runner nativo do Node (node:test); ajudas/ monta chaves, estados, os catálogos (textos.js: catálogo novo entra na lista `FERRAMENTAS`), os cabeçalhos fictícios (cabecalhos.js), a linha de base dos textos, um documento falso (`montarPagina` monta a árvore do HTML de verdade), as folhas de estilo (folhas.js: teste que lê CSS lê todas por ela), os `import` de um módulo (imports.js), os caracteres de uma fonte (woff2.js), o site falso da hospedagem (site-falso.js) e o `fetch` falso dos scripts rodados num processo filho (fetch-falso.js)
scripts/                 # scripts em Node (conferir-links-dkim.mjs: links dos provedores; conferir-hospedagem.mjs: o que está no ar)
docs/                    # documentação do projeto
  stack.md               # mapa de cada tecnologia: o que faz, por que, o que estudar
  images/                # logo oficial (SVG), as capturas usadas nos README e as fontes das imagens sociais (HTML e PNG)
specs/                   # specs de cada marco (requirements, design, tasks)
.githooks/pre-commit     # portão de qualidade local, o mesmo do CI
.claude/                 # hooks do Claude Code (scripts em hooks/, ligados por settings.json)
.github/                 # workflows (ci, codeql, dependency-review, links-dkim, lighthouse, deploy), Dependabot, templates; lighthouse/ tem os limites (producao-*.json medem o endereço real)
```

Camadas: a lógica de parsing (DMARC, SPF, DKIM) e de validação mora em módulos puros de `public/js/`, sem DOM nem rede, para rodar igual no navegador e nos testes. O que toca o DOM e a rede fica em módulos separados, finos. **Módulo puro não carrega frase:** os módulos devolvem códigos e dados, e a frase mora no catálogo de `textos/<idioma>/`, que `selo.js`, `escada.js` e `apresentacao.js` recebem como primeiro parâmetro (`textos`); só a entrada do idioma importa o catálogo (`test/textos-injecao.test.js`). O que cada página carrega é uma lista fechada: módulo novo entra nela de propósito (`test/modulos-por-pagina.test.js`). Detalhe da stack em [docs/stack.md](docs/stack.md); o porquê de cada decisão, nas specs de [specs/](specs/).

> ⚠️ **Não regredir: conteúdo de registro TXT é dado de terceiros.** Todo texto vindo de DNS entra na página só com `textContent`, nunca `innerHTML`. Um registro TXT pode conter `<script>`. Duas camadas: a regra de lint de `public/**` (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`; `test/lint-dom.test.js`) e `criar` de `dom.js`, que recusa tag, atributo e `href` fora da lista (`test/dom.test.js`).

> ⚠️ **Não regredir: o domínio vai dentro de uma URL.** Tudo o que o visitante digita passa por `normalizarDominio` antes de virar consulta DoH. Nenhum módulo monta URL de consulta com texto cru.

> ⚠️ **Não regredir: o endereço público tem uma fonte só, a rota do `wrangler.json`.** `canonical`, `og:url`, `og:image`, `robots.txt`, `sitemap.xml`, os limites `producao-*.json` e a conferência derivam dele; os testes (`descoberta`, `lighthouse-producao`) falham se divergirem. A CSP que o `public/_headers` dá a cada endereço é a da `<meta>` da página mais `frame-ancestors 'none'` (`test/cabecalhos.test.js`).

> ⚠️ **Não regredir: o idioma é o endereço.** A página em cada idioma é um endereço (`/` e `/en/`); nunca se escolhe o idioma por `navigator.language`, cookie ou armazenamento do navegador (a regra de lint de `public/**` proíbe, `test/lint-dom.test.js`). O seletor PT/EN são links reais, e o `pagina.js` só acrescenta o `?dominio=` neles, com base fixa e `URLSearchParams` (`test/idiomas-links.test.js`). Texto novo no catálogo começa pelo `pt/`; o `en/` tem de ter as mesmas chaves, marcadores `{nome}` e trechos entre crases.

> ⚠️ **Não regredir: o cabeçalho colado não sai do navegador.** As páginas dele têm `connect-src 'none'`, na `<meta>` e no `_headers`, e as abas e o seletor de idioma não levam nada do campo. Em `public/js/cabecalho/` e nos quatro módulos comuns, o lint proíbe rede, `location`, `history` e `import()` (`test/lint-dom.test.js`). Nenhum cabeçalho real entra no repositório: exemplo e teste usam só domínio e IP de documentação (`test/cabecalhos-ficticios.test.js`), e os textos nunca dão veredito (`test/cabecalho-veredito.test.js`).

> ⚠️ **Não regredir: sem log e sem rastreador.** Nenhum log de domínios consultados, nenhum script de terceiro na página. Só a estatística agregada da hospedagem. A página diz ao visitante que o resolvedor DoH (Cloudflare, ou Google no fallback) vê o domínio e o IP.

## Convenções

- **Idioma do código, comentários, commits e specs: português** (projeto público e educativo). Strings visíveis, no idioma da página (`textos/pt/` e `textos/en/`; o português é a referência: texto novo começa por ele). Nomes técnicos universais (`DoH`, `TXT`, `DKIM`) ficam como são.
- **Estilo dos arquivos:** siga o do restante do repositório: cabeçalho `@file` e JSDoc completo nas funções exportadas, `// @ts-check`, comentários que explicam o porquê, formatação pelo Prettier (`pnpm format`).
- **Marca:** a chave com o D no anel, em latão `#9a7009` nos dois temas, e os botões em tinta que inverte com o tema (ADR-16 da spec 006); `Sora` 800 no nome, `JetBrains Mono` no código. SVG oficial em `docs/images/`, um `<path>` só, sem `evenodd` (a haste encosta no anel); o teste `test/logo.test.js` o guarda, e o título dos README usa o próprio SVG, solto. Fontes locais na página final, nunca CDN.
- **Interface:** escada `none` → `quarantine` → `reject` com a etiqueta "Próximo passo" no degrau seguinte ao atual; o cartão de DMARC fica só com registro e selo. As decisões de layout estão na spec 006 (`specs/006-pagina/design.md`). Mudança de interface passa antes pela spec da página, não começa pelo código.
- **DKIM:** nunca dizer "você não tem DKIM"; dizer "não encontrei nesses seletores" (o seletor é escolha do remetente e não dá para listar). 15 a 20 seletores comuns em arquivo de dados, com link da doc de cada provedor, mais campo livre.

## Qualidade e automação

- **CI** (`.github/workflows/ci.yml`): job `qualidade` (Prettier, ESLint, `tsc`, testes) e job `seguranca` (`pnpm audit --audit-level high`: só alta e crítica reprovam, a severidade que fura a carência). Mais CodeQL e `dependency-review`. Toda `uses:` fixada por SHA, `runs-on: ubuntu-26.04`, todo `actions/checkout` com `persist-credentials: false`.
- **Links DKIM** (`.github/workflows/links-dkim.yml`, `pnpm links:dkim`): toda segunda abre cada `documentacao` de `public/js/seletores-dkim.js`, também a de `chaveFixa`; run vermelho = link quebrado ou página que não cita mais o seletor (a de `chaveFixa`, os 2048 bits). Não é check obrigatório. Ao mexer na lista, atualize o `conferido` do item.
- **Lighthouse CI** (`.github/workflows/lighthouse.yml`, limites em `.github/lighthouse/{mobile,desktop}.json`): mede as seis páginas de `public/`; acessibilidade = 1 e as outras notas ≥ 0,95, peso abaixo de 150 KB. Não é check obrigatório. O `@lhci/cli` entra por `npx`, nunca como dependência (a árvore dele derruba o `pnpm audit`).
- **Deploy** (`.github/workflows/deploy.yml`, spec 007): roda depois do `CI` verde na `main` (`workflow_run`, só `push` do próprio repositório) e por `workflow_dispatch`; ambiente `producao` com os segredos da Cloudflare; publica com `npx wrangler@<WRANGLER_VERSION>` (não é dependência; a carência do `npx` e o passo sem segredo estão no `docs/stack.md`), confere o que ficou no ar (`scripts/conferir-hospedagem.mjs --aguardar`, até 1 min: em cada página, cabeçalhos, HTML byte a byte, endereço sem a barra e a 404 logo abaixo; e os arquivos de descoberta, `security.txt` incluso) e mede o endereço real com o Lighthouse (`producao-{mobile,desktop}.json`). As versões do `wrangler` e do `@lhci/cli` são revistas à mão todo mês (o Dependabot não vê `npx`). Para desfazer um deploy ruim, reverta o commit na `main` (o `wrangler rollback`, com credencial da conta, é só o caminho de emergência).
- **Ruleset `proteger-main`:** PR obrigatório, só squash, histórico linear, `qualidade` e `seguranca` exigidos. Nada de commit direto na `main`.
- **Pre-commit** (`.githooks/pre-commit`): o mesmo portão do CI em modo verificação.
- **Hooks do Claude** em `.claude/`: `proteger-gerados` (PreToolUse, bloqueia edição manual do `pnpm-lock.yaml`), `formatar` (PostToolUse, Prettier no arquivo editado) e `validar` (Stop, ESLint + `tsc` se há `.js`/`.mjs` alterado; testes ficam no pre-commit); `ferramentas.mjs` guarda os utilitários que os três usam. Os dois primeiros só agem em arquivo do projeto; o `test/hooks.test.js` confere isso e os comandos.

## Fluxo de trabalho

Desenvolvimento guiado por specs: requirements, design e tasks, cada um aprovado antes do seguinte, numa pasta `specs/NNN-nome/` por marco. Convenções de numeração e status em [specs/README.md](specs/README.md). Uma branch por PR; o PR é mesclado pelo mantenedor depois da revisão. Antes de abrir o PR, rode o portão de qualidade e confira se o README (nas duas línguas), este arquivo e `docs/stack.md` refletem a mudança.

**Issue, PR ou spec, conforme o tamanho da mudança:**

- **Simples** (escopo evidente pelo diff, sem decisão a discutir: texto, docs, dependência, CI,
  correção pontual): direto num PR.
- **Complexa** (pede contexto, tem mais de uma solução, muda comportamento visível ou cabe em mais
  de um PR): uma issue antes, e o PR a fecha com `Closes #N`.
- **Grande** (funcionalidade nova, arquitetura, contrato público, migração): uma spec em `specs/`
  (requirements → design → tasks, cada fase aprovada antes da seguinte), acompanhada por uma issue.

Na dúvida, o nível de cima.

## Gestão de dependências

pnpm 12 (campo `packageManager` do `package.json`); `package.json` e `pnpm-lock.yaml` sempre juntos no commit. **Não há dependência de runtime**: o que vai ao navegador é código nosso, sem biblioteca. Só ferramentas de desenvolvimento (ESLint, Prettier, TypeScript como verificador de JSDoc, `@types/node`).

> Cuidado: `pnpm-workspace.yaml` guarda a configuração do pnpm 12 (o campo `pnpm` do `package.json` é ignorado): `minimumReleaseAge` de uma semana e, quando houver, as exceções aceitas do `pnpm audit` (`auditConfig.ignoreGhsas`), cada uma com o motivo e a condição de saída comentados ali.

> Cuidado: o Dependabot agrupa minor e patch num PR por ecossistema, com cooldown de 7 dias. Revise cada PR pelo diff e pelo changelog do pacote.
