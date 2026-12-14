/**
 * @file Testes de `scripts/conferir-hospedagem.mjs`, a conferência do que está no ar (RF-06,
 * RF-07, RNF-04 da spec 007; ADR-6 e ADR-7).
 *
 * Offline: o `fetch` é o site falso de `ajudas/site-falso.js`, que serve os arquivos reais de
 * `public/` com os cabeçalhos do `_headers` real, e cada teste de falha estraga uma coisa só. O
 * que importa é que cada estrago derrube a verificação certa, que o site íntegro passe em todas
 * e que a linha de comando transforme o resultado no código de saída, nas anotações e no resumo
 * do run (rodada num processo filho, com o `fetch` trocado por `ajudas/fetch-falso.js`).
 */

// @ts-check

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import {
  compararCabecalhos,
  conferirHospedagem,
  enderecoDaRota,
  lerCabecalhosEsperados,
  repetirAtePassar,
  resolverCabecalhos,
} from "../scripts/conferir-hospedagem.mjs";
import {
  BLOCO_GERENCIADO,
  ENDERECO,
  FONTE,
  FONTES,
  GERAIS,
  PASTA,
  RAIZ,
  REVALIDAR,
  TEXTO_HEADERS,
  arquivo,
  criarBuscar,
  resposta,
} from "./ajudas/site-falso.js";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * @param {import("./ajudas/site-falso.js").Estrago} [estragar] - Ver `criarBuscar`.
 * @param {string} [pasta] - A pasta `public/` a comparar; a do repositório por padrão.
 * @returns {Promise<import("../scripts/conferir-hospedagem.mjs").ResultadoConferencia>} O
 *   resultado da conferência.
 */
const conferir = (estragar, pasta = PASTA) =>
  conferirHospedagem({ endereco: ENDERECO, pasta, buscar: criarBuscar(estragar) });

/**
 * @param {import("../scripts/conferir-hospedagem.mjs").ResultadoConferencia} resultado - O
 *   resultado.
 * @returns {string[]} Os nomes das verificações que falharam.
 */
const falhas = (resultado) => resultado.verificacoes.filter((v) => !v.ok).map((v) => v.nome);

/**
 * @param {import("../scripts/conferir-hospedagem.mjs").ResultadoConferencia} resultado - O
 *   resultado.
 * @param {string} nome - O nome da verificação.
 * @returns {string | undefined} O detalhe dela.
 */
const detalheDe = (resultado, nome) => resultado.verificacoes.find((v) => v.nome === nome)?.detalhe;

// As verificações do site íntegro, na ordem, com o detalhe de quando passam.
const INTEGRO = [
  ["Página inicial", "200, corpo idêntico ao index.html, cabeçalhos de segurança presentes"],
  ["Página 404", "status 404, corpo idêntico ao 404.html, cabeçalhos de segurança presentes"],
  ["Página em inglês", "200, corpo idêntico ao en/index.html, cabeçalhos de segurança presentes"],
  ["/en sem a barra", "redireciona para /en/ ou serve o en/index.html"],
  [
    "Página 404 em inglês",
    "status 404, corpo idêntico ao en/404.html, cabeçalhos de segurança presentes",
  ],
  ["Página de cabeçalho", "200, corpo idêntico ao arquivo, política sem conexões"],
  ["/cabecalho-de-email sem a barra", "redireciona para /cabecalho-de-email/"],
  [
    "Página 404 sob /cabecalho-de-email/",
    "status 404, corpo idêntico ao 404.html, a mesma política",
  ],
  ["Página de cabeçalho em inglês", "200, corpo idêntico ao arquivo, política sem conexões"],
  ["/en/email-header sem a barra", "redireciona para /en/email-header/"],
  [
    "Página 404 sob /en/email-header/",
    "status 404, corpo idêntico ao en/404.html, a mesma política",
  ],
  ["JavaScript e CSS", "200, corpos idênticos, cache revalida"],
  ["Fonte", "200, corpo idêntico, cache-control igual ao do _headers"],
  [
    "robots.txt, sitemap.xml e security.txt",
    "200, corpos idênticos (o bloco gerenciado da Cloudflare no robots.txt não conta)",
  ],
  ["_headers não é público", "o arquivo não é servido"],
  ["http:// não é servido", "redireciona para https://"],
];

// ---------------------------------------------------------------------------
// FUNÇÕES PURAS
// ---------------------------------------------------------------------------

describe("lerCabecalhosEsperados", () => {
  const texto = [
    "# comentário",
    "/*",
    "  X-Content-Type-Options: nosniff",
    "  Referrer-Policy: no-referrer",
    "",
    "/fonts/*",
    "  Cache-Control: public, max-age=31536000, immutable",
  ].join("\n");

  it("lê só os cabeçalhos da regra pedida, com o nome em minúsculas", () => {
    assert.deepEqual(
      [...lerCabecalhosEsperados(texto, "/*")],
      [
        ["x-content-type-options", "nosniff"],
        ["referrer-policy", "no-referrer"],
      ],
    );
    assert.deepEqual(
      [...lerCabecalhosEsperados(texto, "/fonts/*")],
      [["cache-control", "public, max-age=31536000, immutable"]],
    );
  });

  it("junta com vírgula o cabeçalho repetido na mesma regra", () => {
    const repetido = "/*\n  Vary: accept\n  vary: origin\n";
    assert.equal(lerCabecalhosEsperados(repetido, "/*").get("vary"), "accept, origin");
  });

  it("devolve vazio para uma regra que não existe e aceita o fim de linha do Windows", () => {
    assert.equal(lerCabecalhosEsperados(texto, "/nada/*").size, 0);
    assert.equal(
      lerCabecalhosEsperados("/*\r\n  Referrer-Policy: no-referrer\r\n", "/*").get(
        "referrer-policy",
      ),
      "no-referrer",
    );
  });
});

