/**
 * @file Testes do logo oficial: o SVG tem de seguir a construção da marca.
 *
 * O desenho vive num `<path>` só, com `fill-rule="evenodd"` (a forma externa, o olho e a
 * pupila são recortes). Sem `mask` nem `clipPath`: as CSPs e os leitores de e-mail não os
 * aceitam, e `evenodd` funciona em todo lugar. Quando o logo ganhar cópias (favicon, imagem
 * social), o caminho `d` de todas precisa ser idêntico ao do arquivo oficial; o teste das
 * cópias entra aqui, junto da primeira cópia.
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

// O ícone do título do README: o mesmo desenho, em branco, num quadrado da cor da marca.
const CAMINHO_ICONE = new URL(
  "../docs/images/dmarc-facil-dmarc-spf-dkim-checker-icon.svg",
  import.meta.url,
);

/**
 * @param {URL} caminho - Um SVG que desenha o escudo.
 * @returns {Promise<string | undefined>} O `d` do caminho com `fill-rule="evenodd"`.
 */
const lerDesenho = async (caminho) => {
  const svg = await readFile(caminho, "utf8");
  return svg.match(/<path\b[^>]*?fill-rule="evenodd"[^>]*?\sd="([^"]+)"/s)?.[1];
};

describe("logo oficial", () => {
  it("usa um único <path> com fill-rule evenodd", async () => {
    const svg = await readFile(CAMINHO_LOGO, "utf8");

    assert.equal(svg.match(/<path\b/g)?.length, 1);
    assert.match(svg, /fill-rule="evenodd"/);
  });

  it("não usa mask, clipPath nem script", async () => {
    const svg = await readFile(CAMINHO_LOGO, "utf8");

    assert.doesNotMatch(svg, /<(mask|clipPath|script|style)\b/i);
  });

  it("tem a cor da marca e o texto alternativo", async () => {
    const svg = await readFile(CAMINHO_LOGO, "utf8");

    assert.match(svg, /fill="#2563eb"/);
    assert.match(svg, /role="img"/);
    assert.match(svg, /aria-label="[^"]+"/);
    assert.match(svg, /<title>DMARC Fácil<\/title>/);
  });
});

describe("ícone do README", () => {
  it("desenha o mesmo caminho do logo oficial", async () => {
    const oficial = await lerDesenho(CAMINHO_LOGO);

    assert.ok(oficial);
    assert.equal(await lerDesenho(CAMINHO_ICONE), oficial);
  });
});
