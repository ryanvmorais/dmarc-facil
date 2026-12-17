/**
 * @file Testes do logo oficial e do logo do título dos README: a construção da marca nos SVGs.
 *
 * A chave com o D no anel vive num `<path>` só, preenchido pela regra padrão (`nonzero`): o furo
 * do D é desenhado no sentido contrário, e a haste encosta no anel sem virar recorte, o que
 * `evenodd` faria. Sem `mask` nem `clipPath`: as CSPs e os leitores de e-mail não os aceitam.
 * As cópias (as páginas e o favicon) são conferidas por `test/pagina-estatica.test.js`. O título
 * dos README usa um arquivo à parte, solto, sem quadrado: o mesmo desenho, com uma folga embaixo.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// ARQUIVOS
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const CAMINHO_LOGO = new URL(
  "../docs/images/dmarc-facil-dmarc-spf-dkim-checker-logo.svg",
  import.meta.url,
);
const CAMINHO_LOGO_TITULO = new URL(
  "../docs/images/dmarc-facil-dmarc-spf-dkim-checker-title-logo.svg",
  import.meta.url,
);

const LOGOS = /** @type {const} */ ([
  ["logo oficial", CAMINHO_LOGO],
  ["logo do título", CAMINHO_LOGO_TITULO],
]);

const READMES = ["../README.md", "../README.en.md"].map(
  (caminho) => new URL(caminho, import.meta.url),
);

// ---------------------------------------------------------------------------
// CONSTRUÇÃO DOS DOIS ARQUIVOS
// ---------------------------------------------------------------------------

for (const [nome, caminho] of LOGOS) {
  describe(nome, () => {
    it(`${nome}: usa um único <path>, sem fill-rule evenodd`, async () => {
      const svg = await readFile(caminho, "utf8");

      assert.equal(svg.match(/<path\b/g)?.length, 1);
      assert.doesNotMatch(svg, /fill-rule/);
    });

    it(`${nome}: não usa mask, clipPath nem script`, async () => {
      const svg = await readFile(caminho, "utf8");

      assert.doesNotMatch(svg, /<(mask|clipPath|script|style)\b/i);
    });

    it(`${nome}: tem a cor da marca e o texto alternativo`, async () => {
      const svg = await readFile(caminho, "utf8");

      assert.match(svg, /fill="#9a7009"/);
      assert.match(svg, /role="img"/);
      assert.match(svg, /aria-label="[^"]+"/);
      assert.match(svg, /<title>DMARC Fácil<\/title>/);
    });
  });
}

// ---------------------------------------------------------------------------
// TÍTULO DOS README
// ---------------------------------------------------------------------------

describe("título dos README", () => {
  it("o logo do título tem o desenho do oficial", async () => {
    const [oficial, titulo] = await Promise.all(
      LOGOS.map(async ([, caminho]) => / d="([^"]+)"/.exec(await readFile(caminho, "utf8"))?.[1]),
    );

    assert.ok(oficial !== undefined && oficial.length > 20);
    assert.equal(titulo, oficial);
  });

  it("só o logo do título tem a folga embaixo", async () => {
    // O GitHub centra a imagem na linha. A folga sobe o desenho até o topo do "l" do nome, na
    // largura que os README usam; o oficial fica rente.
    assert.match(await readFile(CAMINHO_LOGO, "utf8"), /viewBox="2\.5 4\.5 20 15"/);
    assert.match(await readFile(CAMINHO_LOGO_TITULO, "utf8"), /viewBox="2\.5 4\.5 20 17\.5"/);
  });

  it("mostra o logo do título, na largura da folga e sem o ícone quadrado", async () => {
    for (const caminho of READMES) {
      const titulo = (await readFile(caminho, "utf8")).split("\n", 1)[0] ?? "";

      assert.match(
        titulo,
        /src="docs\/images\/dmarc-facil-dmarc-spf-dkim-checker-title-logo\.svg" width="36"/,
      );
    }
  });
});
