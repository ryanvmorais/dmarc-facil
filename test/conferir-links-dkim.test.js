/**
 * @file Testes da lógica de `scripts/conferir-links-dkim.mjs`, o script do workflow semanal que
 * confere os links da lista de seletores DKIM.
 *
 * Offline: o `fetch` é um falso que responde por endereço. O que importa é o veredito de cada
 * caso: só link quebrado e página que deixou de citar o seletor (ou, na de `chaveFixa`, os 2048
 * bits) derrubam o run; site que barra o robô ou está fora do ar é aviso.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ORIENTACOES, SELETORES_COMUNS } from "../public/js/seletores-dkim.js";
import {
  classificarStatus,
  conferirTudo,
  estaVelha,
  lerPagina,
  paginaCitaSeletor,
  paginaCitaTamanho,
} from "../scripts/conferir-links-dkim.mjs";

/** Corpo de página que cita todos os seletores da lista e o tamanho das páginas de chave fixa. */
const CORPO = [
  ...SELETORES_COMUNS.map((item) => `${item.seletor}._domainkey.exemplo.com`),
  "chave de 2048 bits",
].join(" ");

/** Os seletores cuja chave o provedor define, cada um com uma linha a mais na conferência. */
const CHAVES_FIXAS = SELETORES_COMUNS.flatMap(({ seletor, chaveFixa }) =>
  chaveFixa === undefined ? [] : [{ seletor, ...chaveFixa }],
);
const TOTAL_DE_LINHAS = SELETORES_COMUNS.length + CHAVES_FIXAS.length + ORIENTACOES.length;

/**
 * @param {Record<string, number | Error>} [excecoes] - Resposta por endereço: um código HTTP
 *   ou o erro a lançar; o que falta responde 200 com `CORPO`.
 * @param {Record<string, string>} [corpos] - Corpo por endereço, no lugar de `CORPO`.
 * @returns {{ buscar: typeof fetch, pedidos: string[], opcoes: Array<RequestInit | undefined> }}
 *   O `fetch` falso, os endereços pedidos e as opções de cada pedido.
 */
const criarBuscar = (excecoes = {}, corpos = {}) => {
  /** @type {string[]} */
  const pedidos = [];
  /** @type {Array<RequestInit | undefined>} */
  const opcoes = [];
  const buscar = /** @type {typeof fetch} */ (
    async (/** @type {string} */ url, /** @type {RequestInit | undefined} */ init) => {
      pedidos.push(url);
      opcoes.push(init);
      const excecao = excecoes[url];
      if (excecao instanceof Error) {
        throw excecao;
      }
      return /** @type {Response} */ (
        /** @type {unknown} */ ({
          status: excecao ?? 200,
          text: async () => corpos[url] ?? CORPO,
        })
      );
    }
  );
  return { buscar, pedidos, opcoes };
};

/** @param {{ linhas: Array<{ nome: string, veredito: string }> }} resultado @param {string} nome */
const vereditoDe = (resultado, nome) => resultado.linhas.find((l) => l.nome === nome)?.veredito;

// ---------------------------------------------------------------------------
// FUNÇÕES PURAS
// ---------------------------------------------------------------------------

describe("classificarStatus", () => {
  for (const [status, esperado] of /** @type {const} */ ([
    [199, "inconclusivo"],
    [200, "ok"],
    [204, "ok"],
    [299, "ok"],
    [300, "inconclusivo"],
    [404, "falha"],
    [410, "falha"],
    [401, "inconclusivo"],
    [403, "inconclusivo"],
    [429, "inconclusivo"],
    [500, "inconclusivo"],
    [503, "inconclusivo"],
    [301, "inconclusivo"],
  ])) {
    it(`HTTP ${status} é ${esperado}`, () => {
      assert.equal(classificarStatus(status), esperado);
    });
  }
});

