/**
 * @file Testes de `consultarTxt`, a consulta DoH com fallback entre resolvedores.
 *
 * Nenhum teste usa a rede: o `fetch` é trocado por um falso que registra cada chamada e
 * responde com JSON montado aqui, com registros sintéticos. Famílias de caso: o caminho feliz
 * e as situações do DNS; cada gatilho do fallback; o que NÃO dispara fallback; a defesa contra
 * nome malformado; e as opções de privacidade da requisição.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";

import { consultarTxt, consultarUm, RESOLVEDORES } from "../public/js/doh.js";

// ---------------------------------------------------------------------------
// FETCH FALSO
// ---------------------------------------------------------------------------

/**
 * Monta uma resposta HTTP com corpo JSON.
 *
 * @param {unknown} corpo - Objeto devolvido pelo resolvedor.
 * @param {number} [status=200] - Código HTTP.
 * @returns {Response} Resposta pronta para o `fetch` falso.
 */
const respostaJson = (corpo, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/dns-json" },
  });

/**
 * Resposta DNS com um TXT, no formato da Cloudflare (com aspas).
 *
 * @param {string} texto - Conteúdo do TXT, sem aspas.
 * @returns {{ Status: number, Answer: unknown[] }} Corpo da resposta.
 */
const comTxt = (texto) => ({
  Status: 0,
  Answer: [{ name: "_dmarc.exemplo.com.br", type: 16, TTL: 300, data: `"${texto}"` }],
});

/**
 * @typedef {{ url: string, opcoes: RequestInit }} Chamada
 */

/**
 * Cria um `fetch` falso que escolhe a resposta pelo host da URL e registra as chamadas.
 *
 * @param {{ cloudflare: (opcoes: RequestInit) => Promise<Response> | Response, google?: (opcoes: RequestInit) => Promise<Response> | Response }} respostas - Comportamento de cada resolvedor.
 * @returns {{ buscar: typeof fetch, chamadas: Chamada[] }} A função falsa e o registro.
 */
const criarBuscar = (respostas) => {
  /** @type {Chamada[]} */
  const chamadas = [];
  /** @type {typeof fetch} */
  const buscar = async (entrada, opcoes = {}) => {
    const url = String(entrada);
    chamadas.push({ url, opcoes });
    if (url.startsWith("https://cloudflare-dns.com/")) {
      return respostas.cloudflare(opcoes);
    }
    if (url.startsWith("https://dns.google/") && respostas.google) {
      return respostas.google(opcoes);
    }
    throw new Error(`chamada inesperada: ${url}`);
  };
  return { buscar, chamadas };
};

/** Falha de rede do navegador. */
const semRede = () => {
  throw new TypeError("Failed to fetch");
};

/**
 * Resposta que só termina quando o tempo limite aborta a requisição.
 *
 * Sem `signal`, a promessa nunca terminaria e o teste travaria em vez de falhar: o falso lança na
 * hora.
 *
 * @param {RequestInit} opcoes - Opções recebidas pelo `fetch` falso.
 * @returns {Promise<Response>} Promessa que rejeita quando o sinal aborta.
 * @throws {assert.AssertionError} Se a requisição veio sem `signal`.
 */
const travado = (opcoes) => {
  const sinal = opcoes.signal;
  if (!sinal) {
    throw new assert.AssertionError({ message: "requisição sem signal: nada a aborta" });
  }
  return new Promise((_resolver, rejeitar) => {
    sinal.addEventListener("abort", () => rejeitar(sinal.reason));
  });
};

/**
 * Troca o `AbortSignal.timeout` por um que guarda o prazo pedido e aborta na volta seguinte do
 * laço de eventos: o caminho do tempo esgotado roda sem espera real. Desfaça com
 * `mock.restoreAll()`.
 *
 * @returns {number[]} Os prazos pedidos, em ms, na ordem.
 */
const tempoFalso = () => {
  /** @type {number[]} */
  const prazos = [];
  mock.method(AbortSignal, "timeout", (/** @type {number} */ ms) => {
    prazos.push(ms);
    const controle = new AbortController();
    setImmediate(() => controle.abort(new DOMException("tempo esgotado", "TimeoutError")));
    return controle.signal;
  });
  return prazos;
};

// ---------------------------------------------------------------------------
// CAMINHO FELIZ
// ---------------------------------------------------------------------------

