/**
 * @file Testes da leitura do `Authentication-Results`: quem escreveu, o que registrou e qual
 * resultado vale quando há mais de um (RF-05 da spec 009, ADR-8 e ADR-9).
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  escolherResultado,
  lerAutenticacao,
  METODOS,
  RESULTADOS,
} from "../public/js/cabecalho/autenticacao.js";

/** @typedef {import("../public/js/cabecalho/autenticacao.js").Metodo} Metodo */
/** @typedef {import("../public/js/cabecalho/autenticacao.js").Resultado} Resultado */

/**
 * @param {string} valor - O valor do campo.
 * @returns {string[]} Cada resultado lido como `metodo codigo cru dominio origem`.
 */
const lidos = (valor) => {
  const { metodos } = lerAutenticacao(valor);
  return METODOS.flatMap((metodo) =>
    metodos[metodo].map(({ codigo, cru, dominio, origem }) =>
      [metodo, codigo, cru, dominio ?? "-", origem ?? "-"].join(" "),
    ),
  );
};

// ---------------------------------------------------------------------------
// O SERVIDOR
// ---------------------------------------------------------------------------

describe("lerAutenticacao: o servidor", () => {
  /** @type {Array<[string, string, string | null]>} Rótulo, valor e servidor esperado. */
  const casos = [
    ["nome", "mx.example.org; spf=pass", "mx.example.org"],
    ["nome e versão", "mx.example.org 1; spf=pass", "mx.example.org"],
    ["nome, comentário e versão", "mx.example.org (a) 1 (b); spf=pass", "mx.example.org"],
    ["nome entre aspas", '"mx.example.org"; spf=pass', "mx.example.org"],
    ["nome sem o ponto e vírgula", "mx.example.org spf=pass", "mx.example.org"],
    ["sem nome, com o ponto e vírgula", "; spf=pass", null],
    ["sem nome, direto no método", "spf=pass smtp.mailfrom=example.com; dkim=none", null],
    ["sem nome, método com versão", "spf/1=pass", null],
    ["aspas vazias", '""; spf=pass', null],
    ["campo vazio", "", null],
  ];

  for (const [rotulo, valor, servidor] of casos) {
    it(rotulo, () => {
      assert.equal(lerAutenticacao(valor).servidor, servidor);
      // O resultado continua legível, com ou sem nome.
      assert.equal(lidos(valor).length > 0, valor !== "");
    });
  }
});

describe("lerAutenticacao: nada verificado", () => {
  it("só `none` depois do nome, em qualquer caixa", () => {
    for (const valor of [
      "mx.example.org; none",
      "mx.example.org 1; NONE",
      "mx.example.org; none;",
    ]) {
      const { servidor, nadaVerificado } = lerAutenticacao(valor);

      assert.deepEqual([servidor, nadaVerificado], ["mx.example.org", true], valor);
    }
  });

  it("`none` sozinho no campo não é nome de servidor", () => {
    const { servidor, nadaVerificado } = lerAutenticacao("none");

    assert.deepEqual([servidor, nadaVerificado], [null, true]);
  });

  it("não vale se há algum resultado, mesmo de um método que a página não mostra", () => {
    for (const valor of [
      "mx.example.org; spf=none",
      "mx.example.org; none; spf=pass",
      "mx.example.org; auth=pass; none",
      "mx.example.org",
      "mx.example.org; none demais",
    ]) {
      assert.equal(lerAutenticacao(valor).nadaVerificado, false, valor);
    }
  });
});

describe("lerAutenticacao: registro que não fecha", () => {
  it("aspas ou comentário sem fim deixam o registro incompleto", () => {
    for (const fim of ['"a; dkim=pass', "(a; dkim=pass", "(a (b) ; dkim=pass"]) {
      const { incompleto, metodos } = lerAutenticacao(`mx.test; spf=fail ${fim}`);

      assert.deepEqual([incompleto, metodos.spf.length, metodos.dkim], [true, 1, []], fim);
    }
  });

  it("o que fecha, mesmo no fim, não", () => {
    for (const valor of ["", "mx.test; none", "mx.test; spf=fail (a)", 'mx.test; spf="fail"']) {
      assert.equal(lerAutenticacao(valor).incompleto, false, valor);
    }
  });
});

// ---------------------------------------------------------------------------
// OS RESULTADOS
// ---------------------------------------------------------------------------

