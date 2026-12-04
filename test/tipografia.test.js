/**
 * @file Testes das regras de tipografia que valem para a página inteira.
 *
 * Sem navegador: lê `public/` como texto. O código no meio do texto nunca fica abaixo de 12 px
 * (a linha de detalhe dos achados tem 13 px, e `0.85em` dela daria 11 px); o título é um texto
 * só; títulos e parágrafos evitam a palavra sozinha na última linha. A medida no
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

  it("o título é um texto só, sem elemento dentro, nas duas páginas", async () => {
    // Um elemento dentro do h1 parte o texto em pedaços, e quando a fonte do título chega e a
    // quebra de linha muda, cada pedaço que troca de linha conta como deslocamento de layout
    // (o CLS do Lighthouse no celular passou de 0,1 com um <span> em volta de "e-mail").
    for (const pagina of ["index.html", "en/index.html"]) {
      const h1 = (await ler(pagina)).match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1];

      assert.ok(h1, `${pagina}: não achei o h1`);
      assert.doesNotMatch(h1, /</, `${pagina}: o h1 tem elemento dentro`);
    }
  });

  it("títulos, parágrafos e itens evitam a palavra sozinha na última linha", () => {
    assert.match(regra("h1,\nh2,\nh3,\np,\nli,\nsummary"), /text-wrap: pretty;/);
  });
});
