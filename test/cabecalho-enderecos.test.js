/**
 * @file Testes dos endereços do remetente: nome e endereço, os textos codificados da RFC 2047 e a
 * relação entre os domínios (RF-04, RF-08 e RF-10 da spec 009, ADR-11).
 *
 * Os pares de domínios que enganam estão por extenso: é neles que uma comparação descuidada diria
 * "mesmo domínio" de dois donos diferentes.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CAMPOS_DE_ENDERECO,
  decodificar,
  lerEnderecos,
  RELACOES,
  SITUACOES,
} from "../public/js/cabecalho/enderecos.js";

/** @typedef {import("../public/js/cabecalho/enderecos.js").Endereco} Endereco */

/**
 * @param {...string} valores - O valor de cada `From`.
 * @returns {Endereco} O que o campo diz.
 */
const lerFrom = (...valores) => lerEnderecos({ from: valores, replyTo: [], returnPath: [] }).from;

/**
 * @param {string} valor - O valor do `From`.
 * @returns {[string | null, string | undefined]} O nome e o endereço, que tem de ser um só.
 */
const nomeEEndereco = (valor) => {
  const { situacao, nome, enderecos } = lerFrom(valor);
  assert.equal(situacao, "um", valor);
  assert.equal(enderecos.length, 1, valor);
  return [nome, enderecos[0]];
};

/**
 * @param {string} dominio - O domínio do `Reply-To`.
 * @param {string} doRemetente - O do `From`.
 * @returns {Endereco["relacao"]} A relação entre os dois.
 */
const relacaoEntre = (dominio, doRemetente) =>
  lerEnderecos({ from: [`a@${doRemetente}`], replyTo: [`a@${dominio}`], returnPath: [] }).replyTo
    .relacao;

// ---------------------------------------------------------------------------
// NOME E ENDEREÇO
// ---------------------------------------------------------------------------

describe("lerEnderecos: nome e endereço", () => {
  it("o que sai de um campo com um endereço, por inteiro", () => {
    assert.deepEqual(lerFrom('"Loja Exemplo" <Avisos@Example.com>'), {
      situacao: "um",
      vezes: 1,
      nome: "Loja Exemplo",
      enderecos: ["Avisos@Example.com"],
      dominio: "example.com",
      relacao: null,
    });
  });

  /** @type {Array<[string, string, string | null, string]>} */
  const casos = [
    ["nome com aspas", '"Loja Exemplo" <a@example.com>', "Loja Exemplo", "a@example.com"],
    ["nome sem aspas", "Loja Exemplo <a@example.com>", "Loja Exemplo", "a@example.com"],
    ["nome colado no endereço", "Loja<a@example.com>", "Loja", "a@example.com"],
    ["aspas escapadas no nome", '"Ana \\"Nina\\"" <a@example.com>', 'Ana "Nina"', "a@example.com"],
    ["vírgula entre aspas", '"Silva, Ana" <a@example.com>', "Silva, Ana", "a@example.com"],
    ["vírgula sem aspas", "Silva, Ana <a@example.com>", "Silva, Ana", "a@example.com"],
    [
      "duas vírgulas sem aspas",
      "Silva, Ana, Dra. <a@example.com>",
      "Silva, Ana, Dra.",
      "a@example.com",
    ],
    ["comentário no nome", "Loja (Oficial) <a@example.com>", "Loja (Oficial)", "a@example.com"],
    ["sem nome", "<a@example.com>", null, "a@example.com"],
    ["nome vazio", '"" <a@example.com>', null, "a@example.com"],
    ["endereço solto", "a@example.com", null, "a@example.com"],
    ["nome na forma antiga", "a@example.com (Ana Silva)", "Ana Silva", "a@example.com"],
    ["comentário depois", "Ana <a@example.com> (casa)", "Ana", "a@example.com"],
    ["espaço dentro dos sinais", "Ana < a@example.com >", "Ana", "a@example.com"],
    ["vírgula sobrando no fim", "Ana <a@example.com>,", "Ana", "a@example.com"],
    ["vírgula sobrando no começo", ", a@example.com", null, "a@example.com"],
    ["IP no lugar do domínio", "<a@[IPv6:2001:db8::1]>", null, "a@[IPv6:2001:db8::1]"],
    ["sinais comuns antes do @", "a.b+c=d_e@example.com", null, "a.b+c=d_e@example.com"],
  ];
  for (const [rotulo, valor, nome, endereco] of casos) {
    it(rotulo, () => {
      assert.deepEqual(nomeEEndereco(valor), [nome, endereco]);
    });
  }

  it("um endereço escrito no nome é só o nome", () => {
    for (const valor of [
      '"avisos@example.com" <a@outro.test>',
      "avisos@example.com <a@outro.test>",
    ]) {
      const { nome, enderecos, dominio } = lerFrom(valor);

      assert.deepEqual(
        [nome, enderecos, dominio],
        ["avisos@example.com", ["a@outro.test"], "outro.test"],
      );
    }
  });

  it("aspas antes do @: continuam à vista, e o domínio é o de fora delas", () => {
    const { enderecos, dominio } = lerFrom('"avisos@example.com \\" x"@outro.test');

    assert.deepEqual(
      [enderecos, dominio],
      [['"avisos@example.com \\" x"@outro.test'], "outro.test"],
    );
  });

  it("o nome só sai no From", () => {
    const { replyTo, returnPath } = lerEnderecos({
      from: [],
      replyTo: ["Ana <a@example.com>"],
      returnPath: ["Ana <a@example.com>"],
    });

    assert.deepEqual([replyTo.situacao, replyTo.nome], ["um", null]);
    assert.deepEqual([returnPath.situacao, returnPath.nome], ["um", null]);
  });
});