describe("resolverCabecalhos", () => {
  const texto = [
    "/*",
    "  Referrer-Policy: no-referrer",
    "  Content-Security-Policy: geral",
    "/pasta/*",
    "  ! Content-Security-Policy",
    "  Content-Security-Policy: da pasta",
    "/outra/*",
    "  Content-Security-Policy: da outra",
    "/exata",
    "  ! referrer-policy",
  ].join("\n");

  it("a regra da pasta que remove a herdada fica só com a dela, e o resto continua", () => {
    for (const caminho of ["/pasta/", "/pasta/a/b"]) {
      assert.deepEqual(
        [...resolverCabecalhos(texto, caminho)],
        [
          ["referrer-policy", "no-referrer"],
          ["content-security-policy", "da pasta"],
        ],
        caminho,
      );
    }
  });

  it("sem a remoção, as duas políticas se juntam, como na plataforma", () => {
    assert.equal(
      resolverCabecalhos(texto, "/outra/").get("content-security-policy"),
      "geral, da outra",
    );
  });

  it("um endereço fora da pasta, mesmo com o começo do nome igual, fica com a geral", () => {
    for (const caminho of ["/", "/pasta", "/pasta-nova/", "/en/pasta/"]) {
      assert.equal(
        resolverCabecalhos(texto, caminho).get("content-security-policy"),
        "geral",
        caminho,
      );
    }
  });

  it("a regra sem asterisco vale só para o endereço exato", () => {
    assert.equal(resolverCabecalhos(texto, "/exata").has("referrer-policy"), false);
    assert.equal(resolverCabecalhos(texto, "/exata/a").has("referrer-policy"), true);
  });
});

describe("compararCabecalhos", () => {
  const esperados = new Map([
    ["x-content-type-options", "nosniff"],
    ["referrer-policy", "no-referrer"],
  ]);

  it("não aponta nada quando tudo bate, mesmo com cabeçalho a mais e caixa diferente", () => {
    const recebidos = new Headers({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      Server: "cloudflare",
    });
    assert.deepEqual(compararCabecalhos(esperados, recebidos), []);
  });

  it("aponta o cabeçalho que faltou", () => {
    const problemas = compararCabecalhos(
      esperados,
      new Headers({ "referrer-policy": "no-referrer" }),
    );
    assert.deepEqual(problemas, ["falta o cabeçalho x-content-type-options"]);
  });

  it("aponta o valor diferente, com o esperado e o recebido", () => {
    const recebidos = new Headers({
      "x-content-type-options": "nosniff",
      "referrer-policy": "origin",
    });
    assert.deepEqual(compararCabecalhos(esperados, recebidos), [
      'referrer-policy: esperado "no-referrer", recebido "origin"',
    ]);
  });

  it("aponta o valor repetido pela plataforma", () => {
    const recebidos = new Headers();
    recebidos.append("x-content-type-options", "nosniff");
    recebidos.append("x-content-type-options", "nosniff");
    recebidos.append("referrer-policy", "no-referrer");
    assert.deepEqual(compararCabecalhos(esperados, recebidos), [
      'x-content-type-options: esperado "nosniff", recebido "nosniff, nosniff"',
    ]);
  });
});

describe("enderecoDaRota", () => {
  it("monta o endereço público a partir da rota do wrangler.json", async () => {
    assert.equal(await enderecoDaRota(RAIZ), ENDERECO);
  });
});

// ---------------------------------------------------------------------------
// CONFERÊNCIA DO SITE
// ---------------------------------------------------------------------------

describe("conferirHospedagem: site íntegro", () => {
  it("passa em todas as verificações", async () => {
    const resultado = await conferir();
    assert.deepEqual(falhas(resultado), []);
    assert.equal(resultado.ok, true);
    assert.equal(resultado.verificacoes.length, INTEGRO.length);
  });

  it("aceita o http:// recusado, como a conexão que não abre", async () => {
    const resultado = await conferir(async (url) =>
      url.protocol === "http:" ? new Error("ECONNREFUSED") : undefined,
    );
    assert.deepEqual(falhas(resultado), []);
  });
});

