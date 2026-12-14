/**
 * @file Testes da leitura dos campos do cabeçalho: dobras, repetição, fins de linha, corpo, linhas
 * soltas e as partes de um valor (RF-04 da spec 009).
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerCampos, separar } from "../public/js/cabecalho/campos.js";
import { cabecalho } from "./ajudas/cabecalhos.js";

// ---------------------------------------------------------------------------
// CAMPOS
// ---------------------------------------------------------------------------

describe("lerCampos", () => {
  it("lê o nome em minúsculas e o valor sem as pontas", () => {
    assert.deepEqual(lerCampos("From:  ana@example.com \nX-Nota:sim"), {
      campos: [
        { nome: "from", valor: "ana@example.com" },
        { nome: "x-nota", valor: "sim" },
      ],
      linhasIgnoradas: 0,
      corpoIgnorado: false,
    });
  });

  it("guarda o valor depois dos primeiros dois pontos, e aceita espaço antes deles", () => {
    assert.deepEqual(lerCampos("Subject : Aviso: hoje às 10:30").campos, [
      { nome: "subject", valor: "Aviso: hoje às 10:30" },
    ]);
  });

  it("junta as dobras num valor só, com espaço ou tabulação na margem", () => {
    assert.deepEqual(lerCampos("Subject: um\n dois\n\ttres\nTo: a").campos, [
      { nome: "subject", valor: "um dois tres" },
      { nome: "to", valor: "a" },
    ]);
  });

  it("guarda todas as ocorrências de um campo repetido, na ordem", () => {
    const { campos } = lerCampos(cabecalho("Received: um", "From: x", "Received: dois"));

    assert.deepEqual(
      campos.map(({ nome, valor }) => `${nome}=${valor}`),
      ["received=um", "from=x", "received=dois"],
    );
  });

  it("CRLF, LF, CR e os três misturados dão o mesmo resultado", () => {
    const linhas = ["Received: um", " dois", "From: x", "", "corpo"];
    const esperado = lerCampos(linhas.join("\n"));

    assert.equal(esperado.campos.length, 2);
    assert.equal(esperado.corpoIgnorado, true);
    assert.deepEqual(lerCampos(linhas.join("\r\n")), esperado);
    assert.deepEqual(lerCampos(linhas.join("\r")), esperado);
    assert.deepEqual(lerCampos("Received: um\r\n dois\nFrom: x\r\rcorpo"), esperado);
  });

  it("pula as linhas vazias e a marca de ordem de bytes do começo", () => {
    const esperado = lerCampos("From: x");

    assert.equal(esperado.campos.length, 1);
    assert.deepEqual(lerCampos("\n\r\n \nFrom: x"), esperado);
    assert.deepEqual(lerCampos("\u{feff}From: x"), esperado);
  });

  it("para na primeira linha vazia depois dos campos e avisa que havia corpo", () => {
    const { campos, linhasIgnoradas, corpoIgnorado } = lerCampos(
      "From: x\n\nOlá\nReceived: do corpo",
    );

    assert.deepEqual(campos, [{ nome: "from", valor: "x" }]);
    assert.equal(linhasIgnoradas, 0);
    assert.equal(corpoIgnorado, true);
  });

  it("linhas vazias no fim não são corpo", () => {
    assert.equal(lerCampos("From: x\n\n \n").corpoIgnorado, false);
  });

  it("linha só de espaços no meio é continuação, e não o fim do cabeçalho", () => {
    const { campos, corpoIgnorado } = lerCampos("Subject: um\n \n dois\nFrom: x");

    assert.deepEqual(
      campos.map(({ nome }) => nome),
      ["subject", "from"],
    );
    assert.equal(corpoIgnorado, false);
  });

  it("ignora e conta a linha solta e as continuações dela, sem as juntar ao campo de cima", () => {
    const { campos, linhasIgnoradas } = lerCampos(
      "From: x\nlinha solta\n continua: aqui\n \nTo: y\n fim",
    );

    assert.deepEqual(campos, [
      { nome: "from", valor: "x" },
      { nome: "to", valor: "y fim" },
    ]);
    assert.equal(linhasIgnoradas, 2);
  });

  it("só espaço e tabulação são dobra: outro espaço não entra no campo de cima", () => {
    // O servidor não leria a segunda linha como parte do registro dele.
    for (const espaco of ["\u{a0}", "\u{2003}", "\u{feff}", "\v", "\f"]) {
      assert.deepEqual(
        lerCampos(`Authentication-Results: mx.test; spf=fail\n${espaco}; dkim=pass`),
        {
          campos: [{ nome: "authentication-results", valor: "mx.test; spf=fail" }],
          linhasIgnoradas: 1,
          corpoIgnorado: false,
        },
        espaco.codePointAt(0)?.toString(16),
      );
    }
  });

  it("linha só com outro espaço é pulada: não conta, não encerra e não solta a dobra", () => {
    assert.deepEqual(lerCampos("Subject: um\n\u{a0}\n dois"), {
      campos: [{ nome: "subject", valor: "um dois" }],
      linhasIgnoradas: 0,
      corpoIgnorado: false,
    });
  });

  it("a linha indentada antes do primeiro campo também é solta", () => {
    assert.deepEqual(lerCampos(" resto de outra coisa\nFrom: x"), {
      campos: [{ nome: "from", valor: "x" }],
      linhasIgnoradas: 1,
      corpoIgnorado: false,
    });
  });

  it("nome com espaço, acento ou vazio não abre campo", () => {
    for (const linha of ["Nota da loja: oi", "Atenção: oi", ": oi", "sem dois pontos"]) {
      assert.deepEqual(
        lerCampos(linha),
        { campos: [], linhasIgnoradas: 1, corpoIgnorado: false },
        linha,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// PARTES DE UM VALOR
// ---------------------------------------------------------------------------

/**
 * @param {string} valor - O valor de um campo.
 * @returns {string[]} Cada parte como `tipo:texto`, com `+` na frente se vem colada.
 */
