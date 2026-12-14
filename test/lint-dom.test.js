/**
 * @file Testes da regra de lint que proíbe transformar texto em HTML ou em código em `public/`.
 *
 * Conteúdo de registro TXT é dado de terceiros (um registro pode conter `<script>`), então a
 * primeira camada de defesa é o lint recusar as formas de inserir HTML. O teste usa a API do
 * ESLint com a configuração real do repositório, sobre trechos que fingem ser um arquivo de
 * `public/js/`: se alguém afrouxar a regra, o portão deixa de pegar a forma proibida e este
 * teste falha. A segunda camada (atributo e URL) é do `criar` e fica em `dom.test.js`.
 *
 * Os módulos que a página de cabeçalho carrega têm mais proibições: o texto colado não sai do
 * navegador (ADR-5 da spec 009). Uma configuração mais específica substitui a geral, em vez de
 * somar, então neles as proibições de todos são conferidas de novo.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { ESLint } from "eslint";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

// Raiz do repositório, para o ESLint achar o `eslint.config.mjs` de verdade.
const RAIZ = fileURLToPath(new URL("../", import.meta.url));

const eslint = new ESLint({ cwd: RAIZ });

/**
 * @param {string} codigo - Trecho a analisar.
 * @param {string} [arquivo="public/js/x.js"] - Caminho que o trecho finge ter.
 * @returns {Promise<string[]>} As regras que acusaram erro.
 */
const regrasQueFalham = async (codigo, arquivo = "public/js/x.js") => {
  const [resultado] = await eslint.lintText(codigo, { filePath: arquivo });
  return (resultado?.messages ?? [])
    .filter((mensagem) => mensagem.severity === 2)
    .map((mensagem) => mensagem.ruleId ?? "erro-de-sintaxe");
};

// ---------------------------------------------------------------------------
// O QUE É PROIBIDO
// Cada caso: rótulo, trecho e a regra que tem de acusar.
// ---------------------------------------------------------------------------

/** @type {Array<[string, string, string]>} */
const INSERCAO = [
  ["innerHTML", "const f = (el, t) => { el.innerHTML = t; };", "no-restricted-properties"],
  ["outerHTML", "const f = (el, t) => { el.outerHTML = t; };", "no-restricted-properties"],
  [
    "insertAdjacentHTML",
    'const f = (el, t) => { el.insertAdjacentHTML("beforeend", t); };',
    "no-restricted-properties",
  ],
  ["document.write", "const f = (t) => { document.write(t); };", "no-restricted-properties"],
  ["document.writeln", "const f = (t) => { document.writeln(t); };", "no-restricted-properties"],
  ["eval", "const f = (t) => eval(t);", "no-eval"],
  ["new Function", "const f = (t) => new Function(t);", "no-new-func"],
  ["setTimeout com texto", 'setTimeout("alert(1)", 10);', "no-implied-eval"],
];

/** @type {Array<[string, string, string]>} */
const IDIOMA_E_ARMAZENAMENTO = [
  ["navigator.language", "export const f = () => navigator.language;", "no-restricted-properties"],
  [
    "navigator.languages",
    "export const f = () => navigator.languages;",
    "no-restricted-properties",
  ],
  [
    "localStorage",
    'export const f = () => localStorage.setItem("a", "b");',
    "no-restricted-globals",
  ],
  [
    "sessionStorage",
    'export const f = () => sessionStorage.getItem("a");',
    "no-restricted-globals",
  ],
  ["indexedDB", 'export const f = () => indexedDB.open("a");', "no-restricted-globals"],
  [
    "window.localStorage",
    "export const f = () => window.localStorage;",
    "no-restricted-properties",
  ],
  [
    "window.sessionStorage",
    "export const f = () => window.sessionStorage;",
    "no-restricted-properties",
  ],
  ["window.indexedDB", "export const f = () => window.indexedDB;", "no-restricted-properties"],
  [
    "document.cookie",
    'export const f = () => { document.cookie = "a=b"; };',
    "no-restricted-properties",
  ],
];