describe("conferirHospedagem: o que derruba cada verificação", () => {
  it("HTML com script injetado (RF-06)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/" && url.protocol === "https:"
        ? resposta(
            `${await arquivo("index.html")}<script src="https://beacon.exemplo/a.js"></script>`,
            200,
            { "content-type": "text/html" },
          )
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["Página inicial"]);
    assert.match(resultado.verificacoes[0]?.detalhe ?? "", /corpo difere/);
  });

  it("JavaScript reescrito pela hospedagem (RF-06)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/js/entrada-pt.js"
        ? resposta("export {};", 200, {
            "content-type": "text/javascript",
            "cache-control": REVALIDAR,
          })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["JavaScript e CSS"]);
  });

  it("404 com status 200 (RF-03)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname.startsWith("/conferencia-")
        ? resposta(await arquivo("404.html"), 200, { "content-type": "text/html" })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["Página 404"]);
    assert.match(resultado.verificacoes[1]?.detalhe ?? "", /status 200, esperado 404/);
  });

  it("cabeçalho de segurança ausente na 404 (RF-02)", async () => {
    const resultado = await conferir(async (url) => {
      if (!url.pathname.startsWith("/conferencia-")) {
        return undefined;
      }
      const sem = new Response(await arquivo("404.html"), { status: 404 });
      return sem;
    });
    assert.deepEqual(falhas(resultado), ["Página 404"]);
    assert.match(
      resultado.verificacoes[1]?.detalhe ?? "",
      /falta o cabeçalho content-security-policy/,
    );
  });

  it("http:// servido em 200 (RF-01)", async () => {
    const resultado = await conferir(async (url) =>
      url.protocol === "http:"
        ? resposta(await arquivo("index.html"), 200, { "content-type": "text/html" })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["http:// não é servido"]);
  });

  it("http:// redirecionado para outro http:// (RF-01)", async () => {
    const resultado = await conferir(async (url) =>
      url.protocol === "http:"
        ? new Response(null, { status: 301, headers: { location: "http://outro.exemplo/" } })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["http:// não é servido"]);
  });

  it("/en/ com o corpo da página em português (a rota de /en/ não chegou)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/en/"
        ? resposta(await arquivo("index.html"), 200, { "content-type": "text/html" })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["Página em inglês"]);
    assert.match(resultado.verificacoes[2]?.detalhe ?? "", /o corpo difere/);
  });

  it("/en servido em 200 com o arquivo passa, como o redirecionamento", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/en"
        ? resposta(await arquivo("en/index.html"), 200, { "content-type": "text/html" })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), []);
  });

  it("/en redirecionado para outro lugar falha", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/en"
        ? new Response(null, { status: 301, headers: { location: "/" } })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["/en sem a barra"]);
    assert.match(resultado.verificacoes[3]?.detalhe ?? "", /em vez de \/en\//);
  });

  it("404 sob /en/ com a página em português (a 404 mais próxima não é a em inglês)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname.startsWith("/en/conferencia")
        ? resposta(await arquivo("404.html"), 404, { "content-type": "text/html" })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["Página 404 em inglês"]);
  });

  it("404 sob /en/ com status 200 (RF-03)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname.startsWith("/en/conferencia")
        ? resposta(await arquivo("en/404.html"), 200, { "content-type": "text/html" })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["Página 404 em inglês"]);
    assert.match(resultado.verificacoes[4]?.detalhe ?? "", /status 200, esperado 404/);
  });

  it("/_headers público (ADR-3)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/_headers" ? resposta(TEXTO_HEADERS, 200, {}) : undefined,
    );
    assert.deepEqual(falhas(resultado), ["_headers não é público"]);
  });

  it("Cache-Control das fontes diferente do _headers (ADR-4)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname.startsWith("/fonts/")
        ? resposta(await arquivo(`fonts/${FONTE}`), 200, {
            "content-type": "font/woff2",
            "cache-control": `${REVALIDAR}, ${FONTES.get("cache-control")}`,
          })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["Fonte"]);
    assert.match(detalheDe(resultado, "Fonte") ?? "", /cache-control: esperado/);
  });

  it("código JavaScript guardado sem revalidar (ADR-4)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/js/entrada-pt.js"
        ? resposta(await arquivo("js/entrada-pt.js"), 200, {
            "content-type": "text/javascript",
            "cache-control": "public, max-age=31536000, immutable",
          })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["JavaScript e CSS"]);
    assert.match(detalheDe(resultado, "JavaScript e CSS") ?? "", /não obriga a revalidar/);
  });

  it("JavaScript com content-type de texto comum", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/js/entrada-pt.js"
        ? resposta(await arquivo("js/entrada-pt.js"), 200, {
            "content-type": "text/plain",
            "cache-control": REVALIDAR,
          })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["JavaScript e CSS"]);
  });

  it("robots.txt alterado (RF-09)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/robots.txt"
        ? resposta("User-agent: *\nDisallow: /\n", 200, { "content-type": "text/plain" })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["robots.txt, sitemap.xml e security.txt"]);
    assert.match(
      detalheDe(resultado, "robots.txt, sitemap.xml e security.txt") ?? "",
      /^robots\.txt: /,
    );
  });

  it("security.txt fora do ar (a pasta .well-known não chegou à hospedagem)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/.well-known/security.txt"
        ? resposta(await arquivo("404.html"), 404, { "content-type": "text/html" })
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["robots.txt, sitemap.xml e security.txt"]);
    assert.match(
      detalheDe(resultado, "robots.txt, sitemap.xml e security.txt") ?? "",
      /^\.well-known\/security\.txt: /,
    );
  });

  it("robots.txt com o bloco gerenciado da Cloudflare na frente passa (Bot Preference Sync)", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/robots.txt"
        ? resposta(
            `${BLOCO_GERENCIADO}
${await arquivo("robots.txt").then((b) => new TextDecoder().decode(b))}`,
            200,
            {
              "content-type": "text/plain",
            },
          )
        : undefined,
    );
    assert.deepEqual(falhas(resultado), []);
  });

  it("robots.txt com o bloco gerenciado, mas com o resto alterado, falha", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/robots.txt"
        ? resposta(
            `${BLOCO_GERENCIADO}
User-agent: *
Disallow: /
`,
            200,
            {
              "content-type": "text/plain",
            },
          )
        : undefined,
    );
    assert.deepEqual(falhas(resultado), ["robots.txt, sitemap.xml e security.txt"]);
  });

  it("nenhuma conexão abre: o http:// também falha, porque a recusa não prova nada", async () => {
    const resultado = await conferir(async () => new Error("getaddrinfo ENOTFOUND"));
    assert.deepEqual(falhas(resultado), [
      "Página inicial",
      "Página 404",
      "Página em inglês",
      "/en sem a barra",
      "Página 404 em inglês",
      "Página de cabeçalho",
      "/cabecalho-de-email sem a barra",
      "Página 404 sob /cabecalho-de-email/",
      "Página de cabeçalho em inglês",
      "/en/email-header sem a barra",
      "Página 404 sob /en/email-header/",
      "JavaScript e CSS",
      "Fonte",
      "robots.txt, sitemap.xml e security.txt",
      "_headers não é público",
      "http:// não é servido",
    ]);
  });

  it("endereço que não abre falha em vez de passar (conexão, certificado, tempo)", async () => {
    const resultado = await conferir(async (url) =>
      url.protocol === "https:" ? new Error("certificado inválido") : undefined,
    );
    assert.equal(resultado.ok, false);
    assert.deepEqual(falhas(resultado), [
      "Página inicial",
      "Página 404",
      "Página em inglês",
      "/en sem a barra",
      "Página 404 em inglês",
      "Página de cabeçalho",
      "/cabecalho-de-email sem a barra",
      "Página 404 sob /cabecalho-de-email/",
      "Página de cabeçalho em inglês",
      "/en/email-header sem a barra",
      "Página 404 sob /en/email-header/",
      "JavaScript e CSS",
      "Fonte",
      "robots.txt, sitemap.xml e security.txt",
      "_headers não é público",
    ]);
  });
});

