/**
 * @file A Sora 800 é reduzida ao Latin-1 e à pontuação tipográfica (ADR-3 da spec 009): todo
 * caractere que um título pode mostrar tem de existir nela. O que falta cai na fonte reserva, e a
 * letra destoa no meio do título.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, it } from "node:test";

import { lerCss } from "./ajudas/folhas.js";
import { FERRAMENTAS } from "./ajudas/textos.js";
import { caracteresDa } from "./ajudas/woff2.js";

const PUBLIC = new URL("../public/", import.meta.url);

const sora = caracteresDa(await readFile(new URL("fonts/Sora-800-latin.woff2", PUBLIC)));

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * @param {string} texto - O texto de um título.
 * @returns {string[]} Os caracteres que a Sora não tem, com o código.
 */
const faltando = (texto) =>
  [...new Set(texto)]
    .filter((letra) => !/\s/.test(letra) && !sora.has(letra.codePointAt(0) ?? 0))
    .map((letra) => `${letra} U+${(letra.codePointAt(0) ?? 0).toString(16).toUpperCase()}`);

/**
 * O texto dos elementos de classe `titulo`, a única que usa a Sora.
 *
 * @param {string} html - O HTML da página.
 * @returns {string[]} O texto de cada um, sem as tags de dentro.
 */
const titulosDe = (html) =>
  Array.from(
    html.matchAll(/<(\w+)[^>]*\bclass="(?:[^"]* )?titulo(?: [^"]*)?"[^>]*>([\s\S]*?)<\/\1>/g),
    // O texto entre as tags é recolhido, em vez de as tags serem apagadas.
    (achado) =>
      Array.from((achado[2] ?? "").matchAll(/(?:^|>)([^<]*)/g), (trecho) => trecho[1]).join(""),
  );

/**
 * @param {unknown} valor - Um catálogo, ou parte dele.
 * @returns {string[]} Todo texto que há nele, em qualquer nível.
 */
const textosDe = (valor) => {
  if (typeof valor === "string") {
    return [valor];
  }
  return valor !== null && typeof valor === "object" ? Object.values(valor).flatMap(textosDe) : [];
};

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("caracteres da Sora", () => {
  it("tem todo o Latin-1 e a pontuação tipográfica, e nada além", () => {
    const faixa = (/** @type {number} */ de, /** @type {number} */ ate) =>
      Array.from({ length: ate - de + 1 }, (_, i) => de + i);
    const pontuacao = [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2026];

    assert.deepEqual(
      [...sora].sort((a, b) => a - b),
      [...faixa(0x20, 0x7e), ...faixa(0xa0, 0xff), ...pontuacao],
    );
  });

  it("a fonte dos títulos só é usada pela classe titulo", async () => {
    // Se outra regra passar a usá-la, o teste seguinte tem de olhar para ela também.
    const regras = [...(await lerCss()).matchAll(/([^{}]+)\{[^{}]*var\(--fonte-titulo\)[^{}]*\}/g)];

    assert.deepEqual(
      regras.map((regra) => (regra[1] ?? "").trim()),
      [".titulo"],
    );
  });

  it("todo título das páginas existe na fonte", async () => {
    const paginas = (await readdir(PUBLIC, { recursive: true })).filter((nome) =>
      nome.endsWith(".html"),
    );

    assert.ok(paginas.length >= 4, "não achei as páginas");
    for (const pagina of paginas) {
      const html = await readFile(new URL(pagina.replaceAll("\\", "/"), PUBLIC), "utf8");
      const titulos = titulosDe(html);

      // O nome da marca e pelo menos um título: sem eles, o teste não olhou para nada.
      assert.ok(titulos.includes("DMARC Fácil") && titulos.length >= 3, pagina);
      for (const titulo of titulos) {
        assert.deepEqual(faltando(titulo), [], `${pagina}: ${titulo.trim()}`);
      }
    }
  });

  // O catálogo inteiro, e não só os títulos: qualquer frase dele pode virar título sem que alguém
  // se lembre da fonte.
  for (const { nome, minimo, catalogos } of FERRAMENTAS) {
    for (const [idioma, catalogo] of Object.entries(catalogos)) {
      it(`todo texto do catálogo existe na fonte (${nome}, ${idioma})`, () => {
        const textos = textosDe(catalogo);

        assert.ok(textos.length > minimo, "não achei os textos do catálogo");
        for (const texto of textos) {
          assert.deepEqual(faltando(texto), [], texto);
        }
      });
    }
  }

  it("a busca acusa um caractere fora do conjunto", () => {
    assert.deepEqual(faltando("Próximo → fim"), ["→ U+2192"]);
    assert.deepEqual(titulosDe('<h1 class="titulo x">A <span class="y">→</span></h1>'), ["A →"]);
  });
});
