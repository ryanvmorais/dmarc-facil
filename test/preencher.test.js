/**
 * @file Testes de `preencher.js`: o valor encaixado na frase, o texto de terceiros cortado e limpo
 * e a frase partida em texto e código (RF-13 da spec 006).
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cortarTexto, partirCodigo, preencher } from "../public/js/preencher.js";

describe("cortarTexto", () => {
  it("deixa o texto curto como está", () => {
    assert.deepEqual(cortarTexto("v=DMARC1; p=none", 100), {
      texto: "v=DMARC1; p=none",
      cortado: false,
    });
  });

  it("não corta no limite exato", () => {
    assert.deepEqual(cortarTexto("abcde", 5), { texto: "abcde", cortado: false });
  });

  it("corta o que passa e marca com reticências", () => {
    assert.deepEqual(cortarTexto("abcdefgh", 5), { texto: "abcde…", cortado: true });
  });

  it("troca caracteres de controle e de inversão de sentido por um marcador visível", () => {
    const { texto } = cortarTexto("a\u0000b\u001bc\u202Ed\u2066e", 100);

    assert.equal(texto, "a�b�c�d�e");
  });

  it("troca cada ponta das faixas de inversão e deixa os vizinhos de fora", () => {
    // As faixas são U+202A a U+202E e U+2066 a U+2069: as quatro pontas viram o marcador.
    for (const ponta of ["\u202A", "\u202E", "\u2066", "\u2069", "\u007F", "\u009F"]) {
      const codigo = ponta.codePointAt(0)?.toString(16) ?? "";
      assert.equal(cortarTexto(`a${ponta}b`, 100).texto, "a�b", codigo);
    }
    // O vizinho de fora de cada ponta é texto comum e passa igual.
    for (const vizinho of ["\u2029", "\u202F", "\u2065", "\u206A"]) {
      const codigo = vizinho.codePointAt(0)?.toString(16) ?? "";
      assert.equal(cortarTexto(`a${vizinho}b`, 100).texto, `a${vizinho}b`, codigo);
    }
  });

  it("não parte um emoji ao meio", () => {
    const { texto } = cortarTexto("😀😀😀", 2);

    assert.equal(texto, "😀😀…");
  });

  it("aguenta 100 KB", () => {
    const { texto, cortado } = cortarTexto("a".repeat(100_000), 1000);

    assert.equal(cortado, true);
    assert.equal(texto.length, 1001);
  });
});

describe("preencher", () => {
  it("troca os marcadores e deixa vazio o que não tem valor", () => {
    assert.equal(preencher("{a} de {b} e {c}", { a: 7, b: "10" }), "7 de 10 e ");
  });

  it("não expande de novo um valor que parece marcador", () => {
    assert.equal(preencher("x {a}", { a: "{b}", b: "ataque" }), "x {b}");
  });
});

describe("partirCodigo", () => {
  it("separa texto e código entre crases", () => {
    assert.deepEqual(partirCodigo("troque `p=none` por `p=quarantine`."), [
      { texto: "troque ", codigo: false },
      { texto: "p=none", codigo: true },
      { texto: " por ", codigo: false },
      { texto: "p=quarantine", codigo: true },
      { texto: ".", codigo: false },
    ]);
  });

  it("texto sem crase é um trecho só", () => {
    assert.deepEqual(partirCodigo("só texto"), [{ texto: "só texto", codigo: false }]);
  });

  it("crase sem par deixa o resto como texto", () => {
    assert.deepEqual(partirCodigo("a `b"), [
      { texto: "a ", codigo: false },
      { texto: "b", codigo: false },
    ]);
  });
});