describe("paginaCitaSeletor", () => {
  it("acha o seletor no nome do registro, em qualquer caixa", () => {
    assert.equal(paginaCitaSeletor("Host: selector1._domainkey", "selector1"), true);
    assert.equal(paginaCitaSeletor("Host: SELECTOR1._DomainKey", "selector1"), true);
  });

  it("aceita a barra invertida do Markdown", () => {
    assert.equal(paginaCitaSeletor("protonmail.\\_domainkey", "protonmail"), true);
  });

  it("não confunde um seletor com o fim de outro", () => {
    assert.equal(paginaCitaSeletor("xs1._domainkey", "s1"), false);
    assert.equal(paginaCitaSeletor("protonmail2._domainkey", "protonmail"), false);
    assert.equal(paginaCitaSeletor("protonmail2._domainkey", "protonmail2"), true);
    // Letra, dígito, hífen ou sublinhado antes do seletor: cada um, sozinho, faz outro nome.
    for (const antes of ["x", "9", "-", "_"]) {
      assert.equal(paginaCitaSeletor(`${antes}s1._domainkey`, "s1"), false, antes);
    }
    for (const antes of [" ", ".", "`", "/"]) {
      assert.equal(paginaCitaSeletor(`a${antes}s1._domainkey`, "s1"), true, antes);
    }
  });

  it("não acha o seletor só pelo nome solto, sem o `_domainkey`", () => {
    assert.equal(paginaCitaSeletor("o seletor google é o padrão", "google"), false);
  });

  it("trata o seletor como texto, não como expressão regular", () => {
    assert.equal(paginaCitaSeletor("axb._domainkey", "a.b"), false);
    assert.equal(paginaCitaSeletor("a.b._domainkey", "a.b"), true);
  });
});

describe("paginaCitaTamanho", () => {
  it("acha 2048 como número solto, também colado a bits", () => {
    assert.equal(paginaCitaTamanho("Do You Need 2048-bit DKIM?"), true);
    assert.equal(paginaCitaTamanho("chave de 2048 bits"), true);
  });

  it("não acha 2048 dentro de outro número", () => {
    assert.equal(paginaCitaTamanho("pedido 120489"), false);
    // Um dígito de um lado só: cada lado tem a sua guarda.
    assert.equal(paginaCitaTamanho("pedido 12048"), false);
    assert.equal(paginaCitaTamanho("pedido 20481"), false);
    assert.equal(paginaCitaTamanho("chave de 1024 bits"), false);
  });
});

describe("estaVelha", () => {
  const agora = new Date("2027-11-01T00:00:00Z");

  it("é velha depois de um ano", () => {
    assert.equal(estaVelha("2026-10-31", agora), true);
  });

  it("365 dias exatos ainda não é velha; um milissegundo depois, é", () => {
    assert.equal(estaVelha("2026-11-01", agora), false);
    assert.equal(estaVelha("2026-11-01", new Date(agora.getTime() + 1)), true);
  });

  it("não é velha dentro de um ano", () => {
    assert.equal(estaVelha("2026-11-02", agora), false);
    assert.equal(estaVelha("2027-10-31", agora), false);
  });
});

// ---------------------------------------------------------------------------
// CONFERÊNCIA
// ---------------------------------------------------------------------------