describe("consultarTxt: caminho feliz", () => {
  it("encontra o TXT na Cloudflare sem consultar o Google", async () => {
    const { buscar, chamadas } = criarBuscar({
      cloudflare: () => respostaJson(comTxt("v=DMARC1; p=none")),
    });

    const resultado = await consultarTxt("_dmarc.exemplo.com.br", { buscar });

    assert.deepEqual(resultado, {
      ok: true,
      situacao: "encontrado",
      registros: ["v=DMARC1; p=none"],
      resolvedor: "cloudflare",
    });
    assert.equal(chamadas.length, 1);
  });

  it("monta a URL com só dois parâmetros, name e type", async () => {
    const { buscar, chamadas } = criarBuscar({ cloudflare: () => respostaJson({ Status: 0 }) });

    await consultarTxt("_DMARC.Exemplo.com.br.", { buscar });

    const url = new URL(chamadas[0]?.url ?? "");
    assert.equal(url.origin + url.pathname, "https://cloudflare-dns.com/dns-query");
    assert.deepEqual([...url.searchParams.keys()].sort(), ["name", "type"]);
    assert.equal(url.searchParams.get("name"), "_dmarc.exemplo.com.br");
    assert.equal(url.searchParams.get("type"), "TXT");
  });

  it("devolve sem-registro quando o nome existe e não tem TXT", async () => {
    const { buscar } = criarBuscar({ cloudflare: () => respostaJson({ Status: 0 }) });

    const resultado = await consultarTxt("_dmarc.exemplo.com.br", { buscar });

    assert.deepEqual(resultado, {
      ok: true,
      situacao: "sem-registro",
      registros: [],
      resolvedor: "cloudflare",
    });
  });
});

// ---------------------------------------------------------------------------
// FALLBACK
// ---------------------------------------------------------------------------

describe("consultarTxt: fallback para o Google", () => {
  /** @type {Array<[string, (opcoes: RequestInit) => Promise<Response> | Response]>} Gatilho e o comportamento da Cloudflare. */
  const gatilhos = [
    ["falha de rede (TypeError)", semRede],
    ["HTTP 500", () => respostaJson({}, 500)],
    ["HTTP 429", () => respostaJson({}, 429)],
    ["corpo que não é JSON", () => new Response("<html>não é json</html>")],
    ["corpo JSON que não é objeto", () => respostaJson([1, 2, 3])],
    ["Status 2 (SERVFAIL)", () => respostaJson({ Status: 2 })],
    ["Status 5 (REFUSED)", () => respostaJson({ Status: 5 })],
  ];

  for (const [gatilho, cloudflare] of gatilhos) {
    it(`cai para o Google por ${gatilho}`, async () => {
      const { buscar, chamadas } = criarBuscar({
        cloudflare,
        google: () =>
          respostaJson({ Status: 0, Answer: [{ type: 16, data: "v=DMARC1; p=reject" }] }),
      });

      const resultado = await consultarTxt("_dmarc.exemplo.com.br", { buscar });

      assert.deepEqual(resultado, {
        ok: true,
        situacao: "encontrado",
        registros: ["v=DMARC1; p=reject"],
        resolvedor: "google",
      });
      assert.equal(chamadas.length, 2);
      assert.ok(chamadas[1]?.url.startsWith("https://dns.google/resolve?"));
    });
  }

  it("cai para o Google quando o tempo esgota", async (t) => {
    t.after(() => mock.restoreAll());
    const prazos = tempoFalso();
    const { buscar } = criarBuscar({
      cloudflare: travado,
      google: () => respostaJson({ Status: 0, Answer: [{ type: 16, data: "v=spf1 -all" }] }),
    });

    const resultado = await consultarTxt("exemplo.com.br", { buscar, tempoLimiteMs: 10 });

    assert.deepEqual(resultado, {
      ok: true,
      situacao: "encontrado",
      registros: ["v=spf1 -all"],
      resolvedor: "google",
    });
    // O prazo pedido vale para cada resolvedor.
    assert.deepEqual(prazos, [10, 10]);
  });

  it("devolve o código resolvedores-indisponiveis quando os dois falham", async () => {
    const { buscar, chamadas } = criarBuscar({
      cloudflare: semRede,
      google: () => respostaJson({}, 503),
    });

    const resultado = await consultarTxt("_dmarc.exemplo.com.br", { buscar });

    assert.equal(resultado.ok, false);
    if (!resultado.ok) {
      assert.equal(resultado.motivo, "resolvedores-indisponiveis");
      assert.equal(resultado.valor, undefined);
    }
    assert.equal(chamadas.length, 2);
  });

  it("devolve falha quando os dois travam até o tempo esgotar", async (t) => {
    t.after(() => mock.restoreAll());
    const prazos = tempoFalso();
    const { buscar, chamadas } = criarBuscar({ cloudflare: travado, google: travado });

    const resultado = await consultarTxt("_dmarc.exemplo.com.br", { buscar, tempoLimiteMs: 10 });

    assert.deepEqual(resultado, { ok: false, motivo: "resolvedores-indisponiveis" });
    assert.equal(chamadas.length, 2);
    assert.deepEqual(prazos, [10, 10]);
  });

  it("sem tempoLimiteMs, cada resolvedor tem 5 s", async (t) => {
    t.after(() => mock.restoreAll());
    const prazos = tempoFalso();
    const { buscar } = criarBuscar({
      cloudflare: semRede,
      google: () => respostaJson({ Status: 0 }),
    });

    await consultarTxt("_dmarc.exemplo.com.br", { buscar });

    assert.deepEqual(prazos, [5000, 5000]);
  });
});

