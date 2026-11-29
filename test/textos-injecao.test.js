/**
 * @file Teste da regra "módulo puro não carrega frase" (RF-03 e ADR-3 da spec 008).
 *
 * Os módulos de `public/js/` não importam o catálogo de nenhum idioma: quem escolhe o idioma é a
 * entrada de cada idioma (`entrada-<idioma>.js`), que passa o catálogo adiante como parâmetro. Se um
 * módulo importasse `textos/pt/...`, a página em inglês mostraria português sem que nenhum teste
 * de tipo ou de paridade percebesse.
 *
 * Um teste que espera "nenhum culpado" passa também com um detector que nunca acusa nada; por isso
 * o detector tem o seu próprio teste, com cada forma de import que ele precisa ver e os
 * quase-acertos que ele precisa deixar passar.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, it } from "node:test";

const PASTA = new URL("../public/js/", import.meta.url);

// ---------------------------------------------------------------------------
// DETECTOR DE IMPORT
// ---------------------------------------------------------------------------

// Toda forma de importar: `import x from "a"` (também em várias linhas), `export { x } from "a"`,
// `import "a"` só pelo efeito e `import("a")`.
const PADRAO_IMPORT = /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

/**
 * Tira os comentários, para que o `@typedef {import("...")}` do JSDoc (só tipo, nada é carregado)
 * não conte como import.
 *
 * @param {string} fonte - Código de um módulo.
 * @returns {string} O código sem comentários de bloco e sem linhas de comentário.
 */
const semComentarios = (fonte) =>
  fonte.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/**
 * @param {string} fonte - Código de um módulo.
 * @returns {string[]} O caminho de cada import, como está escrito.
 */
const importsDe = (fonte) =>
  Array.from(semComentarios(fonte).matchAll(PADRAO_IMPORT), (achado) => achado[1] ?? "");

/**
 * @param {string} fonte - Código de um módulo.
 * @param {string} arquivo - Caminho relativo a `public/js/`, ex.: ``"textos/resolver.js"``.
 * @returns {boolean} Se algum import, resolvido a partir do módulo, cai num catálogo.
 */
const importaCatalogo = (fonte, arquivo) =>
  importsDe(fonte).some((origem) => {
    const destino = new URL(origem, new URL(arquivo, PASTA)).href;
    return ["pt", "en"].some((idioma) =>
      destino.startsWith(new URL(`textos/${idioma}/`, PASTA).href),
    );
  });

/** @returns {Promise<string[]>} Todo `.js` de `public/js/`, em qualquer nível, com `/`. */
const todosOsArquivos = async () =>
  (await readdir(PASTA, { recursive: true }))
    .map((nome) => nome.replaceAll("\\", "/"))
    .filter((nome) => nome.endsWith(".js"));

/** @returns {Promise<string[]>} Os módulos que não são entrada de idioma nem catálogo. */
const modulos = async () =>
  (await todosOsArquivos()).filter(
    (nome) => !/(?:^|\/)entrada-[^/]+$/.test(nome) && !/^textos\/(?:pt|en)\//.test(nome),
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
    ]) {
      assert.ok(nomes.includes(esperado), `faltou ${esperado}`);
    }
    for (const fora of [
      "entrada-pt.js",
      "entrada-en.js",
      "textos/pt/index.js",
      "textos/en/index.js",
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
    const entradas = (await todosOsArquivos()).filter((nome) => nome.startsWith("entrada-")).sort();

    assert.deepEqual(entradas, ["entrada-en.js", "entrada-pt.js"]);
    for (const entrada of entradas) {
      const idioma = /^entrada-(\w+)\.js$/.exec(entrada)?.[1];
      const catalogos = importsDe(await readFile(new URL(entrada, PASTA), "utf8")).filter(
        (origem) => origem.includes("/textos/"),
      );

      assert.deepEqual(catalogos, [`./textos/${idioma}/index.js`], entrada);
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
    }
  });
});