describe("lerCabecalhosEsperados: o que não fecha nem abre uma regra", () => {
  it("linha em branco e comentário no meio da regra não a fecham", () => {
    const texto = [
      "/*",
      "  X-Content-Type-Options: nosniff",
      "",
      "# a política de referência",
      "  # nota: isto é comentário, não cabeçalho",
      "  Referrer-Policy: no-referrer",
    ].join("\n");

    assert.deepEqual(
      [...lerCabecalhosEsperados(texto, "/*")],
      [
        ["x-content-type-options", "nosniff"],
        ["referrer-policy", "no-referrer"],
      ],
    );
  });

  it("aceita o recuo por tabulação e a regra com espaço no fim, e ignora linha sem dois-pontos", () => {
    const texto = "/fonts/*  \n\tCache-Control: immutable\n  linha-sem-separador\n";

    assert.deepEqual(
      [...lerCabecalhosEsperados(texto, "/fonts/*")],
      [["cache-control", "immutable"]],
    );
  });
});

describe("conferirHospedagem: o que pede e como", () => {
  it("dá o detalhe de cada verificação que passa", async () => {
    const resultado = await conferir();

    assert.deepEqual(
      resultado.verificacoes.map((v) => [v.nome, v.ok, v.detalhe]),
      INTEGRO.map(([nome, detalhe]) => [nome, true, detalhe]),
    );
  });

  it("pede exatamente estes endereços, sem seguir redirecionamento, com o agente e sem cache", async (t) => {
    const prazos = t.mock.method(AbortSignal, "timeout");
    /** @type {import("./ajudas/site-falso.js").Pedido[]} */
    const pedidos = [];
    await conferirHospedagem({
      endereco: ENDERECO,
      pasta: PASTA,
      buscar: criarBuscar(undefined, pedidos),
    });

    assert.deepEqual(
      pedidos.map((p) => p.url),
      [
        ENDERECO,
        `${ENDERECO}conferencia-caminho-inexistente/a/b`,
        `${ENDERECO}en/`,
        `${ENDERECO}en`,
        `${ENDERECO}en/conferencia-caminho-inexistente/a/b`,
        `${ENDERECO}cabecalho-de-email/`,
        `${ENDERECO}cabecalho-de-email`,
        `${ENDERECO}cabecalho-de-email/conferencia-caminho-inexistente`,
        `${ENDERECO}en/email-header/`,
        `${ENDERECO}en/email-header`,
        `${ENDERECO}en/email-header/conferencia-caminho-inexistente`,
        `${ENDERECO}js/entrada-pt.js`,
        `${ENDERECO}js/entrada-en.js`,
        `${ENDERECO}js/cabecalho/entrada-pt.js`,
        `${ENDERECO}js/cabecalho/entrada-en.js`,
        `${ENDERECO}css/pagina.css`,
        `${ENDERECO}css/verificacao.css`,
        `${ENDERECO}css/cabecalho.css`,
        `${ENDERECO}fonts/${FONTE}`,
        `${ENDERECO}robots.txt`,
        `${ENDERECO}sitemap.xml`,
        `${ENDERECO}.well-known/security.txt`,
        `${ENDERECO}_headers`,
        "http://dmarc-facil.ryanmorais.com.br/",
      ],
    );
    for (const { url, opcoes } of pedidos) {
      const { signal, ...resto } = opcoes ?? {};
      assert.ok(signal instanceof AbortSignal, url);
      assert.deepEqual(
        resto,
        {
          redirect: "manual",
          headers: {
            "user-agent":
              "dmarc-facil-conferir-hospedagem (+https://github.com/ryanvmorais/dmarc-facil)",
            "cache-control": "no-cache",
          },
        },
        url,
      );
    }
    // Um prazo de 20 s por pedido, e o sinal de cada pedido é o do prazo.
    assert.deepEqual(
      prazos.mock.calls.map((c) => c.arguments),
      pedidos.map(() => [20_000]),
    );
    assert.deepEqual(
      pedidos.map((p) => p.opcoes?.signal),
      prazos.mock.calls.map((c) => c.result),
    );
  });

  it("sem fonte em public/fonts/, a verificação da fonte falha sem pedir nada", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "conferir-hospedagem-"));
    try {
      await cp(PASTA, pasta, { recursive: true, filter: (origem) => !origem.endsWith(".woff2") });
      /** @type {import("./ajudas/site-falso.js").Pedido[]} */
      const pedidos = [];
      const resultado = await conferirHospedagem({
        endereco: ENDERECO,
        pasta,
        buscar: criarBuscar(undefined, pedidos),
      });

      assert.deepEqual(falhas(resultado), ["Fonte"]);
      assert.equal(
        detalheDe(resultado, "Fonte"),
        "public/fonts/ não tem nenhuma fonte .woff2 para conferir",
      );
      assert.equal(pedidos.filter((p) => p.url.includes("/fonts/")).length, 0);
      assert.equal(pedidos.length, 23);
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });
});