// ---------------------------------------------------------------------------
// FETCH DA PLATAFORMA
// ---------------------------------------------------------------------------

describe("consultarTxt: sem buscar, usa o fetch global", () => {
  it("chama o fetch global com a URL e as opções de privacidade", async (t) => {
    t.after(() => mock.restoreAll());
    /** @type {Chamada[]} */
    const chamadas = [];
    mock.method(
      globalThis,
      "fetch",
      async (/** @type {string} */ url, /** @type {RequestInit} */ opcoes) => {
        chamadas.push({ url: String(url), opcoes });
        return respostaJson(comTxt("v=DMARC1; p=none"));
      },
    );

    const resultado = await consultarTxt("_dmarc.exemplo.com.br");

    assert.deepEqual(resultado, {
      ok: true,
      situacao: "encontrado",
      registros: ["v=DMARC1; p=none"],
      resolvedor: "cloudflare",
    });
    assert.equal(chamadas.length, 1);
    assert.equal(
      chamadas[0]?.url,
      "https://cloudflare-dns.com/dns-query?name=_dmarc.exemplo.com.br&type=TXT",
    );
    const opcoes = chamadas[0]?.opcoes;
    assert.equal(opcoes?.credentials, "omit");
    assert.equal(opcoes?.referrerPolicy, "no-referrer");
    assert.equal(opcoes?.redirect, "error");
    assert.ok(opcoes?.signal instanceof AbortSignal);
  });
});

// ---------------------------------------------------------------------------
// SEM FALLBACK
// ---------------------------------------------------------------------------

describe("consultarTxt: respostas definitivas não fazem fallback", () => {
  it("NXDOMAIN (Status 3) é inexistente e não consulta o Google", async () => {
    const { buscar, chamadas } = criarBuscar({ cloudflare: () => respostaJson({ Status: 3 }) });

    const resultado = await consultarTxt("_dmarc.exemplo.com.br", { buscar });

    assert.deepEqual(resultado, {
      ok: true,
      situacao: "inexistente",
      registros: [],
      resolvedor: "cloudflare",
    });
    assert.equal(chamadas.length, 1);
  });

  it("sem-registro não consulta o Google", async () => {
    const { buscar, chamadas } = criarBuscar({
      cloudflare: () => respostaJson({ Status: 0, Answer: [] }),
    });

    await consultarTxt("_dmarc.exemplo.com.br", { buscar });

    assert.equal(chamadas.length, 1);
  });
});

// ---------------------------------------------------------------------------
// NOME MALFORMADO
// ---------------------------------------------------------------------------

