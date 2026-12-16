/**
 * @file Testes do logo oficial: o SVG tem de seguir a construção da marca.
 *
 * A chave com o D no anel vive num `<path>` só, preenchido pela regra padrão (`nonzero`): o furo
 * do D é desenhado no sentido contrário, e a haste encosta no anel sem virar recorte, o que
 * `evenodd` faria. Sem `mask` nem `clipPath`: as CSPs e os leitores de e-mail não os aceitam.
 * As cópias (as páginas e o favicon) são conferidas por `test/pagina-estatica.test.js`; o título
 * dos README usa o próprio arquivo oficial, solto, sem quadrado.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// ARQUIVO OFICIAL
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const CAMINHO_LOGO = new URL(
  "../docs/images/dmarc-facil-dmarc-spf-dkim-checker-logo.svg",
  import.meta.url,
);

// O título dos dois README mostra o logo oficial.
const READMES = ["../README.md", "../README.en.md"].map(
  (caminho) => new URL(caminho, import.meta.url),
);

describe("logo oficial", () => {
  it("usa um único <path>, sem fill-rule evenodd", async () => {
    const svg = await readFile(CAMINHO_LOGO, "utf8");

    assert.equal(svg.match(/<path\b/g)?.length, 1);
    assert.doesNotMatch(svg, /fill-rule/);
  });

  it("não usa mask, clipPath nem script", async () => {
    const svg = await readFile(CAMINHO_LOGO, "utf8");

    assert.doesNotMatch(svg, /<(mask|clipPath|script|style)\b/i);
  });

  it("tem a cor da marca e o texto alternativo", async () => {
    const svg = await readFile(CAMINHO_LOGO, "utf8");

    assert.match(svg, /fill="#9a7009"/);
    assert.match(svg, /role="img"/);
    assert.match(svg, /aria-label="[^"]+"/);
    assert.match(svg, /<title>DMARC Fácil<\/title>/);
  });
});

describe("título dos README", () => {
  it("mostra o logo oficial, sem o ícone quadrado", async () => {
    for (const caminho of READMES) {
      const titulo = (await readFile(caminho, "utf8")).split("\n", 1)[0] ?? "";

      assert.match(titulo, /src="docs\/images\/dmarc-facil-dmarc-spf-dkim-checker-logo\.svg"/);
    }
  });
});