describe("conferirHospedagem: cada página e cada arquivo", () => {
  // Cada página com cabeçalhos é conferida por conta própria: tirar os cabeçalhos de uma só
  // derruba só a dela.
  for (const [nome, pagina, caminho] of /** @type {const} */ ([
    [
      "Página inicial",
      "index.html",
      (/** @type {URL} */ u) => u.pathname === "/" && u.protocol === "https:",
    ],
    ["Página 404", "404.html", (/** @type {URL} */ u) => u.pathname.startsWith("/conferencia-")],
    ["Página em inglês", "en/index.html", (/** @type {URL} */ u) => u.pathname === "/en/"],
    [
      "Página 404 em inglês",
      "en/404.html",
      (/** @type {URL} */ u) => u.pathname.startsWith("/en/conferencia-"),
    ],
  ])) {
    it(`${nome} sem o Content-Security-Policy`, async () => {
      const status = pagina.includes("404") ? 404 : 200;
      const resultado = await conferir(async (url) =>
        caminho(url)
          ? new Response(await arquivo(pagina), {
              status,
              headers: { ...Object.fromEntries(GERAIS), "content-security-policy": "" },
            })
          : undefined,
      );

      assert.deepEqual(falhas(resultado), [nome]);
      assert.match(detalheDe(resultado, nome) ?? "", /^content-security-policy: esperado "/);
    });
  }

  for (const folha of ["css/pagina.css", "css/verificacao.css", "css/cabecalho.css"]) {
    it(`${folha} reescrita pela hospedagem`, async () => {
      const resultado = await conferir(async (url) =>
        url.pathname === `/${folha}`
          ? resposta("body{}", 200, { "content-type": "text/css", "cache-control": REVALIDAR })
          : undefined,
      );

      assert.deepEqual(falhas(resultado), ["JavaScript e CSS"]);
      const detalhe = detalheDe(resultado, "JavaScript e CSS") ?? "";
      assert.ok(detalhe.startsWith(`${folha}: o corpo difere`), detalhe);
    });

    it(`${folha} que não abre`, async () => {
      const resultado = await conferir(async (url) =>
        url.pathname === `/${folha}` ? new Error("ECONNRESET") : undefined,
      );

      assert.equal(
        detalheDe(resultado, "JavaScript e CSS"),
        `${folha}: não foi possível abrir o endereço`,
      );
    });
  }

  it("a entrada em inglês reescrita, e a em português que não abre", async () => {
    const resultado = await conferir(async (url) => {
      if (url.pathname === "/js/entrada-pt.js") {
        return new Error("ECONNRESET");
      }
      return url.pathname === "/js/entrada-en.js"
        ? resposta("export {};", 200, {
            "content-type": "text/javascript",
            "cache-control": REVALIDAR,
          })
        : undefined;
    });

    const detalhe = detalheDe(resultado, "JavaScript e CSS") ?? "";
    assert.deepEqual(falhas(resultado), ["JavaScript e CSS"]);
    assert.match(
      detalhe,
      /^js\/entrada-pt\.js: não foi possível abrir o endereço; js\/entrada-en\.js: o corpo difere/,
    );
  });

  it("o JavaScript com content-type de texto comum, com o tipo no detalhe", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/js/entrada-pt.js"
        ? resposta(await arquivo("js/entrada-pt.js"), 200, {
            "content-type": "text/plain",
            "cache-control": REVALIDAR,
          })
        : undefined,
    );

    assert.equal(
      detalheDe(resultado, "JavaScript e CSS"),
      'js/entrada-pt.js: content-type "text/plain" não é JavaScript',
    );
  });

  // Cada forma de obrigar a revalidar basta sozinha; `immutable` derruba qualquer uma delas.
  for (const [cache, passa] of /** @type {const} */ ([
    ["no-cache", true],
    ["public, must-revalidate", true],
    ["max-age=0", true],
    ["public, max-age=0, must-revalidate, immutable", false],
    ["no-cache, immutable", false],
    ["public, max-age=3600", false],
    ["", false],
  ])) {
    it(`o código com cache-control "${cache}" ${passa ? "passa" : "falha"}`, async () => {
      const resultado = await conferir(async (url) =>
        url.pathname === "/js/entrada-pt.js"
          ? new Response(await arquivo("js/entrada-pt.js"), {
              status: 200,
              headers: {
                ...Object.fromEntries(GERAIS),
                "content-type": "text/javascript",
                ...(cache === "" ? {} : { "cache-control": cache }),
              },
            })
          : undefined,
      );

      assert.deepEqual(falhas(resultado), passa ? [] : ["JavaScript e CSS"]);
      if (!passa) {
        assert.equal(
          detalheDe(resultado, "JavaScript e CSS"),
          `js/entrada-pt.js: cache-control "${cache}" não obriga a revalidar`,
        );
      }
    });
  }

  it("o sitemap.xml alterado", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/sitemap.xml"
        ? resposta("<urlset/>", 200, { "content-type": "application/xml" })
        : undefined,
    );

    assert.deepEqual(falhas(resultado), ["robots.txt, sitemap.xml e security.txt"]);
    assert.match(
      detalheDe(resultado, "robots.txt, sitemap.xml e security.txt") ?? "",
      /^sitemap\.xml: o corpo difere/,
    );
  });

  it("/_headers respondendo 200 com outro corpo não conta como publicado", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/_headers" ? resposta(await arquivo("index.html"), 200, {}) : undefined,
    );

    assert.deepEqual(falhas(resultado), []);
  });
});