// ---------------------------------------------------------------------------
// CAMPO SEM UM ENDEREÇO SÓ
// ---------------------------------------------------------------------------

describe("lerEnderecos: campo sem um endereço só", () => {
  const NADA = { nome: null, enderecos: [], dominio: null, relacao: null };

  it("ausente, nos três", () => {
    const lidos = lerEnderecos({ from: [], replyTo: [], returnPath: [] });

    assert.deepEqual(Object.keys(lidos), ["from", "replyTo", "returnPath"]);
    for (const lido of Object.values(lidos)) {
      assert.deepEqual(lido, { situacao: "ausente", vezes: 0, ...NADA });
    }
  });

  it("repetido: nenhum dos dois é escolhido, mesmo iguais", () => {
    assert.deepEqual(lerFrom("a@example.com", "a@example.com"), {
      situacao: "repetido",
      vezes: 2,
      ...NADA,
    });
  });

  it("mais de um endereço: todos, na ordem, sem nome e sem domínio para comparar", () => {
    for (const valor of [
      "Ana <a@example.com>, b@example.net",
      "a@example.com, Bia <b@example.net>",
      "a@example.com; b@example.net",
      "<a@example.com> <b@example.net>",
    ]) {
      assert.deepEqual(
        lerFrom(valor),
        { situacao: "varios", vezes: 1, ...NADA, enderecos: ["a@example.com", "b@example.net"] },
        valor,
      );
    }
  });

  it("vazio só existe no Return-Path", () => {
    const vazio = ["<>"];
    const { from, replyTo, returnPath } = lerEnderecos({
      from: vazio,
      replyTo: vazio,
      returnPath: vazio,
    });

    assert.deepEqual(returnPath, { situacao: "vazio", vezes: 1, ...NADA });
    assert.deepEqual([from.situacao, replyTo.situacao], ["ilegivel", "ilegivel"]);
    assert.equal(
      lerEnderecos({ from: [], replyTo: [], returnPath: ["< >"] }).returnPath.situacao,
      "vazio",
    );
  });

  /** @type {Array<[string, string]>} */
  const ilegiveis = [
    ["nada escrito", ""],
    ["só um nome", "MAILER-DAEMON"],
    ["só um nome entre os sinais", "<MAILER-DAEMON>"],
    ["só um nome com vírgula", "Silva, Ana"],
    ["nada antes do @", "@example.com"],
    ["nada depois do @", "a@"],
    ["dois @", "a@example.com@outro.test"],
    ["dois @ entre os sinais", "<a@example.com@outro.test>"],
    ["sinal que não fecha", "Ana <a@example.com"],
    ["sinal que não abre", "a@example.com>"],
    ["sinal dobrado", "<<a@example.com>>"],
    ["sinal que abre no lugar do que fecha", "<a@example.com<"],
    ["sinal que não fecha depois de um endereço", "a@example.com, <b@outro.test"],
    ["vírgula no lugar do sinal que fecha", "<a@example.com,"],
    ["aspas que não fecham", 'a@example.com, "Ana <b@outro.test>'],
    ["comentário que não fecha", "a@example.com (Ana, b@outro.test"],
    ["palavra depois do endereço", "a@example.com Ana"],
    ["palavra depois dos sinais", "<a@example.com> Ana"],
    ["palavra depois do endereço com aspas", '"a"@example.com Ana'],
    ["nome solto depois de um endereço", "a@example.com, Ana,"],
    ["endereço e palavra antes de outro", "a@example.com Ana, <b@outro.test>"],
    ["nome solto antes de um endereço solto", "Ana, b@outro.test"],
    ["nome solto antes de dois endereços", "Ana, a@example.com, b@outro.test"],
    ["rota antiga", "<@example.com:a@outro.test>"],
    ["dois endereços entre os sinais", "<a@example.com,b@outro.test>"],
    ["espaço no endereço", "<a @example.com>"],
    ["aspas e @ separados", '"a" @example.com'],
    ["aspas sem o @", '"a"example.com'],
    ["aspas sem o domínio", '"a"@'],
    ["grupo", "Loja: a@example.com;"],
    ["colchete sem fim no domínio", "a@[192.0.2.1"],
  ];
  for (const [rotulo, valor] of ilegiveis) {
    it(`ilegível: ${rotulo}`, () => {
      assert.deepEqual(lerFrom(valor), { situacao: "ilegivel", vezes: 1, ...NADA });
    });
  }
});

