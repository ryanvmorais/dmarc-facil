/**
 * @file Um site falso feito com os arquivos reais de `public/`, para testar
 * `scripts/conferir-hospedagem.mjs` sem rede.
 *
 * O `fetch` falso serve cada arquivo com os cabeçalhos do `_headers` real e responde como a
 * hospedagem: 404 com a 404 mais próxima, a pasta sem a barra (`/en`) redirecionada para a com barra,
 * `http://` para `https://`. Um estrago opcional troca a resposta de um endereço, e cada pedido fica gravado
 * (endereço e opções), para os testes conferirem o que a conferência pediu e como.
 */

// @ts-check

import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// Este arquivo não importa o script: o `fetch-falso.js` o carrega antes do script, num processo
// em que o `argv[1]` é o próprio script, e importá-lo ali rodaria a conferência antes de o
// `fetch` ser trocado. O `_headers` é lido aqui com um leitor próprio, de propósito diferente do
// `lerCabecalhosEsperados`: o site falso não herda um defeito do código que ele testa.

export const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
export const PASTA = `${RAIZ}public`;
// O endereço da rota do `wrangler.json`, escrito à mão: o teste de `enderecoDaRota` compara.
export const ENDERECO = "https://dmarc-facil.ryanmorais.com.br/";

export const TEXTO_HEADERS = await readFile(`${PASTA}/_headers`, "utf8");

/**
 * @param {string} regra - A regra do `_headers` (`/*` ou `/fonts/*`).
 * @param {Map<string, string>} [herdados] - O que as regras de antes já mandaram.
 * @returns {Map<string, string>} Os cabeçalhos dela, com o nome em minúsculas, somados aos herdados
 *   menos os que a regra remove (`! Nome`).
 */