describe("conferirHospedagem: as páginas de cabeçalho", () => {
  for (const { nome, caminho, arquivoDaPagina, arquivo404 } of [
    {
      nome: "Página de cabeçalho",
      caminho: "/cabecalho-de-email/",
      arquivoDaPagina: "cabecalho-de-email/index.html",
      arquivo404: "404.html",
    },
    {
      nome: "Página de cabeçalho em inglês",
      caminho: "/en/email-header/",
      arquivoDaPagina: "en/email-header/index.html",
      arquivo404: "en/404.html",
    },
  ]) {
    const semBarra = caminho.slice(0, -1);

    it(`${caminho} com a política geral, que permite conexões, falha (ADR-4)`, async () => {
      const resultado = await conferir(async (url) =>
        url.pathname === caminho ? resposta(await arquivo(arquivoDaPagina), 200, {}) : undefined,
      );

      assert.deepEqual(falhas(resultado), [nome]);
      assert.match(
        detalheDe(resultado, nome) ?? "",
        /^content-security-policy: esperado ".*connect-src 'none'/,
      );
    });

    it(`${caminho} com as duas políticas juntas, porque a herdada não saiu, falha`, async () => {
      const certa = resolverCabecalhos(TEXTO_HEADERS, caminho).get("content-security-policy");
      const resultado = await conferir(async (url) =>
        url.pathname === caminho
          ? resposta(await arquivo(arquivoDaPagina), 200, {
              "content-security-policy": `${GERAIS.get("content-security-policy")}, ${certa}`,
            })
          : undefined,
      );

      assert.deepEqual(falhas(resultado), [nome]);
    });

    it(`${caminho} com o corpo da página inicial falha`, async () => {
      const politica = resolverCabecalhos(TEXTO_HEADERS, caminho).get("content-security-policy");
      const resultado = await conferir(async (url) =>
        url.pathname === caminho
          ? resposta(await arquivo("index.html"), 200, {
              "content-security-policy": politica ?? "",
            })
          : undefined,
      );

      assert.deepEqual(falhas(resultado), [nome]);
      assert.match(detalheDe(resultado, nome) ?? "", /^o corpo difere/);
    });

    it(`${semBarra} servido em 200, ou redirecionado para outro lugar, falha`, async () => {
      for (const trocada of [
        async () => resposta(await arquivo(arquivoDaPagina), 200, {}),
        async () => new Response(null, { status: 308, headers: { location: "/" } }),
        async () => new Response(null, { status: 303, headers: { location: caminho } }),
      ]) {
        const resultado = await conferir(async (url) =>
          url.pathname === semBarra ? trocada() : undefined,
        );

        assert.deepEqual(falhas(resultado), [`${semBarra} sem a barra`]);
      }
    });

    it(`a 404 sob ${caminho} com a política geral, ou com status 200, falha`, async () => {
      const politica = resolverCabecalhos(TEXTO_HEADERS, caminho).get("content-security-policy");
      for (const trocada of [
        async () => resposta(await arquivo(arquivo404), 404, {}),
        async () =>
          resposta(await arquivo(arquivo404), 200, { "content-security-policy": politica ?? "" }),
      ]) {
        const resultado = await conferir(async (url) =>
          url.pathname.startsWith(`${caminho}conferencia-`) ? trocada() : undefined,
        );

        assert.deepEqual(falhas(resultado), [`Página 404 sob ${caminho}`]);
      }
    });
  }
});