// ---------------------------------------------------------------------------
// TEXTO CODIFICADO
// ---------------------------------------------------------------------------

describe("decodificar", () => {
  /** @type {Array<[string, string, string]>} */
  const casos = [
    ["sem nada codificado", "Aviso: 1=2?", "Aviso: 1=2?"],
    ["Q", "=?UTF-8?Q?Confirme_o_endere=C3=A7o?=", "Confirme o endereço"],
    ["B", "=?UTF-8?B?T2zDoQ==?=", "Olá"],
    ["tipo e conjunto em minúsculas", "=?utf-8?q?a=c3=a7?= =?utf-8?b?T2zDoQ==?=", "açOlá"],
    ["outro conjunto", "=?ISO-8859-1?Q?Ol=E1?=", "Olá"],
    ["conjunto de mais de um byte", "=?Shift_JIS?B?g2WDWINn?=", "テスト"],
    ["idioma depois do conjunto", "=?UTF-8*pt?Q?Ol=C3=A1?=", "Olá"],
    ["sublinhado codificado", "=?UTF-8?Q?a=5Fb_c?=", "a_b c"],
    ["texto em volta", "Re: =?UTF-8?Q?Ol=C3=A1?= (2)", "Re: Olá (2)"],
    ["espaço solto dentro do trecho", "=?UTF-8?Q?Sua fatura?=", "Sua fatura"],
    ["trecho vazio", "=?UTF-8?Q??=", ""],
    ["o espaço entre dois trechos some", "=?UTF-8?Q?a?=   =?UTF-8?Q?b?=", "ab"],
    ["e some entre conjuntos diferentes", "=?UTF-8?Q?=C3=A1?= =?ISO-8859-1?Q?=E1?=", "áá"],
    ["texto entre dois trechos fica", "=?UTF-8?Q?a?= e =?UTF-8?Q?b?=", "a e b"],
    ["caractere partido entre dois trechos", "=?UTF-8?Q?=C3?= =?UTF-8?Q?=A1?=", "á"],
    ["partido entre as duas codificações", "=?UTF-8?B?ww==?= =?utf-8?Q?=A1?=", "á"],
  ];
  for (const [rotulo, texto, esperado] of casos) {
    it(rotulo, () => {
      assert.equal(decodificar(texto), esperado);
    });
  }

  /** @type {Array<[string, string]>} */
  const originais = [
    ["conjunto desconhecido", "=?x-inventado?Q?Ol=E1?="],
    ["bytes que não são do conjunto", "=?UTF-8?Q?Ol=E1?="],
    ["base64 malformado", "=?UTF-8?B?a?="],
    ["igual sem os dois algarismos", "=?UTF-8?Q?a=C3=Zb?="],
    ["igual no fim", "=?UTF-8?Q?a=?="],
    ["caractere fora do ASCII no Q", "=?ISO-8859-1?Q?10_€?="],
    ["tipo desconhecido", "=?UTF-8?X?a?="],
    ["sem o fim", "=?UTF-8?Q?abc"],
    ["dois trechos em que um não se lê", "=?UTF-8?Q?=E1?= =?UTF-8?Q?b?="],
  ];
  for (const [rotulo, texto] of originais) {
    it(`fica o original: ${rotulo}`, () => {
      assert.equal(decodificar(texto), texto);
      // E não leva junto o que está em volta.
      assert.equal(decodificar(`=?UTF-8?Q?=C3=A1?= x ${texto} y`), `á x ${texto} y`);
    });
  }
});

