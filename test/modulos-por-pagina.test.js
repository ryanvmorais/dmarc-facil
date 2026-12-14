/**
 * @file O que cada página carrega de `public/js/` (ADR-2 da spec 009).
 *
 * O navegador baixa a entrada e tudo o que os `import` dela alcançam. O teste segue os mesmos
 * `import` e compara com a lista da página: um módulo a mais pesa em toda visita (RNF-03), e um
 * módulo da outra ferramenta traria o que esta página não usa. Módulo novo entra na lista de
 * propósito.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

import { importsDe } from "./ajudas/imports.js";

const PASTA = new URL("../public/js/", import.meta.url);

// ---------------------------------------------------------------------------
// AS LISTAS
// ---------------------------------------------------------------------------

// O que é comum às ferramentas. A lista é fechada: nenhum deles importa um leitor de DNS.
const COMUNS = ["desenho.js", "dom.js", "dominio.js", "preencher.js"];

// O que só a verificação de domínio usa.
const DA_VERIFICACAO = [
  "apresentacao.js",
  "chave-fixa.js",
  "chave-rsa.js",
  "dkim-busca.js",
  "dkim.js",
  "dmarc.js",
  "doh.js",
  "endereco.js",
  "escada.js",
  "nome-dns.js",
  "pagina.js",
  "resposta-doh.js",
  "seletor-dkim.js",
  "seletores-dkim.js",
  "selo.js",
  "spf-consultas.js",
  "spf.js",
  "textos/resolver.js",
  "verificador.js",
];

// O que só a análise de cabeçalho usa. Nenhum leitor de DNS: a página não consulta nada.
const DO_CABECALHO = [
  "analise.js",
  "apresentacao.js",
  "autenticacao.js",
  "caminho.js",
  "campos.js",
  "enderecos.js",
  "pagina.js",
].map((nome) => `cabecalho/${nome}`);

/**
 * @param {"pt" | "en"} idioma - O idioma da página.
 * @returns {string[]} A entrada e o catálogo do idioma.
 */
const doIdioma = (idioma) => [
  `entrada-${idioma}.js`,
  ...["achados", "index", "interface", "motivos"].map((nome) => `textos/${idioma}/${nome}.js`),
];

// ---------------------------------------------------------------------------
// QUEM UMA ENTRADA ALCANÇA
// ---------------------------------------------------------------------------

/**
 * @param {string} nome - Caminho relativo a `public/js/`.
 * @returns {Promise<string>} O código do módulo.
 */
const ler = (nome) => readFile(new URL(nome, PASTA), "utf8");

/**
 * Segue os `import` a partir de uma entrada.
 *
 * @param {string} entrada - Caminho relativo a `public/js/`.
 * @param {(nome: string) => Promise<string>} [abrir=ler] - Lê um módulo (o controle usa outro).
 * @returns {Promise<string[]>} A entrada e todo módulo alcançado, em ordem alfabética.
 */
const alcancados = async (entrada, abrir = ler) => {
  /** @type {Set<string>} */
  const vistos = new Set();
  const fila = [entrada];
  for (let nome = fila.pop(); nome !== undefined; nome = fila.pop()) {
    if (vistos.has(nome)) {
      continue;
    }
    vistos.add(nome);
    const base = new URL(nome, PASTA);
    for (const origem of importsDe(await abrir(nome))) {
      fila.push(new URL(origem, base).href.replace(PASTA.href, ""));
    }
  }
  return [...vistos].sort();
};

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("o que cada página carrega", () => {
  for (const idioma of /** @type {const} */ (["pt", "en"])) {
    it(`entrada-${idioma}.js alcança só os módulos da verificação, os comuns e o seu catálogo`, async () => {
      assert.deepEqual(
        await alcancados(`entrada-${idioma}.js`),
        [...COMUNS, ...DA_VERIFICACAO, ...doIdioma(idioma)].sort(),
      );
    });

    it(`cabecalho/entrada-${idioma}.js alcança só os módulos do cabeçalho, os comuns e o seu catálogo`, async () => {
      assert.deepEqual(
        await alcancados(`cabecalho/entrada-${idioma}.js`),
        [
          ...COMUNS,
          ...DO_CABECALHO,
          `cabecalho/entrada-${idioma}.js`,
          `cabecalho/textos/${idioma}.js`,
        ].sort(),
      );
    });
  }

  it("os módulos comuns só alcançam uns aos outros", async () => {
    for (const modulo of COMUNS) {
      const fora = (await alcancados(modulo)).filter((nome) => !COMUNS.includes(nome));

      assert.deepEqual(fora, [], modulo);
    }
  });
});

describe("a busca pelos imports", () => {
  it("acusa o módulo da outra ferramenta, também por um vizinho e por import dinâmico", async () => {
    /** @type {Record<string, string>} */
    const falsos = {
      "entrada-falsa.js": 'import { a } from "./vizinho.js";\nimport "./vizinho.js";',
      "vizinho.js": 'export const a = () => import("./cabecalho/campos.js");',
      // Um texto que termina em "from" não é um import do que vem depois dele.
      "cabecalho/campos.js":
        'import { criar } from "../dom.js";\nimport "../entrada-falsa.js";\nb("it came from", "x.js");',
      "dom.js": "export const criar = 1;",
    };
    const achados = await alcancados("entrada-falsa.js", async (nome) => falsos[nome] ?? "");

    assert.deepEqual(achados, ["cabecalho/campos.js", "dom.js", "entrada-falsa.js", "vizinho.js"]);
    assert.deepEqual(
      achados.filter((nome) => nome.startsWith("cabecalho/")),
      ["cabecalho/campos.js"],
    );
  });
});