describe("lerAutenticacao: os resultados", () => {
  it("lê os três, com o domínio e de onde ele veio", () => {
    assert.deepEqual(
      lidos(
        "mx.example.org; spf=pass smtp.mailfrom=retorno@example.net; dkim=fail header.d=example.net header.s=s1; dmarc=none header.from=example.com",
      ),
      [
        "spf pass pass example.net smtp.mailfrom",
        "dkim fail fail example.net header.d",
        "dmarc none none example.com header.from",
      ],
    );
  });

  it("método, resultado e propriedade não diferenciam maiúsculas, e o original é guardado", () => {
    assert.deepEqual(lidos("mx.example.org; SPF=Pass SMTP.MailFrom=Example.com"), [
      "spf pass Pass Example.com smtp.mailfrom",
    ]);
  });

  it("aceita comentário e espaço em qualquer lugar, como no exemplo da norma", () => {
    // RFC 8601, apêndice B.7, com o método e o domínio deste teste.
    const valor =
      "mx.example.org (foobar) 1 (baz); dkim (Because I like it) / 1 (One yay) = (wait for it) fail header (A dot can go here) . (like that) d (this surprised me) = (as I wasn't expecting it) example.com";

    assert.deepEqual(lidos(valor), ["dkim fail fail example.com header.d"]);
    assert.equal(lerAutenticacao(valor).servidor, "mx.example.org");
  });

  it("o que está no comentário não é resultado", () => {
    assert.deepEqual(
      lidos("mx.example.org; spf=fail (antes; dmarc=pass; spf=pass) smtp.helo=a.test"),
      ["spf fail fail a.test smtp.helo"],
    );
  });

  it("o que está entre aspas não é resultado", () => {
    assert.deepEqual(
      lidos('mx.example.org; spf=fail smtp.mailfrom="x; dmarc=pass; y"@example.com'),
      ["spf fail fail example.com smtp.mailfrom"],
    );
  });

  it("guarda todas as assinaturas DKIM, na ordem", () => {
    assert.deepEqual(
      lidos("mx.example.org; dkim=fail header.d=a.test; dkim=pass header.d=b.test"),
      ["dkim fail fail a.test header.d", "dkim pass pass b.test header.d"],
    );
  });

  it("SPF: o endereço de envio vale antes do nome de apresentação, em qualquer ordem", () => {
    assert.deepEqual(lidos("mx; spf=pass smtp.helo=h.test smtp.mailfrom=m.test"), [
      "spf pass pass m.test smtp.mailfrom",
    ]);
    assert.deepEqual(lidos("mx; spf=pass smtp.helo=h.test"), ["spf pass pass h.test smtp.helo"]);
  });

  it("SPF: remetente vazio (aviso automático) deixa o nome de apresentação", () => {
    for (const vazio of ["smtp.mailfrom=", "smtp.mailfrom=<>", 'smtp.mailfrom=""']) {
      assert.deepEqual(
        lidos(`mx; spf=pass ${vazio} smtp.helo=h.test`),
        ["spf pass pass h.test smtp.helo"],
        vazio,
      );
    }
  });

  it("DKIM: sem `header.d`, vale o domínio de `header.i`", () => {
    assert.deepEqual(lidos("mx; dkim=pass header.i=@a.test header.b=x"), [
      "dkim pass pass a.test header.i",
    ]);
    assert.deepEqual(lidos("mx; dkim=pass header.i=@a.test header.d=b.test"), [
      "dkim pass pass b.test header.d",
    ]);
  });

  it("o `=` dentro de um valor não abre outro par", () => {
    assert.deepEqual(lidos("mx; dkim=pass header.b=AbC/d== header.d=a.test"), [
      "dkim pass pass a.test header.d",
    ]);
  });

  it("endereço entre `<` e `>` dá o domínio sem eles", () => {
    for (const valor of ["<a@b.test>", "<b.test>", "a@b.test", '"a@x.test"@b.test']) {
      assert.deepEqual(lidos(`mx; spf=pass smtp.mailfrom=${valor}`), [
        "spf pass pass b.test smtp.mailfrom",
      ]);
    }
  });

  it("valor sem ponto não é domínio", () => {
    assert.deepEqual(lidos("mx; dkim=none header.d=none"), ["dkim none none - -"]);
  });

  it("resultado que o método não prevê vira desconhecido, com o original", () => {
    assert.deepEqual(lidos("mx; dkim=verified; spf=hardfail; dmarc=bestguesspass"), [
      "spf desconhecido hardfail - -",
      "dkim desconhecido verified - -",
      "dmarc desconhecido bestguesspass - -",
    ]);
  });

  it("pula o método que a página não mostra, o que não tem resultado e a seção solta", () => {
    assert.deepEqual(
      lidos("mx; auth=pass smtp.auth=ana; arc=pass; spf=; dkim; =pass; example.com; dmarc=pass"),
      ["dmarc pass pass - -"],
    );
  });

  it("nome que existe em todo objeto não é método", () => {
    assert.deepEqual(lidos("mx; constructor=pass; __proto__=pass; tostring=pass"), []);
  });

  // A lista está escrita aqui, e não importada: tirar um código do módulo tem de falhar.
  /** @type {Record<Metodo, string>} */
  const previstos = {
    spf: "pass fail softfail none neutral policy temperror permerror",
    dkim: "pass fail none neutral policy temperror permerror",
    dmarc: "pass fail none temperror permerror",
  };
  const todos = previstos.spf.split(" ");

  for (const metodo of METODOS) {
    it(`${metodo}: reconhece os resultados da norma, e só eles`, () => {
      assert.deepEqual([...RESULTADOS[metodo]].sort(), previstos[metodo].split(" ").sort());
      for (const cru of todos) {
        const codigo = lerAutenticacao(`mx; ${metodo}=${cru}`).metodos[metodo][0]?.codigo;

        assert.equal(
          codigo,
          previstos[metodo].split(" ").includes(cru) ? cru : "desconhecido",
          cru,
        );
      }
    });
  }
});