describe("lerEnderecos: nome codificado", () => {
  it("decodificado com e sem aspas, e na forma antiga", () => {
    for (const valor of [
      "=?UTF-8?Q?Jos=C3=A9?= <a@example.com>",
      '"=?UTF-8?Q?Jos=C3=A9?=" <a@example.com>',
      "a@example.com (=?UTF-8?Q?Jos=C3=A9?=)",
    ]) {
      assert.deepEqual(nomeEEndereco(valor), ["José", "a@example.com"]);
    }
  });

  it("com vírgula e parênteses sem codificar, como alguns programas escrevem", () => {
    assert.deepEqual(nomeEEndereco("=?UTF-8?Q?Silva,_Jos=C3=A9?= <a@example.com>"), [
      "Silva, José",
      "a@example.com",
    ]);
    assert.equal(nomeEEndereco("=?UTF-8?Q?Jos=C3=A9_(casa)?= <a@example.com>")[0], "José (casa)");
  });

  it("um <endereço> dentro do nome codificado não vira endereço", () => {
    // `avisos@example.test <avisos@example.test>`, nas duas codificações.
    const emQ = "=?UTF-8?Q?avisos=40example.test_=3Cavisos=40example.test=3E?=";
    const emB = `=?UTF-8?B?${btoa("avisos@example.test <avisos@example.test>")}?=`;

    for (const codificado of [emQ, emB]) {
      const { nome, enderecos, dominio } = lerFrom(`${codificado} <a@outro.test>`);

      assert.equal(nome, "avisos@example.test <avisos@example.test>");
      assert.deepEqual([enderecos, dominio], [["a@outro.test"], "outro.test"]);
      // Sem um endereço de verdade ao lado, não há endereço nenhum.
      assert.equal(lerFrom(codificado).situacao, "ilegivel");
    }
  });

  it("um endereço codificado entre os sinais não é decodificado", () => {
    assert.equal(lerFrom("<=?UTF-8?Q?a=40example.test?=>").situacao, "ilegivel");
  });
});

// ---------------------------------------------------------------------------
// RELAÇÃO ENTRE OS DOMÍNIOS
// ---------------------------------------------------------------------------

