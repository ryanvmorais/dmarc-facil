/**
 * @file Testes de `lerCaminho` e `somarEsperas`: quem entregou, quem recebeu, o horário, as esperas
 * e o trecho do servidor que registrou o resultado (RF-07 e RF-10 da spec 009, ADR-7 e ADR-10).
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerCaminho, SEM_ESPERA, somarEsperas } from "../public/js/cabecalho/caminho.js";

/** @typedef {import("../public/js/cabecalho/caminho.js").Etapa} Etapa */

/**
 * @param {string} valor - O valor de um `Received`.
 * @returns {Etapa} A etapa dele.
 */
const lerUma = (valor) => {
  const [etapa, ...resto] = lerCaminho([valor], null);
  assert.ok(etapa);
  assert.equal(resto.length, 0);
  return etapa;
};

/**
 * @param {string} horario - O que vem depois do `;`.
 * @returns {string | null} O instante lido, em UTC, ou ``null``.
 */
const lerHorario = (horario) => {
  const { instante } = lerUma(`from a.test by b.test; ${horario}`);
  return instante === null ? null : new Date(instante).toISOString();
};

/**
 * @param {...(string | null)} horarios - A hora de cada etapa, da primeira à última; ``null`` para
 *   a que não registrou nenhuma.
 * @returns {Etapa[]} As etapas.
 */
const comHorarios = (...horarios) =>
  lerCaminho(
    horarios
      .map((hora) => `from a.test by b.test${hora === null ? "" : `; 12 Dec 2026 ${hora}`}`)
      .reverse(),
    null,
  );

// ---------------------------------------------------------------------------
// QUEM ENTREGOU E QUEM RECEBEU
// ---------------------------------------------------------------------------