describe("conferirTudo", () => {
  const agora = new Date("2026-11-01T00:00:00Z");

  it("dá ok para tudo quando as páginas abrem e citam os seletores", async () => {
    const { buscar } = criarBuscar();
    const resultado = await conferirTudo({ buscar, agora });

    assert.equal(resultado.linhas.length, TOTAL_DE_LINHAS);
    assert.ok(resultado.linhas.every((linha) => linha.veredito === "ok"));
    assert.deepEqual(resultado.avisos, []);
  });

  it("abre cada endereço uma vez só", async () => {
    const { buscar, pedidos } = criarBuscar();
    await conferirTudo({ buscar, agora });

    const distintos = new Set([
      ...SELETORES_COMUNS.map((item) => item.documentacao),
      ...CHAVES_FIXAS.map((item) => item.documentacao),
      ...ORIENTACOES.map((item) => item.documentacao),
    ]);
    assert.equal(pedidos.length, distintos.size);
    assert.equal(new Set(pedidos).size, pedidos.length);
  });

  it("dá falha para o link quebrado, em todos os seletores que o usam", async () => {
    const quebrado = SELETORES_COMUNS[3]?.documentacao ?? "";
    const { buscar } = criarBuscar({ [quebrado]: 404 });
    const resultado = await conferirTudo({ buscar, agora });

    const falhos = resultado.linhas.filter((linha) => linha.veredito === "falha");
    assert.deepEqual(
      falhos.map((linha) => linha.url),
      SELETORES_COMUNS.filter((item) => item.documentacao === quebrado).map(() => quebrado),
    );
    assert.ok(falhos.length >= 1);
  });

  it("dá falha para a página que abriu mas não cita mais o seletor", async () => {
    const alvo = SELETORES_COMUNS.find((item) => item.seletor === "resend");
    assert.ok(alvo);
    const { buscar } = criarBuscar({}, { [alvo.documentacao]: "página sem o nome do registro" });
    const resultado = await conferirTudo({ buscar, agora });

    assert.equal(vereditoDe(resultado, "resend"), "falha");
    assert.equal(vereditoDe(resultado, "google"), "ok");
  });

  it("dá falha para a página de chave fixa que abriu mas não fala mais de 2048 bits", async () => {
    const [alvo] = CHAVES_FIXAS;
    assert.ok(alvo);
    const { buscar } = criarBuscar({}, { [alvo.documentacao]: "página sobre outro assunto" });
    const resultado = await conferirTudo({ buscar, agora });

    assert.equal(vereditoDe(resultado, `${alvo.seletor} (chave fixa)`), "falha");
    assert.equal(vereditoDe(resultado, alvo.seletor), "ok");
  });

  it("dá inconclusivo, não falha, quando o site barra o robô ou está fora do ar", async () => {
    const [primeiro, segundo] = [SELETORES_COMUNS[0], ORIENTACOES[0]];
    assert.ok(primeiro && segundo);
    const { buscar } = criarBuscar({ [primeiro.documentacao]: 403, [segundo.documentacao]: 503 });
    const resultado = await conferirTudo({ buscar, agora });

    assert.equal(vereditoDe(resultado, primeiro.seletor), "inconclusivo");
    assert.equal(vereditoDe(resultado, segundo.provedor), "inconclusivo");
    assert.equal(resultado.linhas.filter((linha) => linha.veredito === "falha").length, 0);
  });

  it("dá falha para erro de rede e inconclusivo para tempo esgotado", async () => {
    const [primeiro, segundo] = [SELETORES_COMUNS[0], ORIENTACOES[0]];
    assert.ok(primeiro && segundo);
    const tempo = new Error("demorou");
    tempo.name = "TimeoutError";
    const { buscar } = criarBuscar({
      [primeiro.documentacao]: new TypeError("fetch failed"),
      [segundo.documentacao]: tempo,
    });
    const resultado = await conferirTudo({ buscar, agora });

    assert.equal(vereditoDe(resultado, primeiro.seletor), "falha");
    assert.equal(vereditoDe(resultado, segundo.provedor), "inconclusivo");
  });

  it("avisa o item cuja data de conferência passou de um ano", async () => {
    const { buscar } = criarBuscar();
    const resultado = await conferirTudo({ buscar, agora: new Date("2028-01-01T00:00:00Z") });

    assert.deepEqual(resultado.avisos, [
      ...SELETORES_COMUNS.map((i) => `${i.seletor}: conferido em ${i.conferido}, reabra a página`),
      ...CHAVES_FIXAS.map(
        (i) => `${i.seletor} (chave fixa): conferido em ${i.conferido}, reabra a página`,
      ),
      ...ORIENTACOES.map((i) => `${i.provedor}: conferido em ${i.conferido}, reabra a página`),
    ]);
  });

  it("dá cada linha com o nome, o endereço e o detalhe do status", async () => {
    const { buscar } = criarBuscar();
    const resultado = await conferirTudo({ buscar, agora });

    assert.deepEqual(resultado.linhas, linhasOk());
  });

  it("diz por que a página que abriu falhou, e a de chave fixa barrada fica inconclusiva", async () => {
    const seletor = SELETORES_COMUNS.find((item) => item.seletor === "resend");
    const [fixa] = CHAVES_FIXAS;
    const [orientacao] = ORIENTACOES;
    assert.ok(seletor && fixa && orientacao);
    const { buscar } = criarBuscar(
      { [fixa.documentacao]: 403, [orientacao.documentacao]: 410 },
      { [seletor.documentacao]: "página sem o nome do registro" },
    );
    const resultado = await conferirTudo({ buscar, agora });
    const linha = (/** @type {string} */ nome) => resultado.linhas.find((l) => l.nome === nome);

    assert.deepEqual(linha("resend"), {
      nome: "resend",
      url: seletor.documentacao,
      veredito: "falha",
      detalhe: "a página abriu, mas não cita mais o seletor",
    });
    assert.deepEqual(linha(`${fixa.seletor} (chave fixa)`), {
      nome: `${fixa.seletor} (chave fixa)`,
      url: fixa.documentacao,
      veredito: "inconclusivo",
      detalhe: "HTTP 403",
    });
    assert.deepEqual(linha(orientacao.provedor), {
      nome: orientacao.provedor,
      url: orientacao.documentacao,
      veredito: "falha",
      detalhe: "HTTP 410",
    });
  });

  it("dá o detalhe da página de chave fixa que não fala mais de 2048 bits", async () => {
    const [fixa] = CHAVES_FIXAS;
    assert.ok(fixa);
    const { buscar } = criarBuscar({}, { [fixa.documentacao]: "página sobre outro assunto" });
    const resultado = await conferirTudo({ buscar, agora });

    assert.deepEqual(
      resultado.linhas.find((l) => l.nome === `${fixa.seletor} (chave fixa)`),
      {
        nome: `${fixa.seletor} (chave fixa)`,
        url: fixa.documentacao,
        veredito: "falha",
        detalhe: "a página abriu, mas não fala mais de 2048 bits",
      },
    );
  });
});