describe("lerEnderecos: relação com o domínio do remetente", () => {
  /** @type {Array<[string, string, string, Endereco["relacao"]]>} */
  const casos = [
    ["igual", "example.com", "example.com", "mesmo"],
    ["maiúsculas", "Example.COM", "example.com", "mesmo"],
    ["ponto no fim", "example.com.", "example.com", "mesmo"],
    ["com acento e em ASCII", "bücher.test", "xn--bcher-kva.test", "mesmo"],
    ["dentro do remetente", "news.example.com", "example.com", "subdominio"],
    ["o remetente dentro dele", "example.com", "news.example.com", "subdominio"],
    ["dois níveis abaixo", "a.b.example.com", "example.com", "subdominio"],
    ["subdomínio com acento", "a.xn--bcher-kva.test", "BÜCHER.test", "subdominio"],
    ["termina igual, sem o ponto", "notexample.test", "example.test", "diferente"],
    ["o mesmo, do outro lado", "example.test", "notexample.test", "diferente"],
    ["começa igual", "example.test.outro.test", "example.test", "diferente"],
    ["irmãos", "a.example.com", "b.example.com", "diferente"],
    ["só o sufixo em comum", "loja.com.test", "banco.com.test", "diferente"],
    ["outro final", "example.net", "example.com", "diferente"],
    ["letra parecida de outro alfabeto", "ex\u{430}mple.test", "example.test", "diferente"],
  ];
  for (const [rotulo, dominio, doRemetente, esperada] of casos) {
    it(`${rotulo}: ${esperada}`, () => {
      assert.equal(relacaoEntre(dominio, doRemetente), esperada);
    });
  }

  // O `normalizarDominio` leria quase todos como `example.test`.
  /** @type {Array<[string, string]>} */
  const invalidos = [
    ["barra", "example.test/outro.test"],
    ["interrogação", "example.test?outro.test"],
    ["cerquilha", "example.test#outro.test"],
    ["porcentagem", "ex%61mple.test"],
    ["hífen invisível", "exam\u{ad}ple.test"],
    ["espaço de largura zero", "exam\u{200b}ple.test"],
    ["ponto ideográfico", "example\u{3002}test"],
    ["sublinhado", "a_b.example.test"],
    ["sem ponto", "localhost"],
    ["IP", "192.0.2.1"],
    ["IP entre colchetes", "[192.0.2.1]"],
    ["dois pontos seguidos", "example..test"],
  ];
  for (const [rotulo, dominio] of invalidos) {
    it(`não se compara: ${rotulo}`, () => {
      const { replyTo } = lerEnderecos({
        from: ["a@example.test"],
        replyTo: [`a@${dominio}`],
        returnPath: [],
      });

      assert.deepEqual(
        [replyTo.situacao, replyTo.enderecos, replyTo.dominio, replyTo.relacao],
        ["um", [`a@${dominio}`], null, null],
      );
      // Nem quando o domínio estranho é o do remetente.
      assert.equal(relacaoEntre("example.test", dominio), null);
    });
  }

  it("o Return-Path também é comparado", () => {
    const { returnPath } = lerEnderecos({
      from: ["a@example.com"],
      replyTo: ["a@example.com"],
      returnPath: ["<a@retorno.example.com>"],
    });

    assert.equal(returnPath.relacao, "subdominio");
  });

  it("sem um remetente para comparar, não há relação", () => {
    for (const from of [
      [],
      ["a@example.com", "a@example.com"],
      ["a@example.com, b@example.com"],
      ["x"],
    ]) {
      const { replyTo, returnPath } = lerEnderecos({
        from,
        replyTo: ["a@example.com"],
        returnPath: ["<a@example.com>"],
      });

      assert.deepEqual([replyTo.relacao, returnPath.relacao], [null, null]);
      assert.deepEqual([replyTo.dominio, returnPath.dominio], ["example.com", "example.com"]);
    }
  });
});

describe("códigos exportados", () => {
  it("são os da spec", () => {
    assert.deepEqual([...CAMPOS_DE_ENDERECO], ["from", "replyTo", "returnPath"]);
    assert.deepEqual([...SITUACOES], ["um", "ausente", "repetido", "varios", "vazio", "ilegivel"]);
    assert.deepEqual([...RELACOES], ["mesmo", "subdominio", "diferente"]);
  });
});