describe("lerCaminho: quem entregou, quem recebeu e o IP", () => {
  /** @type {Array<[string, string, string | null, string | null, string | null]>} */
  const casos = [
    // Rótulo, valor, de, ip, por.
    ["só os nomes", "from a.test by b.test with ESMTP id 1", "a.test", null, "b.test"],
    [
      "nome reverso e IP entre colchetes",
      "from a.test (rev.a.test [192.0.2.1]) by b.test (Postfix) with ESMTPS id 1",
      "a.test",
      "192.0.2.1",
      "b.test",
    ],
    [
      "IP solto no comentário",
      "from a.test (192.0.2.1) by b.test",
      "a.test",
      "192.0.2.1",
      "b.test",
    ],
    [
      "IP com porta, dentro e fora dos colchetes",
      "from a.test ([192.0.2.1]:4321) by b.test",
      "a.test",
      "192.0.2.1",
      "b.test",
    ],
    [
      "porta sem colchetes",
      "from a.test (192.0.2.1:25) by b.test",
      "a.test",
      "192.0.2.1",
      "b.test",
    ],
    [
      "IPv6 com prefixo",
      "from a.test ([IPv6:2001:db8:85a3::8a2e:370:7334]) by b.test",
      "a.test",
      "2001:db8:85a3::8a2e:370:7334",
      "b.test",
    ],
    [
      "IPv6 por extenso, nos dois lados",
      "from a.test (2001:db8:1:2:3:4:5:6) by b.test (2001:db8:1:2:3:4:5:7) with Microsoft SMTP",
      "a.test",
      "2001:db8:1:2:3:4:5:6",
      "b.test",
    ],
    [
      "IPv6 que termina em IPv4",
      "from a.test ([2001:db8::192.0.2.1]) by b.test",
      "a.test",
      "2001:db8::192.0.2.1",
      "b.test",
    ],
    [
      "IP depois de uma vírgula",
      "from a.test (rev.a.test,192.0.2.1) by b.test",
      "a.test",
      "192.0.2.1",
      "b.test",
    ],
    ["comentário antes do from", "(x) from a.test by b.test", "a.test", null, "b.test"],
    ["só o IP no lugar do nome", "from [192.0.2.1] by b.test", null, "192.0.2.1", "b.test"],
    [
      "IP no lugar do nome: vale o que o servidor viu",
      "from [192.0.2.1] (rev.a.test [198.51.100.2]) by b.test",
      null,
      "198.51.100.2",
      "b.test",
    ],
    [
      "nome reverso com cara de IP: vale o dos colchetes",
      "from a.test (192.0.2.1 [198.51.100.2]) by b.test",
      "a.test",
      "198.51.100.2",
      "b.test",
    ],
    [
      "nome no comentário, com HELO",
      "from unknown (HELO a.test) (192.0.2.1) by 0 with SMTP",
      "a.test",
      "192.0.2.1",
      "0",
    ],
    [
      "nome no comentário, com EHLO e o IP na frente",
      "from 192.0.2.1 (EHLO a.test) by b.test",
      "a.test",
      "192.0.2.1",
      "b.test",
    ],
    [
      "nome no comentário, com helo=",
      "from [192.0.2.1] (port=4321 helo=a.test) by b.test",
      "a.test",
      "192.0.2.1",
      "b.test",
    ],
    [
      "helo= com um IP não é nome nem o endereço visto",
      "from [192.0.2.1] (helo=[198.51.100.2]) by b.test",
      null,
      "192.0.2.1",
      "b.test",
    ],
    [
      "HELO com um IP também não",
      "from unknown (HELO 198.51.100.2) (192.0.2.1) by b.test",
      null,
      "192.0.2.1",
      "b.test",
    ],
    ["unknown não é nome", "from unknown ([192.0.2.1]) by b.test", null, "192.0.2.1", "b.test"],
    ["sem from", "by b.test (Postfix, from userid 1000) id 1", null, null, "b.test"],
    ["from só no comentário", "(from ana@a.test) by b.test (8.18) id 1", null, null, "b.test"],
    ["by com IP", "by [IPv6:2001:db8::9] with SMTP id 1", null, null, "2001:db8::9"],
    ["sem by", "from a.test (192.0.2.1)", "a.test", "192.0.2.1", null],
    ["nem from nem by", "(qmail 1 invoked by uid 89)", null, null, null],
    ["maiúsculas", "FROM A.test BY B.test", "A.test", null, "B.test"],
    ["quem se apresenta como by", "from by (x [192.0.2.1]) by b.test", "by", "192.0.2.1", "b.test"],
    ["from entre aspas", '"from" a.test by b.test', null, null, "b.test"],
    ["by seguido de comentário", "from a.test by (b.test)", "a.test", null, null],
    [
      "o IP depois do by não é de quem entregou",
      "from a.test by b.test ([192.0.2.1])",
      "a.test",
      null,
      "b.test",
    ],
    [
      "horário no comentário não é IP",
      "from a.test (12:16:49) by b.test",
      "a.test",
      null,
      "b.test",
    ],
    [
      "endereço de placa não é IP",
      `from a.test (${"0a:0b:0c"}:0d:0e:0f) by b.test`,
      "a.test",
      null,
      "b.test",
    ],
    ["IPv4 fora da faixa", "from a.test ([192.0.2.256]) by b.test", "a.test", null, "b.test"],
    [
      "IPv6 com grupo a mais",
      "from a.test ([2001:db8:1:2:3:4:5:6:7]) by b.test",
      "a.test",
      null,
      "b.test",
    ],
    ["IPv6 com dois ::", "from a.test ([2001:db8::1::2]) by b.test", "a.test", null, "b.test"],
    [
      "IPv6 com :: e grupos completos",
      "from a.test ([2001:db8::1:2:3:4:5:6]) by b.test",
      "a.test",
      null,
      "b.test",
    ],
    [
      "IPv6 com letra que não serve",
      "from a.test ([2001:db8::g]) by b.test",
      "a.test",
      null,
      "b.test",
    ],
    ["vazio", "", null, null, null],
  ];

  for (const [rotulo, valor, de, ip, por] of casos) {
    it(rotulo, () => {
      const etapa = lerUma(valor);

      assert.deepEqual([etapa.de, etapa.ip, etapa.por], [de, ip, por]);
    });
  }

  it("do primeiro servidor ao último: no texto, o mais recente vem em cima", () => {
    const etapas = lerCaminho(["by c.test", "by b.test", "by a.test"], null);

    assert.deepEqual(
      etapas.map(({ por }) => por),
      ["a.test", "b.test", "c.test"],
    );
  });

  it("nenhum Received", () => {
    assert.deepEqual(lerCaminho([], "a.test"), []);
  });
});

// ---------------------------------------------------------------------------
// HORÁRIO
// ---------------------------------------------------------------------------

