/**
 * @file Teste da regra "módulo puro não carrega frase" (RF-03 e ADR-3 da spec 008).
 *
 * Os módulos de `public/js/` não importam o catálogo de nenhum idioma: quem escolhe o idioma é a
 * entrada de cada idioma (`entrada-<idioma>.js`), que passa o catálogo adiante como parâmetro. Se
 * um módulo importasse `textos/pt/...`, a página em inglês mostraria português sem que nenhum
 * teste de tipo ou de paridade percebesse.
 *
 * Um teste que espera "nenhum culpado" passa também com um detector que nunca acusa nada; por isso
 * o detector tem o seu próprio teste, com cada forma de import que ele precisa ver e os
 * quase-acertos que ele precisa deixar passar.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, it } from "node:test";

import { importsDe } from "./ajudas/imports.js";
import { FERRAMENTAS } from "./ajudas/textos.js";

const PASTA = new URL("../public/js/", import.meta.url);

// ---------------------------------------------------------------------------
// DETECTOR DE IMPORT
// ---------------------------------------------------------------------------

// Onde mora o catálogo de cada ferramenta: um arquivo por idioma, ou uma pasta, e aí vale tudo o
// que há nela.
const DOS_CATALOGOS = FERRAMENTAS.flatMap(({ arquivo }) =>
  ["pt", "en"].map((idioma) => arquivo.replaceAll("*", idioma).replace(/index\.js$/, "")),
);

/**
 * @param {string} nome - Caminho relativo a `public/js/`.
 * @returns {boolean} Se é um catálogo, ou parte de um.
 */
const ehCatalogo = (nome) =>
  DOS_CATALOGOS.some((lugar) => (lugar.endsWith("/") ? nome.startsWith(lugar) : nome === lugar));

/**
 * @param {string} fonte - Código de um módulo.
 * @param {string} arquivo - Caminho relativo a `public/js/`, ex.: ``"textos/resolver.js"``.
 * @returns {boolean} Se algum import, resolvido a partir do módulo, cai num catálogo.
 */
const importaCatalogo = (fonte, arquivo) =>
  importsDe(fonte).some((origem) =>
    ehCatalogo(new URL(origem, new URL(arquivo, PASTA)).href.replace(PASTA.href, "")),
  );

/** @returns {Promise<string[]>} Todo `.js` de `public/js/`, em qualquer nível, com `/`. */
const todosOsArquivos = async () =>
  (await readdir(PASTA, { recursive: true }))
    .map((nome) => nome.replaceAll("\\", "/"))
    .filter((nome) => nome.endsWith(".js"));

/** @returns {Promise<string[]>} Os módulos que não são entrada de idioma nem catálogo. */
const modulos = async () =>
  (await todosOsArquivos()).filter(
    (nome) => !/(?:^|\/)entrada-[^/]+$/.test(nome) && !ehCatalogo(nome),
  );

describe("detector de import do catálogo", () => {
  /** @type {Array<[string, string, string]>} Forma, código e o arquivo onde ele estaria. */
  const acusa = [
    ["import estático", 'import { textos } from "./textos/pt/index.js";', "selo.js"],
    ["import em várias linhas", 'import {\n  textos,\n} from "./textos/en/index.js";', "selo.js"],
    ["import só pelo efeito", 'import "./textos/pt/achados.js";', "selo.js"],
    ["import dinâmico", 'const t = await import("./textos/pt/index.js");', "selo.js"],
    ["reexportação", 'export { textos } from "./textos/en/index.js";', "selo.js"],
    ["aspas simples", "import { textos } from './textos/pt/index.js';", "selo.js"],
    ["de dentro de textos/", 'import { motivos } from "./pt/motivos.js";', "textos/resolver.js"],
    ["o do cabeçalho", 'import { textos } from "./textos/en.js";', "cabecalho/apresentacao.js"],
    [
      "o de outra ferramenta",
      'import { textos } from "../textos/pt/index.js";',
      "cabecalho/apresentacao.js",
    ],
  ];

  for (const [forma, codigo, arquivo] of acusa) {
    it(`acusa ${forma}`, () => {
      assert.equal(importaCatalogo(codigo, arquivo), true);
    });
  }

  /** @type {Array<[string, string, string]>} Quase-acerto, código e o arquivo onde ele estaria. */
  const deixaPassar = [
    ["tipo do JSDoc", '/** @typedef {import("./textos/pt/index.js").Textos} Textos */', "selo.js"],
    ["linha comentada", '// import { textos } from "./textos/pt/index.js";', "selo.js"],
    ["o resolvedor", 'import { textoDoAchado } from "./textos/resolver.js";', "selo.js"],
    [
      "módulo vizinho do resolvedor",
      'import { preencher } from "../preencher.js";',
      "textos/resolver.js",
    ],
    [
      "arquivo com o nome parecido",
      'import { x } from "./textos/pt.js";\nimport { y } from "./cabecalho/textos/tipos.js";',
      "selo.js",
    ],
  ];

  for (const [forma, codigo, arquivo] of deixaPassar) {
    it(`deixa passar ${forma}`, () => {
      assert.equal(importaCatalogo(codigo, arquivo), false);
    });
  }
});