describe("conferirHospedagem: redirecionamentos", () => {
  for (const status of [301, 302, 307, 308]) {
    it(`aceita o http:// e o /en redirecionados com ${status}`, async () => {
      const resultado = await conferir(async (url) => {
        if (url.protocol === "http:") {
          return new Response(null, { status, headers: { location: ENDERECO } });
        }
        return url.pathname === "/en"
          ? new Response(null, { status, headers: { location: "/en/" } })
          : undefined;
      });

      assert.deepEqual(falhas(resultado), []);
    });
  }

  it("recusa o http:// e o /en com 303, que não é redirecionamento permanente nem temporário", async () => {
    const resultado = await conferir(async (url) => {
      if (url.protocol === "http:") {
        return new Response(null, { status: 303, headers: { location: ENDERECO } });
      }
      return url.pathname === "/en"
        ? new Response(null, { status: 303, headers: { location: "/en/" } })
        : undefined;
    });

    assert.deepEqual(falhas(resultado), ["/en sem a barra", "http:// não é servido"]);
    assert.equal(
      detalheDe(resultado, "http:// não é servido"),
      "http:// respondeu 303 sem redirecionar para https://",
    );
  });

  it("o http:// servido em 200 falha mesmo com um Location para https://", async () => {
    const resultado = await conferir(async (url) =>
      url.protocol === "http:"
        ? resposta(await arquivo("index.html"), 200, { location: ENDERECO })
        : undefined,
    );

    assert.deepEqual(falhas(resultado), ["http:// não é servido"]);
  });

  it("o http:// redirecionado sem Location falha em vez de quebrar", async () => {
    const resultado = await conferir(async (url) =>
      url.protocol === "http:" ? new Response(null, { status: 301 }) : undefined,
    );

    assert.equal(
      detalheDe(resultado, "http:// não é servido"),
      "http:// respondeu 301 sem redirecionar para https://",
    );
  });

  it("o http:// recusado passa com o detalhe de conexão recusada", async () => {
    const resultado = await conferir(async (url) =>
      url.protocol === "http:" ? new Error("ECONNREFUSED") : undefined,
    );

    assert.equal(detalheDe(resultado, "http:// não é servido"), "conexão recusada");
  });

  it("o /en redirecionado sem Location falha, com o destino vazio no detalhe", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/en" ? new Response(null, { status: 301 }) : undefined,
    );

    assert.equal(
      detalheDe(resultado, "/en sem a barra"),
      '/en redirecionou para "" em vez de /en/',
    );
  });

  it("o /en servido em 200 com a página em português falha", async () => {
    const resultado = await conferir(async (url) =>
      url.pathname === "/en"
        ? resposta(await arquivo("index.html"), 200, { "content-type": "text/html" })
        : undefined,
    );

    assert.deepEqual(falhas(resultado), ["/en sem a barra"]);
    assert.match(detalheDe(resultado, "/en sem a barra") ?? "", /^o corpo difere/);
  });
});

// ---------------------------------------------------------------------------
// ESPERA DA PUBLICAÇÃO
// ---------------------------------------------------------------------------

/**
 * Roda `repetirAtePassar` com um relógio falso, que só anda com as pausas e com as conferências.
 *
 * @param {number} passaNa - A conferência que passa, a partir de 1.
 * @param {number} [duracaoMs] - Quanto cada conferência leva.
 * @returns {Promise<{ ok: boolean, vez: string | undefined, conferencias: number,
 *   pausas: number[], avisos: string[] }>} O resultado e o que aconteceu até ele.
 */
const repetir = async (passaNa, duracaoMs = 0) => {
  let relogio = 1_000_000;
  let conferencias = 0;
  /** @type {number[]} */
  const pausas = [];
  /** @type {string[]} */
  const avisos = [];
  const { ok, verificacoes } = await repetirAtePassar(
    async () => {
      conferencias += 1;
      relogio += duracaoMs;
      const passou = conferencias >= passaNa;
      return {
        ok: passou,
        verificacoes: [
          { nome: `vez ${conferencias}`, ok: passou, detalhe: "" },
          { nome: "sempre certa", ok: true, detalhe: "" },
        ],
      };
    },
    {
      esperar: async (ms) => {
        pausas.push(ms);
        relogio += ms;
      },
      agora: () => relogio,
      avisar: (lista) => avisos.push(lista.map((v) => v.nome).join(", ")),
    },
  );
  return { ok, vez: verificacoes[0]?.nome, conferencias, pausas, avisos };
};

describe("repetirAtePassar: a versão anterior ainda no ar depois do deploy", () => {
  it("passou de primeira: uma conferência, sem pausa nem aviso", async () => {
    assert.deepEqual(await repetir(1), {
      ok: true,
      vez: "vez 1",
      conferencias: 1,
      pausas: [],
      avisos: [],
    });
  });

  it("passou na terceira: para ali, e avisa só o que falhou antes", async () => {
    assert.deepEqual(await repetir(3), {
      ok: true,
      vez: "vez 3",
      conferencias: 3,
      pausas: [5000, 5000],
      avisos: ["vez 1", "vez 2"],
    });
  });

  it("nunca passa: desiste em um minuto, com a última conferência reprovada", async () => {
    const r = await repetir(Infinity);

    assert.equal(r.ok, false);
    assert.equal(r.vez, "vez 13");
    assert.equal(
      r.pausas.reduce((soma, ms) => soma + ms, 0),
      60_000,
    );
  });

  it("conferência demorada conta no prazo: o site fora do ar não prende o deploy", async () => {
    assert.equal((await repetir(Infinity, 40_000)).conferencias, 2);
    assert.equal((await repetir(Infinity, 90_000)).conferencias, 1);
  });
});

// ---------------------------------------------------------------------------
// LINHA DE COMANDO
// ---------------------------------------------------------------------------

const SCRIPT = join(RAIZ, "scripts", "conferir-hospedagem.mjs");
const FETCH_FALSO = pathToFileURL(join(RAIZ, "test", "ajudas", "fetch-falso.js")).href;

/**
 * Roda o script num processo filho, com o `fetch` do site falso.
 *
 * @param {string} modo - O `FETCH_FALSO` (ver `ajudas/fetch-falso.js`).
 * @param {string} [resumo] - O `GITHUB_STEP_SUMMARY`; sem ele, a variável não existe.
 * @param {string[]} [argumentos] - Os argumentos da linha de comando.
 * @returns {import("node:child_process").SpawnSyncReturns<string>} O resultado.
 */