// Os jeitos de o texto colado sair da página, por qualquer caminho que o navegador ofereça.
const GLOBAIS_DE_SAIDA = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "WebTransport",
  "EventSource",
  "RTCPeerConnection",
  "Worker",
  "SharedWorker",
  "Image",
  "location",
  "history",
  "open",
];
/** @type {Array<[string, string, string]>} */
const SAIDA = [
  ...GLOBAIS_DE_SAIDA.flatMap(
    (nome) =>
      /** @type {Array<[string, string, string]>} */ ([
        [nome, `export const f = () => ${nome};`, "no-restricted-globals"],
        [`window.${nome}`, `export const f = () => window.${nome};`, "no-restricted-properties"],
      ]),
  ),
  [
    "navigator.sendBeacon",
    'export const f = () => navigator.sendBeacon("/", "a");',
    "no-restricted-properties",
  ],
  ["document.location", "export const f = () => document.location;", "no-restricted-properties"],
  ["globalThis.open", 'export const f = () => globalThis.open("/");', "no-restricted-properties"],
  ["self.open", 'export const f = () => self.open("/");', "no-restricted-properties"],
  ["import()", 'export const f = () => import("./x.js");', "no-restricted-syntax"],
];

// ---------------------------------------------------------------------------
// FORMAS PROIBIDAS
// ---------------------------------------------------------------------------

describe("lint de public/: formas de inserir HTML ou código", () => {
  const casos = INSERCAO;

  for (const [rotulo, trecho, regra] of casos) {
    it(`recusa ${rotulo}`, async () => {
      assert.ok((await regrasQueFalham(trecho)).includes(regra));
    });
  }

  it("a recusa vale também em módulo de public/ fora de js/", async () => {
    const regras = await regrasQueFalham(
      "const f = (el) => { el.innerHTML = ''; };",
      "public/x.js",
    );

    assert.ok(regras.includes("no-restricted-properties"));
  });
});

// ---------------------------------------------------------------------------
// IDIOMA E ARMAZENAMENTO
// ---------------------------------------------------------------------------

describe("lint de public/: idioma e armazenamento (ADR-10 da spec 008)", () => {
  const casos = IDIOMA_E_ARMAZENAMENTO;

  for (const [rotulo, trecho, regra] of casos) {
    it(`recusa ${rotulo}`, async () => {
      assert.ok((await regrasQueFalham(trecho)).includes(regra));
    });
  }

  it("não cobra a regra dos testes", async () => {
    const regras = await regrasQueFalham("export const f = () => localStorage;", "test/x.js");

    assert.ok(!regras.includes("no-restricted-globals"));
  });
});

// ---------------------------------------------------------------------------
// A PÁGINA DE CABEÇALHO
// ---------------------------------------------------------------------------

describe("lint da página de cabeçalho: nada sai do navegador (ADR-5 da spec 009)", () => {
  const DA_PAGINA = [
    "public/js/cabecalho/x.js",
    "public/js/cabecalho/textos/x.js",
    "public/js/desenho.js",
    "public/js/dom.js",
    "public/js/dominio.js",
    "public/js/preencher.js",
  ];

  for (const arquivo of DA_PAGINA) {
    it(`${arquivo}: recusa cada saída, e também o que é proibido em todo public/`, async () => {
      for (const [rotulo, trecho, regra] of [...SAIDA, ...INSERCAO, ...IDIOMA_E_ARMAZENAMENTO]) {
        assert.ok((await regrasQueFalham(trecho, arquivo)).includes(regra), rotulo);
      }
    });
  }

  it("os módulos da verificação de domínio continuam podendo consultar e mudar o endereço", async () => {
    for (const [rotulo, trecho] of SAIDA) {
      assert.deepEqual(await regrasQueFalham(trecho, "public/js/doh.js"), [], rotulo);
    }
  });

  it("aceita o atributo `open` de um elemento", async () => {
    const trecho = "export const f = (detalhes) => { detalhes.open = true; };";

    assert.deepEqual(await regrasQueFalham(trecho, "public/js/cabecalho/x.js"), []);
  });
});

// ---------------------------------------------------------------------------
// FORMAS PERMITIDAS
// ---------------------------------------------------------------------------

describe("lint de public/: o que é permitido", () => {
  it("aceita textContent e createElement", async () => {
    const trecho = `
      export const montar = (documento, texto) => {
        const p = documento.createElement("p");
        p.textContent = texto;
        return p;
      };
    `;

    assert.deepEqual(await regrasQueFalham(trecho), []);
  });

  it("não cobra a regra dos testes, que citam innerHTML em documentos falsos", async () => {
    const regras = await regrasQueFalham("const f = (el) => { el.innerHTML = ''; };", "test/x.js");

    assert.ok(!regras.includes("no-restricted-properties"));
  });
});
