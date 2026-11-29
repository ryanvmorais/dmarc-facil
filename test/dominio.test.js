/**
 * @file Testes de `normalizarDominio`, a porta de entrada de tudo o que o visitante digita.
 *
 * Duas famílias de caso: o que as pessoas colam de verdade (URL, e-mail, maiúsculas, ponto
 * final, acento) tem que virar um domínio limpo; o que não é domínio (IP, porta, `localhost`,
 * rótulo malformado) tem que ser recusado com uma explicação.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { normalizarDominio } from "../public/js/dominio.js";

// ---------------------------------------------------------------------------
// ENTRADAS ACEITAS
// ---------------------------------------------------------------------------

describe("normalizarDominio: entradas aceitas", () => {
  /** @type {Array<[string, string]>} Entrada digitada e o domínio esperado. */
  const casos = [
    ["exemplo.com.br", "exemplo.com.br"],
    ["  Exemplo.COM.br  ", "exemplo.com.br"],
    ["https://exemplo.com.br/pagina?x=1#topo", "exemplo.com.br"],
    ["HTTP://www.exemplo.com.br", "www.exemplo.com.br"],
    ["contato@exemplo.com.br", "exemplo.com.br"],
    ["exemplo.com.br.", "exemplo.com.br"],
    ["sub.dominio.exemplo.com.br", "sub.dominio.exemplo.com.br"],
    ["bücher.de", "xn--bcher-kva.de"],
    ["a-b.example", "a-b.example"],
    // O corte em `/`, `?` e `#` vem antes do `@`: o `@` de um caminho, de uma busca ou de uma
    // âncora não troca o domínio (`/@perfil` é comum em endereço de rede social).
    ["https://exemplo.com.br/@perfil", "exemplo.com.br"],
    ["exemplo.com.br?de=contato@outro.example", "exemplo.com.br"],
    ["exemplo.com.br#contato@outro.example", "exemplo.com.br"],
    // Só o último rótulo todo em dígitos é IP: dígito noutro rótulo, ou misturado no último, passa.
    ["123.exemplo.com.br", "123.exemplo.com.br"],
    ["exemplo.a1", "exemplo.a1"],
    ["exemplo.1a", "exemplo.1a"],
  ];

  for (const [entrada, esperado] of casos) {
    it(`"${entrada}" vira "${esperado}"`, () => {
      assert.deepEqual(normalizarDominio(entrada), { ok: true, dominio: esperado });
    });
  }

  it("aceita rótulo de 63 e nome de 253 caracteres (os tetos exatos)", () => {
    const rotulo = "a".repeat(63);
    assert.deepEqual(normalizarDominio(`${rotulo}.com`), { ok: true, dominio: `${rotulo}.com` });

    // 3 rótulos de 63 + 1 de 61, com 3 pontos: 189 + 61 + 3 = 253.
    const nome = [rotulo, rotulo, rotulo, "a".repeat(61)].join(".");
    assert.equal(nome.length, 253);
    assert.deepEqual(normalizarDominio(nome), { ok: true, dominio: nome });
  });
});

// ---------------------------------------------------------------------------
// ENTRADAS RECUSADAS
// ---------------------------------------------------------------------------

describe("normalizarDominio: entradas recusadas", () => {
  /** @type {Array<[string, string]>} Entrada digitada e o código da recusa. */
  const casos = [
    ["", "dominio-vazio"],
    ["   ", "dominio-vazio"],
    ["https://", "dominio-vazio"],
    ["localhost", "dominio-incompleto"],
    ["exemplo", "dominio-incompleto"],
    ["192.168.0.1", "dominio-e-ip"],
    ["0x7f.1", "dominio-e-ip"],
    ["exemplo.com:8080", "dominio-com-porta-ou-ipv6"],
    ["[::1]", "dominio-com-porta-ou-ipv6"],
    ["exem plo.com", "dominio-invalido"],
    ["exemplo_.com", "dominio-caractere-invalido"],
    ["ex_emplo.com", "dominio-caractere-invalido"],
    ["-exemplo.com", "dominio-caractere-invalido"],
    ["exemplo-.com", "dominio-caractere-invalido"],
    ["exemplo..com", "dominio-caractere-invalido"],
    [`${"a".repeat(64)}.com`, "dominio-parte-comprida-demais"],
    [`${"a.".repeat(130)}com`, "dominio-comprido-demais"],
    // Um acima do teto: 3 rótulos de 63 + 1 de 62, com 3 pontos = 254.
    [
      `${"a".repeat(63)}.${"a".repeat(63)}.${"a".repeat(63)}.${"a".repeat(62)}`,
      "dominio-comprido-demais",
    ],
  ];

  for (const [entrada, codigo] of casos) {
    it(`recusa "${entrada.slice(0, 30)}"`, () => {
      assert.deepEqual(normalizarDominio(entrada), { ok: false, motivo: codigo });
    });
  }
});
