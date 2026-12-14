/**
 * @file Análise do cabeçalho colado: confere o tamanho, reconhece se é um cabeçalho e reúne o que
 * os leitores acharam (RF-02 da spec 009, ADR-1 e ADR-6).
 *
 * Devolve dados e códigos, nunca frase. É puro: sem DOM, sem rede.
 */

// @ts-check

import { lerAutenticacao } from "./autenticacao.js";
import { lerCaminho, lerData } from "./caminho.js";
import { lerCampos } from "./campos.js";
import { decodificar, lerEnderecos } from "./enderecos.js";

/** @typedef {import("./autenticacao.js").Registro} Registro */
/** @typedef {import("./caminho.js").Etapa} Etapa */
/** @typedef {import("./enderecos.js").CampoDeEndereco} CampoDeEndereco */
/** @typedef {import("./enderecos.js").Endereco} Endereco */
/** @typedef {"vazio" | "grande-demais" | "nao-reconhecido"} MotivoRecusa */
/**
 * `valor` só existe em `grande-demais`: quantos caracteres o texto tem.
 *
 * @typedef {{ ok: false, motivo: MotivoRecusa, valor?: number }} RecusaCabecalho
 */
/**
 * `assunto` e `instante` são os da mensagem, para a pessoa reconhecer qual é: ``null`` se faltam
 * ou se o horário não se lê.
 * `registros` traz os `Authentication-Results` de cima para baixo: o primeiro alimenta os selos.
 * `etapas` traz os `Received` na ordem em que aconteceram, que no texto é de baixo para cima.
 *
 * @typedef {{
 *   ok: true, assunto: string | null, instante: number | null, registros: Registro[],
 *   etapas: Etapa[], enderecos: Record<CampoDeEndereco, Endereco>, linhasIgnoradas: number,
 *   corpoIgnorado: boolean
 * }} Analise
 */

// ---------------------------------------------------------------------------
// LIMITES E CÓDIGOS
// ---------------------------------------------------------------------------

// 1 MB: cabe uma mensagem inteira com anexo pequeno, e um cabeçalho tem poucos KB. O limite conta
// caracteres; num cabeçalho, quase todo ASCII, dá no mesmo que contar bytes.
export const LIMITE_CARACTERES = 1_048_576;

/** @type {readonly MotivoRecusa[]} */
export const MOTIVOS = ["vazio", "grande-demais", "nao-reconhecido"];

// Os campos que a página mostra. Sem nenhum deles não há o que dizer, e uma frase com dois pontos
// (`Aviso: ...`) não passa por cabeçalho.
const CAMPOS_RECONHECIDOS = new Set([
  "authentication-results",
  "received",
  "from",
  "reply-to",
  "return-path",
]);

// ---------------------------------------------------------------------------
// ANÁLISE
// ---------------------------------------------------------------------------

/**
 * Analisa o texto colado.
 *
 * @param {string} texto - O que o visitante colou.
 * @returns {Analise | RecusaCabecalho} O que foi lido, ou o motivo da recusa. Nunca lança.
 */
export const analisarCabecalho = (texto) => {
  // O tamanho vem antes de qualquer leitura, até de saber se há algo escrito.
  if (texto.length > LIMITE_CARACTERES) {
    return { ok: false, motivo: "grande-demais", valor: texto.length };
  }
  if (texto.trim() === "") {
    return { ok: false, motivo: "vazio" };
  }

  const { campos, linhasIgnoradas, corpoIgnorado } = lerCampos(texto);
  if (!campos.some(({ nome }) => CAMPOS_RECONHECIDOS.has(nome))) {
    return { ok: false, motivo: "nao-reconhecido" };
  }
  const valoresDe = (/** @type {string} */ procurado) =>
    campos.filter(({ nome }) => nome === procurado).map(({ valor }) => valor);
  const registros = valoresDe("authentication-results").map(lerAutenticacao);
  // A norma só permite um de cada. Se houver mais, vale o de cima.
  const [assunto = ""] = valoresDe("subject");
  const [data = ""] = valoresDe("date");
  return {
    ok: true,
    assunto: decodificar(assunto).trim() || null,
    instante: lerData(data),
    registros,
    etapas: lerCaminho(valoresDe("received"), registros[0]?.servidor ?? null),
    enderecos: lerEnderecos({
      from: valoresDe("from"),
      replyTo: valoresDe("reply-to"),
      returnPath: valoresDe("return-path"),
    }),
    linhasIgnoradas,
    corpoIgnorado,
  };
};
