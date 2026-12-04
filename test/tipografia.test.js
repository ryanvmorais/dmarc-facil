/**
 * @file Testes das regras de tipografia que valem para a página inteira.
 *
 * Sem navegador: lê `public/` como texto. O código no meio do texto nunca fica abaixo de 12 px
 * (a linha de detalhe dos achados tem 13 px, e `0.85em` dela daria 11 px); "e-mail" no título
 * não parte no hífen; títulos e parágrafos evitam a palavra sozinha na última linha. A medida no
 * navegador de verdade (tamanho calculado, quebra de linha) é da auditoria de interface.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * @param {string} caminho - Caminho dentro de `public/`.
 * @returns {Promise<string>} O conteúdo do arquivo.
 */
const ler = (caminho) => readFile(new URL(`../public/${caminho}`, import.meta.url), "utf8");

const css = await ler("css/pagina.css");

/**
 * O corpo da primeira regra cujo seletor começa exatamente por `seletor`.
 *
 * @param {string} seletor - O seletor como está no CSS, ex.: ``".codigo"``.
 * @returns {string} O texto entre as chaves.
 */
const regra = (seletor) => {
  const achada = new RegExp(
    `(?:^|\\n)${seletor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`,
  ).exec(css);
  assert.ok(achada, `não achei a regra "${seletor}"`);
  return achada[1] ?? "";
};

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("tipografia da página", () => {
  it("o código no meio do texto nunca fica abaixo de 12 px", () => {
    assert.match(regra(".codigo"), /font-size: max\(0\.85em, 12px\);/);
  });

  it('"e-mail" do título não parte no hífen, nas duas páginas', async () => {
    assert.match(await ler("index.html"), /<h1[^>]*>[^<]*<span class="sem-quebra">e-mail<\/span>/);
    assert.match(
      await ler("en/index.html"),
      /<h1[^>]*>[^<]*<span class="sem-quebra">email<\/span>/,
    );
    assert.match(regra(".sem-quebra"), /white-space: nowrap;/);
  });

  it("títulos, parágrafos e itens evitam a palavra sozinha na última linha", () => {
    assert.match(regra("h1,\nh2,\nh3,\np,\nli,\nsummary"), /text-wrap: pretty;/);
  });
});