describe("lerCaminho: o horário", () => {
  /** @type {Array<[string, string, string]>} Rótulo, o que está escrito e o instante em UTC. */
  const lidos = [
    ["fuso numérico negativo", "Sat, 12 Dec 2026 09:16:47 -0300", "2026-12-12T12:16:47.000Z"],
    ["fuso numérico positivo", "Sat, 12 Dec 2026 17:46:47 +0530", "2026-12-12T12:16:47.000Z"],
    ["fuso negativo com minutos", "12 Dec 2026 08:46:47 -0330", "2026-12-12T12:16:47.000Z"],
    ["fuso que muda o dia", "1 Jan 2027 01:00:00 +0200", "2026-12-31T23:00:00.000Z"],
    ["-0000", "12 Dec 2026 12:16:47 -0000", "2026-12-12T12:16:47.000Z"],
    [
      "sem o dia da semana e sem os segundos",
      "12 Dec 2026 12:16 +0000",
      "2026-12-12T12:16:00.000Z",
    ],
    ["dia de um algarismo", "Tue, 1 Dec 2026 12:16:47 +0000", "2026-12-01T12:16:47.000Z"],
    ["comentário depois do fuso", "12 Dec 2026 04:16:47 -0800 (PST)", "2026-12-12T12:16:47.000Z"],
    ["comentário no meio", "Sat,(x)12 Dec(y)2026 12:16:47 +0000", "2026-12-12T12:16:47.000Z"],
    [
      "espaços em volta dos dois pontos",
      "12 Dec 2026 12 : 16 : 47 +0000",
      "2026-12-12T12:16:47.000Z",
    ],
    ["maiúsculas", "SAT, 12 DEC 2026 12:16:47 gmt", "2026-12-12T12:16:47.000Z"],
    ["fração de segundo", "12 Dec 2026 12:16:47.912 +0000", "2026-12-12T12:16:47.000Z"],
    ["segundo a mais", "31 Dec 2016 23:59:60 +0000", "2017-01-01T00:00:00.000Z"],
    ["29 de fevereiro num ano bissexto", "29 Feb 2028 00:00:00 +0000", "2028-02-29T00:00:00.000Z"],
    ["ano de dois dígitos, até 49", "12 Dec 49 12:16:47 +0000", "2049-12-12T12:16:47.000Z"],
    [
      "ano de dois dígitos, de 50 em diante",
      "12 Dec 50 12:16:47 +0000",
      "1950-12-12T12:16:47.000Z",
    ],
    ["ano de três dígitos", "12 Dec 126 12:16:47 +0000", "2026-12-12T12:16:47.000Z"],
    [
      "ano de três dígitos com zero na frente",
      "12 Dec 026 12:16:47 +0000",
      "1926-12-12T12:16:47.000Z",
    ],
    ["ponto e vírgula sobrando no fim", "12 Dec 2026 12:16:47 +0000;", "2026-12-12T12:16:47.000Z"],
    [
      "vale o que vem depois do último ;",
      "x; 12 Dec 2026 12:16:47 +0000",
      "2026-12-12T12:16:47.000Z",
    ],
  ];

  for (const [rotulo, escrito, instante] of lidos) {
    it(rotulo, () => {
      assert.equal(lerHorario(escrito), instante);
    });
  }

  it("cada mês", () => {
    const meses = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

    assert.deepEqual(
      meses.map((mes) => lerHorario(`5 ${mes} 2026 00:00:00 +0000`)?.slice(5, 7)),
      ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"],
    );
  });

  it("cada fuso antigo com nome", () => {
    /** @type {Array<[string, string]>} O fuso e a hora em UTC quando nele são 10h. */
    const fusos = [
      ["UT", "10"],
      ["UTC", "10"],
      ["GMT", "10"],
      ["Z", "10"],
      ["EDT", "14"],
      ["EST", "15"],
      ["CDT", "15"],
      ["CST", "16"],
      ["MDT", "16"],
      ["MST", "17"],
      ["PDT", "17"],
      ["PST", "18"],
    ];
    for (const [fuso, hora] of fusos) {
      assert.equal(
        lerHorario(`12 Dec 2026 10:00:00 ${fuso}`),
        `2026-12-12T${hora}:00:00.000Z`,
        fuso,
      );
    }
  });

  /** @type {Array<[string, string]>} Rótulo e o que está escrito. */
  const ilegiveis = [
    ["fuso desconhecido", "12 Dec 2026 12:16:47 BRT"],
    ["letra militar, que já teve o sinal trocado", "12 Dec 2026 12:16:47 A"],
    ["sem fuso", "12 Dec 2026 12:16:47"],
    ["fuso com 60 minutos", "12 Dec 2026 12:16:47 +0060"],
    ["dia que não existe no mês", "31 Feb 2026 12:16:47 +0000"],
    ["29 de fevereiro fora de ano bissexto", "29 Feb 2026 12:16:47 +0000"],
    ["dia zero", "0 Dec 2026 12:16:47 +0000"],
    ["mês que não existe", "12 Dez 2026 12:16:47 +0000"],
    ["ano antes de 1900", "12 Dec 1899 12:16:47 +0000"],
    ["ano com zeros na frente", "12 Dec 0026 12:16:47 +0000"],
    ["hora 24", "12 Dec 2026 24:00:00 +0000"],
    ["minuto 60", "12 Dec 2026 12:60:00 +0000"],
    ["segundo 61", "12 Dec 2026 12:16:61 +0000"],
    ["outro formato", "2026-12-12 12:16:47 +0000 UTC"],
    ["algo antes", "x 12 Dec 2026 12:16:47 +0000"],
    ["algo depois", "12 Dec 2026 12:16:47 +0000 x"],
  ];

  for (const [rotulo, escrito] of ilegiveis) {
    it(`não se lê: ${rotulo}`, () => {
      assert.equal(lerHorario(escrito), null);
    });
  }
});

