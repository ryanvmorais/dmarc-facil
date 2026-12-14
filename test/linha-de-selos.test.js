/**
 * @file Testes do desenho da linha de selos (ADR-15 da spec 006): o nome e o selo de cada parte
 * separados também para quem ouve a página. O `document` é o falso, sem navegador.
 */

// @ts-check

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { desenharVeredito } from "../public/js/pagina.js";
import { criarDocumentoFalso } from "./ajudas/documento-falso.js";

/** @typedef {import("./ajudas/documento-falso.js").NoFalso} NoFalso */

const global = /** @type {{ document?: Document }} */ (globalThis);

/**
 * Desenha a linha com um item de SPF só.
 *
 * @param {import("../public/js/apresentacao.js").ItemVeredito["selo"]} selo - O selo do item.
 * @returns {NoFalso} A lista desenhada.
 */
const desenhar = (selo) =>
  /** @type {any} */ (desenharVeredito([{ id: "spf", titulo: "SPF", selo }]));

describe("desenharVeredito", () => {
  before(() => {
    global.document = criarDocumentoFalso();
  });
  after(() => {
    delete global.document;
  });

  it("separa o nome do selo para o leitor de tela, sem mostrar o separador", () => {
    const linha = desenhar({ estado: "problema", texto: "Problema" });

    assert.equal(linha.texto(), "SPF:\u00a0Problema");
    const separador = linha.todos().find((no) => no.getAttribute("class") === "so-leitor");
    assert.equal(separador?.texto(), ":\u00a0");
  });

  it("parte em verificação: só o nome e o esqueleto, sem separador solto", () => {
    const linha = desenhar(null);

    assert.equal(linha.texto(), "SPF");
    assert.ok(linha.todos().some((no) => no.getAttribute("class")?.includes("esqueleto")));
  });
});