describe("consultarTxt: nome malformado", () => {
  /** @type {Array<[string, string]>} Nome malformado e o código da recusa de `validarNomeDns`. */
  const nomes = [
    ["", "nome-vazio"],
    ["exemplo .com.br", "nome-caractere-invalido"],
    ["exemplo.com&name=outro.com", "nome-caractere-invalido"],
    ["exemplo.com?x=1", "nome-caractere-invalido"],
    ["exemplo.com#topo", "nome-caractere-invalido"],
    ["exemplo.com/pagina", "nome-caractere-invalido"],
    ["exemplo%2ecom", "nome-caractere-invalido"],
    ["a..b", "nome-parte-vazia"],
    [`${"a".repeat(64)}.com`, "nome-parte-comprida-demais"],
  ];

  for (const [nome, motivo] of nomes) {
    it(`recusa "${nome.slice(0, 30)}" com ${motivo}, sem chamar o fetch`, async () => {
      const { buscar, chamadas } = criarBuscar({ cloudflare: () => respostaJson({ Status: 0 }) });

      const resultado = await consultarTxt(nome, { buscar });

      assert.deepEqual(resultado, { ok: false, motivo });
      assert.equal(chamadas.length, 0);
    });
  }

  it("lança TypeError se o nome nem é texto (erro de programação)", async () => {
    await assert.rejects(() => consultarTxt(/** @type {any} */ (42)), {
      name: "TypeError",
      message: "consultarTxt espera o nome como texto.",
    });
  });
});

// ---------------------------------------------------------------------------
// PRIVACIDADE
// ---------------------------------------------------------------------------

describe("consultarTxt: privacidade", () => {
  it("manda a requisição sem cookie, sem Referer e sem seguir redirecionamento", async () => {
    const { buscar, chamadas } = criarBuscar({ cloudflare: () => respostaJson({ Status: 0 }) });

    await consultarTxt("_dmarc.exemplo.com.br", { buscar });

    const opcoes = chamadas[0]?.opcoes;
    assert.equal(opcoes?.method, "GET");
    assert.equal(opcoes?.credentials, "omit");
    assert.equal(opcoes?.referrerPolicy, "no-referrer");
    assert.equal(opcoes?.redirect, "error");
    assert.deepEqual(opcoes?.headers, { accept: "application/dns-json" });
    assert.ok(opcoes?.signal instanceof AbortSignal);
  });

  it("não escreve o nome consultado no console", async () => {
    const espioes = /** @type {Array<"log" | "info" | "warn" | "error" | "debug">} */ ([
      "log",
      "info",
      "warn",
      "error",
      "debug",
    ]).map((metodo) => mock.method(console, metodo, () => {}));
    const { buscar } = criarBuscar({
      cloudflare: semRede,
      google: () => respostaJson({ Status: 0 }),
    });

    try {
      await consultarTxt("_dmarc.exemplo.com.br", { buscar });
      for (const espiao of espioes) {
        assert.equal(espiao.mock.callCount(), 0);
      }
    } finally {
      mock.restoreAll();
    }
  });
});

// ---------------------------------------------------------------------------
// MOTIVO DE CADA FALHA
// ---------------------------------------------------------------------------

describe("consultarUm: o código de cada falha de um resolvedor", () => {
  const [cloudflare] = RESOLVEDORES;
  const consultar = (/** @type {(opcoes: RequestInit) => Promise<Response> | Response} */ rede) => {
    const { buscar } = criarBuscar({ cloudflare: rede, google: semRede });
    return consultarUm(
      /** @type {NonNullable<typeof cloudflare>} */ (cloudflare),
      "_dmarc.exemplo.com.br",
      buscar,
      1000,
    );
  };

  it("HTTP fora de 2xx devolve resolvedor-http com o status em valor", async () => {
    assert.deepEqual(await consultar(() => respostaJson({}, 503)), {
      ok: false,
      motivo: "resolvedor-http",
      valor: 503,
    });
  });

  it("rede fora do ar, tempo esgotado ou corpo torto devolvem consulta-falhou", async (t) => {
    t.after(() => mock.restoreAll());
    tempoFalso();
    for (const rede of [semRede, travado, () => new Response("<html>não é json</html>")]) {
      assert.deepEqual(await consultar(rede), { ok: false, motivo: "consulta-falhou" });
    }
  });

  it("Status de falha do DNS devolve resposta-status-dns com o Status em valor", async () => {
    assert.deepEqual(await consultar(() => respostaJson({ Status: 2 })), {
      ok: false,
      motivo: "resposta-status-dns",
      valor: 2,
    });
  });
});