// ---------------------------------------------------------------------------
// QUAL VALE
// ---------------------------------------------------------------------------

/**
 * @param {Metodo} metodo - O método.
 * @param {string} secoes - Os resultados, como no campo.
 * @returns {string | null} O `cru` e o domínio do escolhido.
 */
const escolhido = (metodo, secoes) => {
  const resultado = escolherResultado(metodo, lerAutenticacao(`mx; ${secoes}`).metodos[metodo]);
  return resultado === null ? null : `${resultado.cru} ${resultado.dominio ?? "-"}`;
};

describe("escolherResultado", () => {
  it("sem resultado não há o que escolher", () => {
    for (const metodo of METODOS) {
      assert.equal(escolhido(metodo, "auth=pass"), null);
    }
  });

  it("DKIM: basta uma assinatura que passe, e vale a primeira delas", () => {
    assert.equal(
      escolhido(
        "dkim",
        "dkim=fail header.d=a.test; dkim=pass header.d=b.test; dkim=pass header.d=c.test",
      ),
      "pass b.test",
    );
    assert.equal(
      escolhido("dkim", "dkim=neutral header.d=a.test; dkim=fail header.d=b.test"),
      "fail b.test",
    );
  });

  it("SPF: o endereço de envio vale antes de qualquer outra identidade", () => {
    const registro =
      "spf=None smtp.pra=ana@a.test; spf=Pass smtp.mailfrom=ana@m.test; spf=None smtp.helo=h.test";

    assert.equal(escolhido("spf", registro), "Pass m.test");
    assert.equal(escolhido("spf", "spf=fail; spf=pass smtp.helo=h.test"), "fail -");
  });

  it("SPF: o endereço de envio vale antes do nome de apresentação, mesmo menos cauteloso", () => {
    assert.equal(
      escolhido("spf", "spf=fail smtp.helo=h.test; spf=pass smtp.mailfrom=m.test"),
      "pass m.test",
    );
    assert.equal(
      escolhido("spf", "spf=pass smtp.helo=h.test; spf=fail smtp.helo=i.test"),
      "fail i.test",
    );
  });

  it("SPF e DMARC: entre iguais, vale o mais cauteloso, em qualquer ordem", () => {
    for (const metodo of /** @type {const} */ (["spf", "dmarc"])) {
      assert.equal(escolhido(metodo, `${metodo}=pass; ${metodo}=fail`), "fail -");
      assert.equal(escolhido(metodo, `${metodo}=fail; ${metodo}=pass`), "fail -");
      assert.equal(escolhido(metodo, `${metodo}=pass; ${metodo}=none`), "none -");
    }
  });

  it("a ordem da cautela é completa, com a falha na frente e o que passou no fim", () => {
    const ordem = [
      "fail",
      "softfail",
      "policy",
      "permerror",
      "temperror",
      "x",
      "neutral",
      "none",
      "pass",
    ];

    for (const [indice, cru] of ordem.entries()) {
      for (const menos of ordem.slice(indice + 1)) {
        assert.equal(escolhido("spf", `spf=${menos}; spf=${cru}`), `${cru} -`, `${cru} e ${menos}`);
      }
    }
  });
});