// ---------------------------------------------------------------------------
// MÓDULOS
// ---------------------------------------------------------------------------

describe("módulos sem frase", () => {
  it("a varredura desce às subpastas e deixa de fora só as entradas e os catálogos", async () => {
    const nomes = await modulos();

    for (const esperado of [
      "apresentacao.js",
      "selo.js",
      "escada.js",
      "pagina.js",
      "textos/resolver.js",
      "textos/tipos.js",
      "cabecalho/analise.js",
      "cabecalho/apresentacao.js",
      "cabecalho/textos/tipos.js",
    ]) {
      assert.ok(nomes.includes(esperado), `faltou ${esperado}`);
    }
    for (const fora of [
      "entrada-pt.js",
      "entrada-en.js",
      "textos/pt/index.js",
      "textos/en/index.js",
      "cabecalho/textos/pt.js",
      "cabecalho/textos/en.js",
    ]) {
      assert.ok(!nomes.includes(fora), `${fora} não devia estar na varredura`);
    }
  });

  it("nenhum módulo importa o catálogo de um idioma", async () => {
    /** @type {string[]} */
    const culpados = [];
    for (const nome of await modulos()) {
      if (importaCatalogo(await readFile(new URL(nome, PASTA), "utf8"), nome)) {
        culpados.push(nome);
      }
    }

    assert.deepEqual(culpados, []);
  });

  it("cada entrada importa o catálogo do seu idioma, e só ele", async () => {
    const entradas = (await todosOsArquivos())
      .filter((nome) => /(?:^|\/)entrada-[^/]+$/.test(nome))
      .sort();

    assert.deepEqual(entradas, [
      "cabecalho/entrada-en.js",
      "cabecalho/entrada-pt.js",
      "entrada-en.js",
      "entrada-pt.js",
    ]);
    for (const entrada of entradas) {
      const idioma = /entrada-(\w+)\.js$/.exec(entrada)?.[1];
      const catalogos = importsDe(await readFile(new URL(entrada, PASTA), "utf8")).filter(
        (origem) => origem.includes("/textos/"),
      );

      const esperado = entrada.startsWith("cabecalho/") ? `${idioma}.js` : `${idioma}/index.js`;
      assert.deepEqual(catalogos, [`./textos/${esperado}`], entrada);
    }
  });

  it("os catálogos são dado puro: só importam arquivos da própria pasta", async () => {
    for (const idioma of ["pt", "en"]) {
      const pasta = new URL(`textos/${idioma}/`, PASTA);
      const arquivos = (await readdir(pasta)).filter((arquivo) => arquivo.endsWith(".js"));
      assert.ok(arquivos.includes("index.js"), `${idioma}/ sem index.js`);

      for (const nome of arquivos) {
        const imports = importsDe(await readFile(new URL(nome, pasta), "utf8"));
        if (nome === "index.js") {
          // O índice junta as três partes: o laço abaixo tem o que conferir.
          assert.deepEqual(imports, ["./achados.js", "./interface.js", "./motivos.js"], idioma);
        }
        for (const origem of imports) {
          assert.match(origem, /^\.\/[a-z]+\.js$/, `${idioma}/${nome} importa ${origem}`);
        }
      }
      const doCabecalho = new URL(`cabecalho/textos/${idioma}.js`, PASTA);
      assert.deepEqual(importsDe(await readFile(doCabecalho, "utf8")), [], `cabeçalho, ${idioma}`);
    }
  });
});
