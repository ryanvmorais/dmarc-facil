/**
 * @file Nenhum cabeçalho real entra no repositório (RF-03 da spec 009): todo domínio e IP dos
 * cabeçalhos de teste é reservado para documentação.
 *
 * São duas buscas. A dos cenários é rígida: qualquer nome com ponto conta. A do código dos testes
 * só conta nome com final de domínio comum, porque ali `assert.equal` também tem ponto.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, it } from "node:test";

import { analisarCabecalho } from "../public/js/cabecalho/analise.js";
import { CENARIOS } from "./ajudas/cabecalhos.js";
import { catalogosCabecalho } from "./ajudas/textos.js";

// ---------------------------------------------------------------------------
// BUSCA
// ---------------------------------------------------------------------------

// RFC 2606 e 6761: os nomes de exemplo e os finais que nunca serão de ninguém.
const DOMINIO_RESERVADO = /(?:^|\.)(?:example\.(?:com|net|org)|example|test|invalid|localhost)$/;
// RFC 5737 e 3849: as faixas de documentação.
const IPV4_RESERVADO = /^(?:192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/;
const IPV6_RESERVADO = /^2001:0?db8:/;

// Finais de domínio que um cabeçalho de verdade traria. O `pt` fica de fora porque, no código dos
// testes, é a chave do catálogo em português.
const FINAIS_COMUNS = new Set(
  "app br co com dev edu email eu gov info io me net org site uk us xyz".split(" "),
);

/**
 * @param {string} texto - Um cabeçalho, ou o código de um teste.
 * @returns {string[]} Os IPs fora das faixas de documentação.
 */
const ipsReais = (texto) => [
  ...(texto.match(/(?<![\w.])\d{1,3}(?:\.\d{1,3}){3}(?![\w.])/g) ?? []).filter(
    (ip) => !IPV4_RESERVADO.test(ip),
  ),
  // Quatro grupos ou um `::`: um horário (`12:16:49`) tem três. O prefixo `IPv6:` sai antes,
  // porque os dois pontos dele se confundem com os do endereço.
  ...(
    texto
      .replaceAll("IPv6:", "")
      .match(/(?<![\w:])[\da-f]{1,4}(?::[\da-f]{0,4}){3,7}(?![\w:])/gi) ?? []
  ).filter((ip) => !IPV6_RESERVADO.test(ip.toLowerCase())),
];

/**
 * @param {string} texto - Um cabeçalho, ou o código de um teste.
 * @returns {string[]} Os nomes com ponto que não são de documentação. Fica de fora a propriedade
 *   do `Authentication-Results` (`header.d=`).
 */
const dominiosReais = (texto) =>
  (texto.match(/(?<![\w.-])[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z][a-z\d-]+(?![\w-]|=)/gi) ?? []).filter(
    (nome) => !DOMINIO_RESERVADO.test(nome.toLowerCase()),
  );

/**
 * @param {string} nome - Um nome com ponto.
 * @returns {boolean} Se termina como um domínio comum.
 */
const temFinalComum = (nome) => FINAIS_COMUNS.has(nome.split(".").at(-1)?.toLowerCase() ?? "");

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("cabeçalhos fictícios", () => {
  for (const [nome, texto] of Object.entries(CENARIOS)) {
    it(`${nome}: só domínios e IPs de documentação`, () => {
      assert.match(texto, /@[a-z.]*example\./, "o cenário não traz domínio nenhum");
      assert.deepEqual([...dominiosReais(texto), ...ipsReais(texto)], []);
    });
  }

  for (const [idioma, { exemplo }] of Object.entries(catalogosCabecalho)) {
    it(`o exemplo da página em ${idioma}: só domínios e IPs de documentação`, () => {
      assert.match(exemplo, /@[a-z.]*example\./, "o exemplo não traz domínio nenhum");
      assert.deepEqual([...dominiosReais(exemplo), ...ipsReais(exemplo)], []);
    });
  }

  it("os dois exemplos dão os mesmos dados, fora o nome e o assunto (ADR-15)", () => {
    const [pt, en] = [catalogosCabecalho.pt, catalogosCabecalho.en].map(({ exemplo }) => {
      const analise = analisarCabecalho(exemplo);
      assert.ok(analise.ok);
      return analise;
    });
    assert.ok(pt && en);

    assert.notEqual(pt.assunto, en.assunto);
    assert.notEqual(pt.enderecos.from.nome, en.enderecos.from.nome);
    assert.deepEqual(
      {
        ...en,
        assunto: pt.assunto,
        enderecos: {
          ...en.enderecos,
          from: { ...en.enderecos.from, nome: pt.enderecos.from.nome },
        },
      },
      pt,
    );
  });

  it("o exemplo em português é o do desenho de referência", () => {
    assert.equal(catalogosCabecalho.pt.exemplo, CENARIOS.resultado);
  });

  it("o código dos testes também não traz nenhum", async () => {
    const pasta = new URL("./", import.meta.url);
    const testes = (await readdir(pasta)).filter((nome) => /^cabecalho-.*\.test\.js$/.test(nome));

    for (const esperado of [
      "campos",
      "autenticacao",
      "caminho",
      "enderecos",
      "analise",
      "apresentacao",
    ]) {
      assert.ok(testes.includes(`cabecalho-${esperado}.test.js`), `faltou ${esperado}`);
    }
    for (const nome of [...testes, "ajudas/cabecalhos.js"]) {
      const codigo = await readFile(new URL(nome, pasta), "utf8");

      assert.deepEqual(
        [...dominiosReais(codigo).filter(temFinalComum), ...ipsReais(codigo)],
        [],
        nome,
      );
    }
  });
});

describe("a busca acusa o que é real", () => {
  // Os nomes se montam aqui em pedaços, para o teste não escrever um domínio de terceiro.
  const real = ["empresa", "com", "br"].join(".");

  for (const [rotulo, texto] of /** @type {Array<[string, string]>} */ ([
    ["endereço", `From: ana@${real}`],
    ["servidor", `Received: from mail.${real} by mx.example.org`],
    ["propriedade", `Authentication-Results: mx.example.org; dkim=pass header.d=${real}`],
    ["sufixo parecido", `From: ana@not${"example"}.com`],
  ])) {
    it(`domínio em ${rotulo}`, () => {
      assert.equal(dominiosReais(texto).length, 1);
      assert.ok(dominiosReais(texto).every(temFinalComum));
    });
  }

  it("IP fora das faixas, nas duas versões", () => {
    assert.deepEqual(ipsReais(`[${[8, 8, 4, 4].join(".")}]`), ["8.8.4.4"]);
    assert.deepEqual(ipsReais(`[IPv6:${["2620", "fe", "", "fe"].join(":")}]`), ["2620:fe::fe"]);
  });

  it("e deixa passar horário, propriedade e nome reservado", () => {
    const texto =
      "by mx.example.org; Sat, 12 Dec 2026 12:16:49 +0000 header.d=example.com 2001:db8::1";

    assert.deepEqual([...dominiosReais(texto), ...ipsReais(texto)], []);
  });
});
