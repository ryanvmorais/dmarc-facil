/**
 * @file Troca o `fetch` (e, se pedido, o relógio) de um processo filho, para os testes rodarem os
 * scripts de `scripts/` por inteiro, linha de comando inclusive, sem rede.
 *
 * Entra com `node --import ./test/ajudas/fetch-falso.js scripts/<script>.mjs`. A variável
 * `FETCH_FALSO` escolhe o site; `RELOGIO_FALSO` (data ISO) fixa o `new Date()` sem argumento e o
 * `Date.now()`. Sem `FETCH_FALSO` (quando o próprio `node --test` carrega este arquivo como
 * teste), não faz nada; com um valor desconhecido, para o processo em vez de ir à rede.
 */

// @ts-check

const modo = process.env["FETCH_FALSO"];

/**
 * O site do `conferir-links-dkim.mjs`: toda página cita todos os seletores e os 2048 bits, menos
 * a do primeiro seletor, que responde com `status` quando ele é dado.
 *
 * @param {number} [status] - O status da página do primeiro seletor.
 * @returns {Promise<typeof fetch>} O `fetch` falso.
 */
const siteDosLinks = async (status) => {
  const { SELETORES_COMUNS } = await import("../../public/js/seletores-dkim.js");
  const corpo = [
    ...SELETORES_COMUNS.map((item) => `${item.seletor}._domainkey.exemplo.com`),
    "chave de 2048 bits",
  ].join(" ");
  const alvo = SELETORES_COMUNS[0]?.documentacao;
  return /** @type {typeof fetch} */ (
    async (/** @type {string | URL | Request} */ entrada) =>
      new Response(corpo, { status: String(entrada) === alvo ? (status ?? 200) : 200 })
  );
};

if (modo !== undefined) {
  // Antes de qualquer `await`: até o site falso ficar pronto, nenhum pedido vai à rede real. Se
  // algo importado aqui rodar o script antes da hora, ele falha alto em vez de ir à rede.
  globalThis.fetch = async () => {
    throw new Error("fetch chamado antes do site falso ficar pronto");
  };
  const relogio = process.env["RELOGIO_FALSO"];
  if (relogio !== undefined) {
    const Real = Date;
    const agora = Real.parse(relogio);
    globalThis.Date = /** @type {DateConstructor} */ (
      class extends Real {
        /** @param {...number} argumentos - Os do `Date` real; sem nenhum, o relógio falso. */
        constructor(...argumentos) {
          if (argumentos.length === 0) {
            super(agora);
          } else {
            super(.../** @type {[number, number]} */ (argumentos));
          }
        }

        static now() {
          return agora;
        }
      }
    );
  }

  if (modo.startsWith("hospedagem-")) {
    // A pausa do `--aguardar` não gasta tempo de verdade: adianta o relógio, que só anda com
    // ela, e segue.
    let agora = Date.now();
    Date.now = () => agora;
    globalThis.setTimeout = /** @type {typeof setTimeout} */ (
      /** @type {unknown} */ (
        (/** @type {() => void} */ seguir, /** @type {number} */ ms) => {
          agora += ms;
          setImmediate(seguir);
        }
      )
    );
  }

  if (
    modo === "hospedagem-integra" ||
    modo === "hospedagem-quebrada" ||
    modo === "hospedagem-atrasada"
  ) {
    const { criarBuscar, resposta, arquivo } = await import("./site-falso.js");
    // Na atrasada, a página inicial é a da versão anterior nas duas primeiras vezes.
    let anteriores = 2;
    const atrasada = criarBuscar(async (url) =>
      url.pathname === "/" && url.protocol === "https:" && anteriores-- > 0
        ? resposta("versão anterior", 200, { "content-type": "text/html" })
        : undefined,
    );
    globalThis.fetch =
      modo === "hospedagem-atrasada"
        ? atrasada
        : modo === "hospedagem-integra"
          ? criarBuscar()
          : // A página inicial com outro Referrer-Policy, e duas barras verticais no valor: o resumo
            // em tabela Markdown tem de escapá-la.
            criarBuscar(async (url) =>
              url.pathname === "/" && url.protocol === "https:"
                ? resposta(await arquivo("index.html"), 200, {
                    "content-type": "text/html",
                    "referrer-policy": "origin|strict-origin|unsafe-url",
                  })
                : undefined,
            );
  } else if (modo === "proibido") {
    // Para o teste de que importar o script não o executa: qualquer pedido é um erro.
    globalThis.fetch = async () => {
      throw new Error("este processo não pode pedir nada");
    };
  } else if (modo === "links-ok") {
    globalThis.fetch = await siteDosLinks();
  } else if (modo === "links-quebrado") {
    globalThis.fetch = await siteDosLinks(404);
  } else if (modo === "links-barrado") {
    globalThis.fetch = await siteDosLinks(403);
  } else {
    throw new Error(`FETCH_FALSO desconhecido: ${modo}`);
  }
}
