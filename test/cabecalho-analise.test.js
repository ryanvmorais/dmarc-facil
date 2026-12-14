/**
 * @file Testes de `analisarCabecalho`: o limite, o que não é cabeçalho, a reunião dos registros e a
 * entrada montada para travar a página (RF-02 e RF-10 da spec 009, ADR-6).
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarCabecalho, LIMITE_CARACTERES, MOTIVOS } from "../public/js/cabecalho/analise.js";
import { apresentarCabecalho } from "../public/js/cabecalho/apresentacao.js";
import { textos } from "../public/js/cabecalho/textos/pt.js";
import { autenticado, cabecalho, CENARIOS } from "./ajudas/cabecalhos.js";

/**
 * @param {string} texto - O texto colado.
 * @returns {import("../public/js/cabecalho/analise.js").Analise} A análise, que tem de dar certo.
 */
const analisar = (texto) => {
  const analise = analisarCabecalho(texto);
  assert.ok(analise.ok, "o texto foi recusado");
  return analise;
};

// ---------------------------------------------------------------------------
// RECUSAS
// ---------------------------------------------------------------------------

describe("analisarCabecalho: recusas", () => {
  it("o limite é 1 MB: no valor exato passa, um acima é recusado com o tamanho", () => {
    const comeco = "From: x\nX-Nota: ";
    const noLimite = comeco + "a".repeat(1_048_576 - comeco.length);

    assert.equal(LIMITE_CARACTERES, 1_048_576);
    assert.equal(noLimite.length, 1_048_576);
    assert.equal(analisarCabecalho(noLimite).ok, true);
    assert.deepEqual(analisarCabecalho(`${noLimite}a`), {
      ok: false,
      motivo: "grande-demais",
      valor: 1_048_577,
    });
  });

  it("o tamanho é conferido antes de qualquer leitura", () => {
    // Só espaços seria "vazio"; acima do limite, nem isso é olhado.
    assert.deepEqual(analisarCabecalho(" ".repeat(1_048_577)), {
      ok: false,
      motivo: "grande-demais",
      valor: 1_048_577,
    });
  });

  it("vazio ou só com espaços", () => {
    for (const texto of ["", "  \n\t\r\n "]) {
      assert.deepEqual(analisarCabecalho(texto), { ok: false, motivo: "vazio" });
    }
  });

  it("texto que não é cabeçalho", () => {
    for (const texto of [
      "Oi! Recebi este e-mail da loja pedindo para confirmar o endereço. Será que é deles?",
      "Aviso: a entrega atrasou.\n\nObrigado",
      "https://example.com/pedido",
      "To: ana@example.com\nSubject: oi",
    ]) {
      assert.deepEqual(analisarCabecalho(texto), { ok: false, motivo: "nao-reconhecido" }, texto);
    }
  });

  it("um campo que a página mostra basta para reconhecer o cabeçalho", () => {
    for (const nome of ["Authentication-Results", "Received", "From", "Reply-To", "Return-Path"]) {
      assert.equal(analisarCabecalho(`${nome}: x`).ok, true, nome);
    }
  });

  it("a lista de motivos é a dos que saem daqui", () => {
    assert.deepEqual([...MOTIVOS], ["vazio", "grande-demais", "nao-reconhecido"]);
  });
});

// ---------------------------------------------------------------------------
// REUNIÃO
// ---------------------------------------------------------------------------

describe("analisarCabecalho: o que reúne", () => {
  it("todos os Authentication-Results, de cima para baixo, e só eles", () => {
    const { registros } = analisar(
      cabecalho(
        "AUTHENTICATION-RESULTS: um.test; spf=pass",
        "ARC-Authentication-Results: i=1; arc.test; spf=fail",
        "X-Authentication-Results: x.test; spf=fail",
        "Authentication-Results: dois.test;\n spf=none",
      ),
    );

    assert.deepEqual(
      registros.map(({ servidor, metodos }) => [servidor, metodos.spf[0]?.codigo]),
      [
        ["um.test", "pass"],
        ["dois.test", "none"],
      ],
    );
  });

  it("um Authentication-Results no corpo não conta", () => {
    const texto = `${autenticado("mx.test; spf=fail")}\n\nAuthentication-Results: mx.test; spf=pass`;

    assert.equal(analisar(texto).registros.length, 1);
    assert.equal(analisar(texto).corpoIgnorado, true);
  });

  it("as linhas ignoradas e o corpo", () => {
    const { linhasIgnoradas, corpoIgnorado, registros } = analisar(CENARIOS.passou);

    assert.deepEqual([linhasIgnoradas, corpoIgnorado, registros.length], [2, true, 2]);
  });

  it("cabeçalho sem nenhum registro e sem nenhuma etapa", () => {
    const { registros, etapas } = analisar(CENARIOS.semRegistro);

    assert.deepEqual([registros, etapas], [[], []]);
  });

  it("todos os Received, do primeiro servidor ao último, e só eles", () => {
    const { etapas } = analisar(
      cabecalho(
        "RECEIVED: by tres.test",
        "X-Received: by x.test",
        "Received: from um.test\n by dois.test",
        "Received: by um.test",
        "",
        "Received: by corpo.test",
      ),
    );

    assert.deepEqual(
      etapas.map(({ por }) => por),
      ["um.test", "dois.test", "tres.test"],
    );
  });

  it("o trecho cheio parte do primeiro registro, e não de outro", () => {
    const { etapas } = analisar(
      cabecalho(
        "Received: by mx.test",
        "Authentication-Results: mx.test; spf=pass",
        "Received: by relay.test",
        "Authentication-Results: relay.test; spf=pass",
      ),
    );

    assert.deepEqual(
      etapas.map(({ por, desdeORegistro }) => [por, desdeORegistro]),
      [
        ["relay.test", false],
        ["mx.test", true],
      ],
    );
  });
});