describe("lerPagina", () => {
  it("pede seguindo redirecionamentos, com o agente, o accept e o prazo de 20 s", async (t) => {
    const prazos = t.mock.method(AbortSignal, "timeout");
    const { buscar, opcoes } = criarBuscar();
    await lerPagina("https://exemplo.com/doc", buscar);

    const [{ signal, ...resto } = {}] = opcoes;
    assert.deepEqual(resto, {
      redirect: "follow",
      headers: {
        "user-agent": "dmarc-facil-conferir-links (+https://github.com/ryanvmorais/dmarc-facil)",
        accept: "text/html,text/markdown,*/*",
      },
    });
    assert.deepEqual(
      prazos.mock.calls.map((c) => c.arguments),
      [[20_000]],
    );
    assert.equal(signal, prazos.mock.calls[0]?.result);
  });

  it("devolve o texto só quando a página abriu, e o detalhe de cada caso", async () => {
    const tempo = new Error("demorou");
    tempo.name = "TimeoutError";
    const { buscar } = criarBuscar(
      {
        "https://a/404": 404,
        "https://a/rede": new TypeError("fetch failed"),
        "https://a/tempo": tempo,
      },
      { "https://a/ok": "corpo" },
    );

    assert.deepEqual(await lerPagina("https://a/ok", buscar), {
      veredito: "ok",
      detalhe: "HTTP 200",
      texto: "corpo",
    });
    assert.deepEqual(await lerPagina("https://a/404", buscar), {
      veredito: "falha",
      detalhe: "HTTP 404",
    });
    assert.deepEqual(await lerPagina("https://a/rede", buscar), {
      veredito: "falha",
      detalhe: "não foi possível abrir o endereço",
    });
    assert.deepEqual(await lerPagina("https://a/tempo", buscar), {
      veredito: "inconclusivo",
      detalhe: "tempo esgotado",
    });
  });
});

// ---------------------------------------------------------------------------
// LINHA DE COMANDO
// ---------------------------------------------------------------------------

const RAIZ = fileURLToPath(new URL("../", import.meta.url));
const SCRIPT = join(RAIZ, "scripts", "conferir-links-dkim.mjs");
const FETCH_FALSO = pathToFileURL(join(RAIZ, "test", "ajudas", "fetch-falso.js")).href;
// Um dia em que nenhum item da lista passou de um ano, e um em que todos passaram.
const HOJE = "2026-12-01T00:00:00Z";
const DAQUI_A_ANOS = "2030-01-01T00:00:00Z";

/**
 * As linhas do site em que tudo abre e cita o que deve, com um status trocado na página do
 * primeiro seletor (como faz o modo `links-*` de `ajudas/fetch-falso.js`).
 *
 * @param {number} [status] - O status da página do primeiro seletor.
 * @returns {Array<{ nome: string, url: string, veredito: string, detalhe: string }>} As linhas.
 */
// `function`, e não arrow: o `describe("conferirTudo")`, mais acima, também a usa (hoisting).
function linhasOk(status = 200) {
  const alvo = SELETORES_COMUNS[0]?.documentacao;
  const veredito = (/** @type {string} */ url) =>
    url !== alvo || status === 200 ? "ok" : status === 404 ? "falha" : "inconclusivo";
  const linha = (/** @type {string} */ nome, /** @type {string} */ url) => ({
    nome,
    url,
    veredito: veredito(url),
    detalhe: `HTTP ${url === alvo ? status : 200}`,
  });
  return [
    ...SELETORES_COMUNS.map((i) => linha(i.seletor, i.documentacao)),
    ...CHAVES_FIXAS.map((i) => linha(`${i.seletor} (chave fixa)`, i.documentacao)),
    ...ORIENTACOES.map((i) => linha(i.provedor, i.documentacao)),
  ];
}

const SIMBOLOS = { ok: "✔", falha: "✖", inconclusivo: "?" };

/**
 * @param {string} modo - O `FETCH_FALSO` (`links-ok`, `links-quebrado`, `links-barrado`).
 * @param {string} relogio - O `RELOGIO_FALSO`.
 * @param {string} [resumo] - O `GITHUB_STEP_SUMMARY`; sem ele, a variável não existe.
 * @returns {import("node:child_process").SpawnSyncReturns<string>} O resultado.
 */