// ---------------------------------------------------------------------------
// ESPERAS
// ---------------------------------------------------------------------------

describe("lerCaminho: as esperas", () => {
  /**
   * @param {Etapa[]} etapas - As etapas.
   * @returns {Array<number | string | null>} De cada uma, a espera em segundos ou por que não há.
   */
  const esperas = (etapas) =>
    etapas.map(({ espera, semEspera }) => {
      assert.equal(espera === null, semEspera !== null);
      return espera === null ? semEspera : espera / 1000;
    });

  it("a primeira não tem espera; as outras, a diferença, com o fuso de cada uma", () => {
    assert.deepEqual(
      esperas(comHorarios("12:14:05 +0000", "09:16:47 -0300", "12:16:49 +0000", "12:16:49 +0000")),
      ["primeira", 162, 2, 0],
    );
  });

  it("relógio errado: sem espera, e a seguinte conta a partir dele", () => {
    assert.deepEqual(esperas(comHorarios("12:00:10 +0000", "12:00:05 +0000", "12:00:08 +0000")), [
      "primeira",
      "relogio",
      3,
    ]);
  });

  it("sem horário no meio: nem ela nem a seguinte têm espera", () => {
    assert.deepEqual(
      esperas(comHorarios("12:00:00 +0000", null, "12:00:05 +0000", "12:00:08 +0000")),
      ["primeira", "sem-horario", "anterior-sem-horario", 3],
    );
  });

  it("depois de uma sem horário, o relógio é comparado com o último conhecido", () => {
    assert.deepEqual(esperas(comHorarios("12:00:10 +0000", null, null, "12:00:05 +0000")), [
      "primeira",
      "sem-horario",
      "sem-horario",
      "relogio",
    ]);
  });

  it("a primeira sem horário: a segunda não tem com o que comparar", () => {
    assert.deepEqual(esperas(comHorarios(null, "12:00:05 +0000")), [
      "primeira",
      "anterior-sem-horario",
    ]);
  });

  it("horário ilegível é dito como tal, também quando um parêntese sem fim o esconde", () => {
    const etapas = lerCaminho(
      [
        "from a.test by b.test;",
        "from a.test by b.test (x; 12 Dec 2026 12:00:00 +0000",
        "from a.test by b.test; ontem",
        "from a.test by b.test; 12 Dec 2026 12:00:00 +0000",
      ],
      null,
    );

    assert.deepEqual(esperas(etapas), [
      "primeira",
      "horario-ilegivel",
      "horario-ilegivel",
      "sem-horario",
    ]);
  });

  it("a lista de códigos é a dos que saem daqui", () => {
    assert.deepEqual(
      [...SEM_ESPERA],
      ["primeira", "sem-horario", "horario-ilegivel", "anterior-sem-horario", "relogio"],
    );
  });
});

