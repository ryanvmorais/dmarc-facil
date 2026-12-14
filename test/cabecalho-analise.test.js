/**
 * @file Testes de `analisarCabecalho`: o limite, o que não é cabeçalho, a reunião do que se leu, o
 * resumo do Gmail acima do cabeçalho e a entrada montada para travar a página (RF-02, RF-04 e RF-10
 * da spec 009, ADR-6).
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarCabecalho, LIMITE_CARACTERES, MOTIVOS } from "../public/js/cabecalho/analise.js";
import { apresentarCabecalho } from "../public/js/cabecalho/apresentacao.js";
import { textos } from "../public/js/cabecalho/textos/pt.js";
import { autenticado, cabecalho, CENARIOS, RESUMO_DO_GMAIL } from "./ajudas/cabecalhos.js";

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

describe("analisarCabecalho: a mensagem e os endereços", () => {
  it("o assunto decodificado e o instante do Date", () => {
    const { assunto, instante } = analisar(CENARIOS.resultado);

    assert.equal(assunto, "Confirme o endereço de entrega");
    assert.equal(instante, Date.UTC(2026, 11, 12, 12, 14, 3));
  });

  it("sem os dois campos, vazios ou com um horário que não se lê", () => {
    for (const texto of [
      "From: x",
      "From: x\nSubject:\nDate:",
      "From: x\nSubject: =?UTF-8?Q?_?=\nDate: 31 Feb 2026 10:00:00 +0000",
      "From: x\nDate: 12 Dec 2026 10:00:00 XYZ",
    ]) {
      const { assunto, instante } = analisar(texto);

      assert.deepEqual([assunto, instante], [null, null], texto);
    }
  });

  it("repetidos: vale o de cima", () => {
    const { assunto, instante } = analisar(
      cabecalho(
        "From: x",
        "Subject: um",
        "Subject: dois",
        "Date: 1 Jan 2026 00:00:00 +0000 (UTC)",
        "Date: 2 Jan 2026 00:00:00 +0000",
      ),
    );

    assert.deepEqual([assunto, instante], ["um", Date.UTC(2026, 0, 1)]);
  });

  it("cada campo de endereço no seu lugar, e nenhum parecido", () => {
    const { enderecos } = analisar(
      cabecalho(
        "Return-Path: <retorno@example.com>",
        "X-From: x@example.com",
        "Sender: s@example.com",
        "FROM: Ana\n <de@example.com>",
        "Reply-To: para@example.com",
        "To: voce@example.com",
        "",
        "From: corpo@example.com",
      ),
    );

    assert.deepEqual(
      [enderecos.from, enderecos.replyTo, enderecos.returnPath].map((lido) => lido.enderecos),
      [["de@example.com"], ["para@example.com"], ["retorno@example.com"]],
    );
    assert.equal(enderecos.from.nome, "Ana");
  });

  it("o campo repetido é contado", () => {
    assert.deepEqual(
      [CENARIOS.incomum, CENARIOS.semRegistro].map((texto) => {
        const { replyTo } = analisar(texto).enderecos;
        return [replyTo.situacao, replyTo.vezes];
      }),
      [
        ["repetido", 2],
        ["ausente", 0],
      ],
    );
  });
});

// ---------------------------------------------------------------------------
// RESUMO DO GMAIL
// ---------------------------------------------------------------------------

describe("analisarCabecalho: a tela inteira do Gmail, com o resumo acima do cabeçalho", () => {
  for (const [idioma, resumo] of Object.entries(RESUMO_DO_GMAIL)) {
    for (const [rotulo, texto] of /** @type {const} */ ([
      ["separado por linhas vazias", resumo],
      ["sem linha vazia nenhuma", resumo.replace(/\n+/g, "\n")],
      ["com CRLF", resumo.replaceAll("\n", "\r\n")],
      ["com o valor na linha de baixo do rótulo", resumo.replaceAll("\t", "\n")],
    ])) {
      it(`${idioma}, ${rotulo}: o resultado é o do cabeçalho, e o resumo conta como ignorado`, () => {
        const { linhasIgnoradas, ...comResumo } = analisar(texto + CENARIOS.resultado);
        const { linhasIgnoradas: semResumo, ...esperado } = analisar(CENARIOS.resultado);

        assert.deepEqual(comResumo, esperado);
        assert.equal(semResumo, 0);
        assert.equal(linhasIgnoradas, texto.split(/[\r\n]+/).filter(Boolean).length);
      });
    }
  }

  it("a marca de ordem de bytes antes do resumo não atrapalha", () => {
    assert.equal(
      analisar(`\u{feff}${RESUMO_DO_GMAIL.en}${CENARIOS.resultado}`).registros.length,
      1,
    );
  });

  it("basta um dos três rótulos, e só o Authentication-Results ou só o Received abaixo", () => {
    for (const rotulo of ["SPF", "dkim", "DMARC"]) {
      for (const campo of ["Received: by mx.test", "Authentication-Results: mx.test; spf=pass"]) {
        const { enderecos } = analisar(
          `From: a@resumo.test\n${rotulo}: x\n\n${campo}\nFrom: b@c.test`,
        );

        assert.deepEqual(enderecos.from.enderecos, ["b@c.test"], `${rotulo}, ${campo}`);
      }
    }
  });

  it("só o resumo, sem o cabeçalho abaixo: nada é pulado", () => {
    assert.deepEqual(analisarCabecalho(RESUMO_DO_GMAIL.pt), {
      ok: false,
      motivo: "nao-reconhecido",
    });
    assert.deepEqual(analisar(RESUMO_DO_GMAIL.en).enderecos.from.enderecos, ["resumo@example.com"]);
  });

  it("quem envia não faz a leitura pular o que o servidor escreveu", () => {
    const servidor = "Authentication-Results: mx.test; spf=fail";
    const falso = "Authentication-Results: mx.test; spf=pass";
    for (const texto of [
      // Um campo da mensagem, abaixo do que o servidor escreveu, e um resumo falso no corpo.
      `${servidor}\nSPF: x\nFrom: a@b.test\n\n${falso}`,
      `${servidor}\nFrom: a@b.test\n\n${RESUMO_DO_GMAIL.en}${falso}`,
      `Received: by mx.test\n${servidor}\nDMARC: x\n\n${falso}`,
    ]) {
      assert.deepEqual(
        analisar(texto).registros.map(({ metodos }) => metodos.spf[0]?.codigo),
        ["fail"],
        texto,
      );
    }
  });

  it("um resumo falso no corpo não vale, nem com o cabeçalho colado em parte", () => {
    const falso = `${RESUMO_DO_GMAIL.en}Authentication-Results: mx.test; spf=pass`;
    const { registros, enderecos, corpoIgnorado } = analisar(`From: a@b.test\n\n${falso}`);

    assert.deepEqual(registros, []);
    assert.deepEqual(enderecos.from.enderecos, ["a@b.test"]);
    assert.equal(corpoIgnorado, true);
  });

  it("um rótulo na continuação de um campo não é do resumo", () => {
    const texto = "From: a@b.test\nX-Nota: um\n SPF: x\nAuthentication-Results: mx.test; spf=pass";

    assert.deepEqual(analisar(texto).enderecos.from.enderecos, ["a@b.test"]);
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
    ["rótulos do resumo do Gmail", "From: x\n", "SPF:a\n"],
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
    ["endereços soltos", "Reply-To: ", "a@b.test,"],
    ["endereços com nome", "Reply-To: ", "a <a@b.test>,"],
    ["nomes com vírgula", "Reply-To: ", "a,"],
    ["um nome de muitas palavras", "Reply-To: ", "a "],
    ["comentários entre endereços", "Reply-To: a@b.test", "(a)"],
    ["sinais que abrem", "Reply-To: ", "<"],
    ["sinais que abrem e fecham", "Reply-To: ", "<>"],
    ["um endereço só", "Reply-To: a@", "b."],
    ["arrobas", "Reply-To: ", "@"],
    ["trechos codificados", "Subject: ", "=?utf-8?q?a?="],
    ["trechos de dois conjuntos alternados", "Subject: ", "=?utf-8?q?a?==?latin1?q?a?="],
    ["trechos de conjunto desconhecido", "Subject: ", "=?a?q?a?==?b?q?a?="],
    ["trechos que não se leem", "Subject: ", "=?utf-8?b?a?="],
    ["trechos que não fecham", "Subject: ", "=?utf-8?q?"],
    ["começos de trecho", "Subject: ", "=?"],
    ["bytes codificados", "Subject: =?utf-8?q?", "=41"],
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
    )}\nReceived: from a.test (HELO b [192.0.2.1]) by c.test (d; "e") id 1;\n Sat, 12 Dec 2026 12:16:49 +0000 (UTC)\nReply-To: "a\\"b" (c) <"d e"@f.test>, g@[192.0.2.1]\nSubject: =?utf-8?q?=C3=A1?= =?utf-8?b?w6E=?=`;
    for (let fim = 0; fim <= texto.length; fim += 1) {
      const analise = analisarCabecalho(texto.slice(0, fim));
      if (analise.ok) {
        assert.ok(apresentarCabecalho(textos, analise).frase.length > 0);
      }
    }
  });
});
