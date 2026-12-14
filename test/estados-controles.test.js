/**
 * @file Estados dos controles: o retorno que o visitante recebe ao passar o ponteiro e ao
 * pressionar um botão, e o teclado que o celular abre no campo do domínio. Lê o CSS e o HTML
 * como texto; a cor de cada estado tem o contraste conferido em `tema-escuro.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

import { lerCss } from "./ajudas/folhas.js";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

const ler = (/** @type {string} */ caminho) =>
  readFile(new URL(`../public/${caminho}`, import.meta.url), "utf8");

const css = await lerCss();

/**
 * Devolve o corpo do bloco que começa em `abertura` (contando as chaves aninhadas).
 *
 * @param {string} texto - O CSS.
 * @param {string} abertura - O seletor ou a at-rule, com a chave de abertura.
 * @returns {string} O que fica entre a chave de abertura e a de fechamento.
 */
const corpoDa = (texto, abertura) => {
  const inicio = texto.indexOf(abertura);
  assert.notEqual(inicio, -1, `não achei "${abertura}"`);
  let fundo = 1;
  let fim = inicio + abertura.length;
  while (fundo > 0 && fim < texto.length) {
    if (texto[fim] === "{") fundo += 1;
    if (texto[fim] === "}") fundo -= 1;
    fim += 1;
  }
  return texto.slice(inicio + abertura.length, fim - 1);
};

// O que é movimento (a escala do botão pressionado) mora neste bloco; o resto fica fora dele,
// para valer também com movimento reduzido.
const ABERTURA_MOVIMENTO = "@media (prefers-reduced-motion: no-preference) {";
const movimento = corpoDa(css, ABERTURA_MOVIMENTO);
const foraDoMovimento = css.replace(movimento, "");

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("passar o ponteiro", () => {
  it("o botão secundário ganha o fundo azul claro da marca", () => {
    const hover = corpoDa(movimento, ".botao-secundario:hover {");

    assert.match(hover, /background: var\(--cor-marca-fundo\);/);
  });
});

describe("pressionar", () => {
  it("os dois botões escurecem também com movimento reduzido", () => {
    assert.match(
      corpoDa(foraDoMovimento, ".botao:active:not(:disabled) {"),
      /background: var\(--cor-marca-hover\);/,
    );
    assert.match(
      corpoDa(foraDoMovimento, ".botao-secundario:active {"),
      /background: var\(--cor-marca-fundo\);/,
    );
  });

  it("o botão encolhe só para quem não pediu movimento reduzido", () => {
    // Controle positivo: a escala existe no bloco de movimento...
    assert.match(movimento, /:active[^{]*\{[^}]*transform: scale\(0\.97\);/);
    // ...e não aparece fora dele.
    assert.doesNotMatch(foraDoMovimento, /transform:/);
  });
});

describe("teclado do celular", () => {
  for (const pagina of ["index.html", "en/index.html"]) {
    it(`${pagina}: o campo do domínio abre o teclado de endereço`, async () => {
      const html = await ler(pagina);
      const campo = html.match(/<input[^>]*\bid="dominio"[^>]*>/)?.[0];

      assert.ok(campo, "não achei o campo do domínio");
      assert.match(campo, /\binputmode="url"/);
      // O tipo continua texto: `type="url"` exigiria o esquema (https://) na validação nativa.
      assert.match(campo, /\btype="text"/);
    });
  }
});