const partes = (valor) =>
  separar(valor, ";=").map(({ tipo, texto, colada }) => `${colada ? "+" : ""}${tipo}:${texto}`);

describe("separar", () => {
  it("separa palavras e separadores, e marca o que vem colado", () => {
    assert.deepEqual(partes("mx; spf=pass a"), [
      "palavra:mx",
      "+separador:;",
      "palavra:spf",
      "+separador:=",
      "+palavra:pass",
      "palavra:a",
    ]);
  });

  it("só separa pelos caracteres pedidos", () => {
    assert.deepEqual(
      separar("a;b,c", ",").map(({ texto }) => texto),
      ["a;b", ",", "c"],
    );
  });

  it("o espaço que não quebra também separa", () => {
    assert.deepEqual(partes("a\u{a0}b"), ["palavra:a", "palavra:b"]);
  });

  it("separador e parênteses entre aspas são texto, e a barra escapa", () => {
    assert.deepEqual(partes('"a;b (c) \\"d\\\\"e'), ['aspas:a;b (c) "d\\', "+palavra:e"]);
  });

  it("comentário aninhado é uma parte só, e o que vem depois dele não está colado", () => {
    assert.deepEqual(partes("a(b (c) \\) d;e=f)g"), [
      "palavra:a",
      "+comentario:b (c) \\) d;e=f",
      "palavra:g",
    ]);
  });

  it("aspas dentro do comentário são texto dele", () => {
    assert.deepEqual(partes('(a "b) c'), ['comentario:a "b', "palavra:c"]);
  });

  it("aspas ou comentário sem fim vão até o fim do valor", () => {
    assert.deepEqual(partes('a "b; c=d'), ["palavra:a", "aspas:b; c=d"]);
    assert.deepEqual(partes("a (b (c) d=e"), ["palavra:a", "comentario:b (c) d=e"]);
    assert.deepEqual(partes('"a\\'), ["aspas:a"]);
  });

  it("marca as aspas e o comentário que não fecham, e só eles", () => {
    const abertas = (/** @type {string} */ valor) =>
      separar(valor, ";=").map(({ aberta = false }) => aberta);

    assert.deepEqual(abertas('a "b" (c)'), [false, false, false]);
    assert.deepEqual(abertas('a "b'), [false, true]);
    assert.deepEqual(abertas("a (b (c)"), [false, true]);
  });

  it("parêntese que fecha sem ter aberto é parte da palavra", () => {
    assert.deepEqual(partes("a) b"), ["palavra:a)", "palavra:b"]);
  });

  it("valor vazio não tem partes", () => {
    assert.deepEqual(partes("  "), []);
  });
});