const executar = (modo, resumo, argumentos = []) => {
  // O resumo do run de quem roda os testes (no CI, o do próprio job) nunca chega ao filho.
  const ambiente = { ...process.env };
  delete ambiente["GITHUB_STEP_SUMMARY"];
  return spawnSync(process.execPath, ["--import", FETCH_FALSO, SCRIPT, ...argumentos], {
    cwd: RAIZ,
    encoding: "utf8",
    env: {
      ...ambiente,
      FETCH_FALSO: modo,
      ...(resumo === undefined ? {} : { GITHUB_STEP_SUMMARY: resumo }),
    },
  });
};

// O detalhe da página inicial com o Referrer-Policy trocado (modo `hospedagem-quebrada`).
const QUEBRADO = `referrer-policy: esperado "${GERAIS.get("referrer-policy")}", recebido "origin|strict-origin|unsafe-url"`;

describe("conferir-hospedagem.mjs na linha de comando", () => {
  it("site íntegro: sai com 0, imprime cada verificação e escreve o resumo", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "conferir-hospedagem-"));
    try {
      const resumo = join(pasta, "resumo.md");
      await writeFile(resumo, "antes\n");
      const r = executar("hospedagem-integra", resumo);

      assert.equal(r.stderr, "");
      assert.equal(r.status, 0);
      assert.equal(
        r.stdout,
        [
          `Conferindo ${ENDERECO}`,
          ...INTEGRO.map(([nome, detalhe]) => `✔ ${nome}: ${detalhe}`),
          "",
        ].join("\n"),
      );
      assert.equal(
        await readFile(resumo, "utf8"),
        [
          "antes",
          `### Conferência de ${ENDERECO}`,
          "",
          "| | Verificação | Resultado |",
          "| --- | --- | --- |",
          ...INTEGRO.map(([nome, detalhe]) => `| ✔ | ${nome} | ${detalhe} |`),
          "",
        ].join("\n"),
      );
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });

  it("uma verificação falha: sai com 1, anota o erro e escapa a barra vertical no resumo", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "conferir-hospedagem-"));
    try {
      const resumo = join(pasta, "resumo.md");
      const r = executar("hospedagem-quebrada", resumo);
      const [, ...resto] = INTEGRO;

      assert.equal(r.status, 1);
      assert.equal(
        r.stdout,
        [
          `Conferindo ${ENDERECO}`,
          `✖ Página inicial: ${QUEBRADO}`,
          `::error title=Hospedagem::Página inicial: ${QUEBRADO}`,
          ...resto.map(([nome, detalhe]) => `✔ ${nome}: ${detalhe}`),
          "",
        ].join("\n"),
      );
      const linhas = (await readFile(resumo, "utf8")).split("\n");
      // Escrita à mão: as duas barras do valor escapadas, não só a primeira.
      assert.equal(
        linhas[4],
        '| ✖ | Página inicial | referrer-policy: esperado "no-referrer", recebido "origin\\|strict-origin\\|unsafe-url" |',
      );
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });

  it("com --aguardar, a versão anterior nas primeiras vezes não reprova nem vira erro", () => {
    const r = executar("hospedagem-atrasada", undefined, ["--aguardar"]);

    assert.equal(r.stderr, "");
    assert.equal(r.status, 0);
    assert.equal(
      r.stdout,
      [
        `Conferindo ${ENDERECO}`,
        "Ainda não passou, nova tentativa: Página inicial",
        "Ainda não passou, nova tentativa: Página inicial",
        ...INTEGRO.map(([nome, detalhe]) => `✔ ${nome}: ${detalhe}`),
        "",
      ].join("\n"),
    );
    // Sem a opção, que é a conferência à mão, a primeira resposta vale.
    assert.equal(executar("hospedagem-atrasada").status, 1);
  });

  it("com --aguardar, o defeito que continua reprova, com uma anotação só", () => {
    const r = executar("hospedagem-quebrada", undefined, ["--aguardar"]);

    assert.equal(r.status, 1);
    assert.equal(r.stdout.match(/Ainda não passou/g)?.length, 12);
    assert.equal(r.stdout.match(/^::error /gm)?.length, 1);
  });

  it("sem GITHUB_STEP_SUMMARY, ou com ele vazio, não escreve resumo e não quebra", () => {
    for (const resumo of [undefined, ""]) {
      const r = executar("hospedagem-integra", resumo);

      assert.equal(r.stderr, "", String(resumo));
      assert.equal(r.status, 0, String(resumo));
    }
  });

  it("importado por outro módulo, não roda a conferência", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "conferir-hospedagem-"));
    try {
      const importador = join(pasta, "importador.mjs");
      await writeFile(importador, `import ${JSON.stringify(pathToFileURL(SCRIPT).href)};\n`);
      for (const argumentos of [
        [importador],
        ["--input-type=module", "-e", `import ${JSON.stringify(pathToFileURL(SCRIPT).href)};`],
      ]) {
        const r = spawnSync(process.execPath, ["--import", FETCH_FALSO, ...argumentos], {
          cwd: RAIZ,
          encoding: "utf8",
          env: { ...process.env, FETCH_FALSO: "proibido" },
        });

        assert.equal(r.stderr, "", argumentos.join(" "));
        assert.equal(r.stdout, "", argumentos.join(" "));
        assert.equal(r.status, 0, argumentos.join(" "));
      }
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });
});