// ---------------------------------------------------------------------------
// ENTRADA HOSTIL
// ---------------------------------------------------------------------------

describe("analisarCabecalho: texto montado para ser lento", () => {
  /**
   * @param {string} comeco - O começo do texto.
   * @param {string} pedaco - O que se repete até o limite.
   * @returns {string} Um texto perto do limite de tamanho. O campo do fim garante que ele seja
   *   reconhecido, e que a leitura tenha passado por tudo.
   */
  const encher = (comeco, pedaco) => {
    const fim = "\nFrom: x";
    const espaco = LIMITE_CARACTERES - comeco.length - fim.length;
    return comeco + pedaco.repeat(Math.floor(espaco / pedaco.length)) + fim;
  };

  const RESULTADO = "Authentication-Results: mx.test; spf=pass ";
  /** @type {Array<[string, string, string]>} Rótulo, começo e o que se repete. */
  const casos = [
    ["campos", "From: x\n", "a:\n"],
    ["registros", "", "Authentication-Results:a;spf=pass\n"],
    ["dobras", "Authentication-Results: mx.test;", "\n a"],
    ["dobras vazias", "From: x", "\n "],
    ["linhas soltas", "From: x\n", "a\n"],
    ["linhas vazias antes do primeiro campo", "", "\n"],
    ["uma linha só, sem dois pontos", "From: x\n", "a"],
    ["comentários aninhados sem fim", RESULTADO, "("],
    ["comentários que abrem e fecham", RESULTADO, "()"],
    ["aspas abertas", RESULTADO, '"'],
    ["barras dentro de aspas", `${RESULTADO}"`, "\\"],
    ["chave em pedaços ligados por barra", RESULTADO, "a/ "],
    ["chave em pedaços ligados por ponto", RESULTADO, ". "],
    ["sinais de igual", RESULTADO, "="],
    ["pares", RESULTADO, "a=b "],
    ["seções", RESULTADO, ";"],
    ["assinaturas", "Authentication-Results: mx.test;", "dkim=fail header.d=a.test;"],
    ["resultados desconhecidos", "Authentication-Results: mx.test;", "spf=x;"],
    ["um nome de servidor só", "Authentication-Results: ", "a"],
    ["caracteres invisíveis no nome", "Authentication-Results: ", "\u{200b}"],
    ["etapas curtas", "", "Received:a\n"],
    ["etapas que nunca são do servidor", `${RESULTADO}\n`, "Received:by a.mx.tes\n"],
    ["etapas com data malformada", "", "Received:by a;1 Jan 26 1:1 X\n"],
    ["etapas com data certa", "", "Received:by a;1 Jan 26 1:1 Z\n"],
    ["um horário de palavras", "Received: by a.test; ", "a "],
    ["ponto e vírgula numa etapa só", "Received: by a.test", ";"],
    ["palavras antes do by", "Received: from a", " b"],
    ["comentários numa etapa", "Received: from a ", "(a)"],
    ["pedaços com cara de IP", "Received: from a (", "1:1 "],
    ["colchetes abertos", "Received: from a (", "["],
    ["colchetes fechados", "Received: from a (", "[]"],
    ["HELO repetido", "Received: from a (", "helo "],
  ];

  for (const [rotulo, comeco, pedaco] of casos) {
    it(`${rotulo}: lê e apresenta em menos de um segundo`, () => {
      const texto = encher(comeco, pedaco);
      assert.ok(texto.length > LIMITE_CARACTERES - 100);

      // Vale a melhor de três: com a suíte em paralelo, uma medida sozinha conta também a carga da
      // máquina. Uma leitura que deixasse de ser linear passaria do limite nas três.
      let melhor = Infinity;
      for (let vez = 0; vez < 3 && melhor >= 1000; vez += 1) {
        const inicio = performance.now();
        apresentarCabecalho(textos, analisar(texto));
        melhor = Math.min(melhor, performance.now() - inicio);
      }

      assert.ok(melhor < 1000, `${Math.round(melhor)} ms`);
    });
  }

  it("nenhum corte do texto faz a leitura lançar", () => {
    // Cada posição corta um valor no meio: comentário sem fim, aspas abertas, par sem valor.
    const texto = `${autenticado(
      'mx.test (a (b)) 1; dkim (x) / 1 = "pa\\ss" header.d = "a"@b.test; spf= ; none',
    )}\nReceived: from a.test (HELO b [192.0.2.1]) by c.test (d; "e") id 1;\n Sat, 12 Dec 2026 12:16:49 +0000 (UTC)`;
    for (let fim = 0; fim <= texto.length; fim += 1) {
      const analise = analisarCabecalho(texto.slice(0, fim));
      if (analise.ok) {
        assert.ok(apresentarCabecalho(textos, analise).frase.length > 0);
      }
    }
  });
});