describe("somarEsperas", () => {
  it("soma as conhecidas e conta as outras, menos a primeira", () => {
    assert.deepEqual(
      somarEsperas(
        comHorarios("12:00:00 +0000", "12:00:02 +0000", null, "12:00:05 +0000", "12:00:08 +0000"),
      ),
      { soma: 5000, deFora: 2 },
    );
  });

  it("o relógio errado não desconta da soma", () => {
    assert.deepEqual(
      somarEsperas(comHorarios("12:00:00 +0000", "12:00:07 +0000", "11:00:00 +0000")),
      { soma: 7000, deFora: 1 },
    );
  });

  it("nenhuma conhecida, uma etapa só e nenhuma etapa", () => {
    assert.deepEqual(somarEsperas(comHorarios(null, null)), { soma: null, deFora: 1 });
    assert.deepEqual(somarEsperas(comHorarios("12:00:00 +0000")), { soma: null, deFora: 0 });
    assert.deepEqual(somarEsperas([]), { soma: null, deFora: 0 });
  });
});

// ---------------------------------------------------------------------------
// O SERVIDOR QUE REGISTROU O RESULTADO
// ---------------------------------------------------------------------------

describe("lerCaminho: do servidor que registrou o resultado em diante", () => {
  /**
   * @param {string | null} servidor - Quem registrou o resultado.
   * @param {...string} valores - Os `Received`, de cima para baixo.
   * @returns {boolean[]} De cada etapa, na mesma ordem do texto, se vai dele em diante.
   */
  const marcadas = (servidor, ...valores) =>
    lerCaminho(valores, servidor)
      .reverse()
      .map(({ desdeORegistro }) => desdeORegistro);

  it("a etapa dele e as de cima", () => {
    assert.deepEqual(
      marcadas("mx.example.org", "by caixa.example.org", "by mx.example.org", "by relay.test"),
      [true, true, false],
    );
  });

  it("sem diferenciar maiúsculas nem o ponto do fim", () => {
    assert.deepEqual(marcadas("MX.example.org", "by mx.Example.org."), [true]);
    assert.deepEqual(marcadas("mx.example.org.", "by mx.example.org"), [true]);
  });

  it("um subdomínio dele serve; um nome que só termina igual, não", () => {
    assert.deepEqual(marcadas("example.org", "by mx1.example.org"), [true]);
    // Em pedaços, para o teste não escrever um domínio de terceiro.
    assert.deepEqual(marcadas("example.org", `by not${"example"}.org`), [false]);
    assert.deepEqual(marcadas("mx1.example.org", "by example.org"), [false]);
  });

  it("sem correspondência ou sem o nome dele, nenhuma", () => {
    assert.deepEqual(marcadas("mx.example.org", "by outro.test", "by relay.test"), [false, false]);
    assert.deepEqual(marcadas(null, "by mx.example.org"), [false]);
    assert.deepEqual(marcadas(".", "by mx.example.org", "from a.test"), [false, false]);
  });

  it("um Received falso com o nome do provedor não ganha o trecho", () => {
    assert.deepEqual(
      marcadas(
        "mx.example.org",
        "from relay.test by mx.example.org",
        "from x.test by falso.test",
        "from y.test by mx.example.org",
      ),
      [true, false, false],
    );
  });

  it("nem quando quem enviou se apresenta como `by`", () => {
    assert.deepEqual(
      marcadas(
        "mx.example.org",
        "from by (x.test [192.0.2.1]) by mx.example.org",
        "from x.test by mx.example.org",
      ),
      [true, false],
    );
  });

  it("um parêntese sem fim que esconde quem recebeu encerra a busca", () => {
    const falso = "from x.test by mx.example.org";

    assert.deepEqual(marcadas("mx.example.org", "from a.test (x by mx.example.org", falso), [
      false,
      false,
    ]);
    // Com quem recebeu à vista, ou sem nada escondido, a busca segue.
    assert.deepEqual(marcadas("mx.example.org", "by caixa.test (x", falso), [true, true]);
    assert.deepEqual(marcadas("mx.example.org", "(qmail 1 invoked)", falso), [true, true]);
  });
});