const cabecalhosDa = (regra, herdados = new Map()) => {
  const mapa = new Map(herdados);
  let atual = "";
  for (const linha of TEXTO_HEADERS.split("\n")) {
    const cabecalho = /^\s+([\w-]+):\s*(.*?)\s*$/.exec(linha);
    if (atual === regra && /^\s+!/.test(linha)) {
      mapa.delete(linha.replace("!", "").trim().toLowerCase());
    } else if (cabecalho === null) {
      atual = /^[/*\w]/.test(linha) ? linha.trim() : atual;
    } else if (atual === regra) {
      const [, nome = "", valor = ""] = cabecalho;
      const anterior = mapa.get(nome.toLowerCase());
      mapa.set(nome.toLowerCase(), anterior === undefined ? valor : `${anterior}, ${valor}`);
    }
  }
  return mapa;
};

export const GERAIS = cabecalhosDa("/*");
export const FONTES = cabecalhosDa("/fonts/*");
// As páginas de cabeçalho trocam a política geral pela delas (ADR-4 da spec 009).
/** @type {Record<string, Map<string, string>>} */
const DAS_PASTAS = {
  "/cabecalho-de-email/": cabecalhosDa("/cabecalho-de-email/*", GERAIS),
  "/en/email-header/": cabecalhosDa("/en/email-header/*", GERAIS),
};
export const FONTE = (await readdir(`${PASTA}/fonts`))
  .filter((f) => f.endsWith(".woff2"))
  .sort()[0];
// O que a Cloudflare põe na frente do `robots.txt` com o "Bot Preference Sync" ligado.
export const BLOCO_GERENCIADO = [
  "# As a condition of accessing this website, you agree to abide by the following",
  "# content signals:",
  "",
  "User-agent: *",
  "Content-Signal: search=yes,ai-train=no",
  "",
  "User-agent: GPTBot",
  "Disallow: /",
  "",
  "# END Cloudflare Managed Content",
  "",
].join("\n");
// O código é revalidado a cada visita, sem `max-age` (ADR-4): o padrão da plataforma para assets.
export const REVALIDAR = "public, max-age=0, must-revalidate";

/** @type {Record<string, { arquivo: string, tipo: string }>} */
const ROTAS = {
  "/": { arquivo: "index.html", tipo: "text/html; charset=utf-8" },
  "/en/": { arquivo: "en/index.html", tipo: "text/html; charset=utf-8" },
  "/cabecalho-de-email/": {
    arquivo: "cabecalho-de-email/index.html",
    tipo: "text/html; charset=utf-8",
  },
  "/en/email-header/": {
    arquivo: "en/email-header/index.html",
    tipo: "text/html; charset=utf-8",
  },
  "/js/cabecalho/entrada-pt.js": {
    arquivo: "js/cabecalho/entrada-pt.js",
    tipo: "text/javascript; charset=utf-8",
  },
  "/js/cabecalho/entrada-en.js": {
    arquivo: "js/cabecalho/entrada-en.js",
    tipo: "text/javascript; charset=utf-8",
  },
  "/css/cabecalho.css": { arquivo: "css/cabecalho.css", tipo: "text/css; charset=utf-8" },
  "/js/entrada-pt.js": { arquivo: "js/entrada-pt.js", tipo: "text/javascript; charset=utf-8" },
  "/js/entrada-en.js": { arquivo: "js/entrada-en.js", tipo: "text/javascript; charset=utf-8" },
  "/css/pagina.css": { arquivo: "css/pagina.css", tipo: "text/css; charset=utf-8" },
  "/css/verificacao.css": { arquivo: "css/verificacao.css", tipo: "text/css; charset=utf-8" },
  [`/fonts/${FONTE}`]: { arquivo: `fonts/${FONTE}`, tipo: "font/woff2" },
  "/robots.txt": { arquivo: "robots.txt", tipo: "text/plain; charset=utf-8" },
  "/sitemap.xml": { arquivo: "sitemap.xml", tipo: "application/xml" },
  "/.well-known/security.txt": {
    arquivo: ".well-known/security.txt",
    tipo: "text/plain; charset=utf-8",
  },
};

/**
 * @param {string} caminho - Caminho relativo a `public/`.
 * @returns {Promise<Uint8Array<ArrayBuffer>>} Os bytes do arquivo.
 */
export const arquivo = async (caminho) => new Uint8Array(await readFile(`${PASTA}/${caminho}`));

/**
 * @param {Uint8Array<ArrayBuffer> | string} corpo - Corpo da resposta.
 * @param {number} status - Status HTTP.
 * @param {Record<string, string>} cabecalhos - Cabeçalhos da resposta, além dos gerais.
 * @returns {Response} A resposta.
 */
export const resposta = (corpo, status, cabecalhos) =>
  new Response(corpo, { status, headers: { ...Object.fromEntries(GERAIS), ...cabecalhos } });

/**
 * @param {string} caminho - O caminho pedido.
 * @returns {Record<string, string>} A política da pasta, se o caminho está numa que troca a geral.
 */
export const politicaDaPasta = (caminho) => {
  const pasta = Object.keys(DAS_PASTAS).find((inicio) => caminho.startsWith(inicio));
  const politica = DAS_PASTAS[pasta ?? ""]?.get("content-security-policy");
  return politica === undefined ? {} : { "content-security-policy": politica };
};

/** @typedef {(url: URL) => Promise<Response | Error | undefined>} Estrago */
/** @typedef {{ url: string, opcoes: RequestInit | undefined }} Pedido */

/**
 * O site íntegro, com um estrago opcional.
 *
 * @param {Estrago} [estragar] - Recebe a URL pedida; devolve a resposta que a substitui, um
 *   erro a lançar (conexão recusada) ou `undefined` para deixar o site íntegro responder.
 * @param {Pedido[]} [pedidos] - Onde gravar cada pedido, na ordem em que chega.
 * @returns {typeof fetch} O `fetch` falso.
 */
export const criarBuscar = (estragar = async () => undefined, pedidos = []) =>
  /** @type {typeof fetch} */ (
    async (/** @type {string | URL | Request} */ entrada, /** @type {RequestInit} */ opcoes) => {
      pedidos.push({ url: String(entrada), opcoes });
      const url = new URL(String(entrada));
      const estrago = await estragar(url);
      if (estrago instanceof Error) {
        throw estrago;
      }
      if (estrago !== undefined) {
        return estrago;
      }
      if (url.protocol === "http:") {
        return new Response(null, { status: 301, headers: { location: `https://${url.host}/` } });
      }
      if (["/en", "/cabecalho-de-email", "/en/email-header"].includes(url.pathname)) {
        // A hospedagem manda a pasta sem a barra para a com barra (ADR-9 da spec 008).
        return new Response(null, { status: 308, headers: { location: `${url.pathname}/` } });
      }
      const politica = politicaDaPasta(url.pathname);
      const rota = ROTAS[url.pathname];
      if (rota === undefined && url.pathname.startsWith("/en/")) {
        // A 404 mais próxima do caminho: a em inglês, sob `/en/`.
        return resposta(await arquivo("en/404.html"), 404, {
          "content-type": "text/html",
          ...politica,
        });
      }
      if (rota === undefined) {
        // Inclui `/_headers`: a plataforma consome o arquivo e responde 404 como em qualquer
        // caminho que não existe.
        return resposta(await arquivo("404.html"), 404, {
          "content-type": "text/html",
          ...politica,
        });
      }
      const fonte = url.pathname.startsWith("/fonts/");
      return resposta(await arquivo(rota.arquivo), 200, {
        "content-type": rota.tipo,
        "cache-control": fonte ? (FONTES.get("cache-control") ?? "") : REVALIDAR,
        ...politica,
      });
    }
  );