const executar = (modo, relogio, resumo) => {
  // O resumo do run de quem roda os testes (no CI, o do próprio job) nunca chega ao filho.
  const ambiente = { ...process.env };
  delete ambiente["GITHUB_STEP_SUMMARY"];
  return spawnSync(process.execPath, ["--import", FETCH_FALSO, SCRIPT], {
    cwd: RAIZ,
    encoding: "utf8",
    env: {
      ...ambiente,
      FETCH_FALSO: modo,
      RELOGIO_FALSO: relogio,
      ...(resumo === undefined ? {} : { GITHUB_STEP_SUMMARY: resumo }),
    },
  });
};

/**
 * @param {ReturnType<typeof linhasOk>} linhas - As linhas esperadas.
 * @returns {string[]} O que o script imprime para elas, com as anotações do GitHub.
 */
const saidaDe = (linhas) =>
  linhas.flatMap((l) => {
    const texto = `${l.nome}: ${l.detalhe} (${l.url})`;
    const simbolo = SIMBOLOS[/** @type {keyof typeof SIMBOLOS} */ (l.veredito)];
    if (l.veredito === "falha") {
      return [`${simbolo} ${texto}`, `::error title=Link DKIM::${texto}`];
    }
    if (l.veredito === "inconclusivo") {
      return [`${simbolo} ${texto}`, `::warning title=Link DKIM::${texto}`];
    }
    return [`${simbolo} ${texto}`];
  });

describe("conferir-links-dkim.mjs na linha de comando", () => {
  it("tudo abre: sai com 0, imprime cada linha e escreve o resumo", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "conferir-links-"));
    try {
      const resumo = join(pasta, "resumo.md");
      const r = executar("links-ok", HOJE, resumo);

      assert.equal(r.stderr, "");
      assert.equal(r.status, 0);
      assert.equal(r.stdout, [...saidaDe(linhasOk()), ""].join("\n"));
      assert.equal(
        await readFile(resumo, "utf8"),
        [
          "| | Item | Resultado | Endereço |",
          "| --- | --- | --- | --- |",
          ...linhasOk().map((l) => `| ✔ | ${l.nome} | ${l.detalhe} | ${l.url} |`),
          "",
        ].join("\n"),
      );
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });

  it("link quebrado: sai com 1 e anota o erro em cada seletor que o usa", () => {
    const r = executar("links-quebrado", HOJE);

    assert.equal(r.status, 1);
    assert.equal(r.stdout, [...saidaDe(linhasOk(404)), ""].join("\n"));
    assert.match(r.stdout, /^::error title=Link DKIM::/m);
  });

  it("site que barra o robô: sai com 0, só com o aviso", () => {
    const r = executar("links-barrado", HOJE);

    assert.equal(r.status, 0);
    assert.equal(r.stdout, [...saidaDe(linhasOk(403)), ""].join("\n"));
    assert.match(r.stdout, /^::warning title=Link DKIM::/m);
  });

  it("data de conferência velha: avisa cada item, sem mudar o código de saída", () => {
    const r = executar("links-ok", DAQUI_A_ANOS, "");
    const velhas = r.stdout
      .split("\n")
      .filter((l) => l.startsWith("::warning title=Conferência velha::"));

    assert.equal(r.stderr, "");
    assert.equal(r.status, 0);
    assert.equal(velhas.length, TOTAL_DE_LINHAS);
    assert.equal(
      velhas[0],
      `::warning title=Conferência velha::${SELETORES_COMUNS[0]?.seletor}: conferido em ${SELETORES_COMUNS[0]?.conferido}, reabra a página`,
    );
  });

  it("importado por outro módulo, não roda a conferência", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "conferir-links-"));
    try {
      const importador = join(pasta, "importador.mjs");
      const importar = `import ${JSON.stringify(pathToFileURL(SCRIPT).href)};`;
      await writeFile(importador, `${importar}\n`);
      for (const argumentos of [[importador], ["--input-type=module", "-e", importar]]) {
        const r = spawnSync(process.execPath, ["--import", FETCH_FALSO, ...argumentos], {
          cwd: RAIZ,
          encoding: "utf8",
          env: { ...process.env, FETCH_FALSO: "proibido" },
        });

        assert.equal(r.stderr, "", argumentos.join(" "));
        assert.equal(r.stdout, "", argumentos.join(" "));
        assert.equal(r.status, 0, argumentos.join(" "));
      }
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });
});
