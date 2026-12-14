/**
 * @file Texto pronto para a tela: o valor encaixado numa frase do catálogo, o texto de terceiros
 * cortado e limpo, e a frase partida em texto e código.
 *
 * Mora num módulo próprio porque vários lados precisam dele: `textos/resolver.js` (a frase de cada
 * motivo de recusa, com o `{valor}`), `apresentacao.js` (as frases dos cartões) e `desenho.js` (os
 * trechos em fonte monoespaçada). Se ficasse em `apresentacao.js`, que já importa
 * `textos/resolver.js`, os dois se importariam em círculo, e quem só quer cortar um texto
 * carregaria junto os leitores de DNS (ADR-2 da spec 009).
 *
 * É puro: sem DOM, sem rede.
 */

// @ts-check

/** @typedef {{ texto: string, cortado: boolean }} TextoCortado */
/** @typedef {{ texto: string, codigo: boolean }} Trecho */

// ---------------------------------------------------------------------------
// LIMITES DO TEXTO DE TERCEIROS
// ---------------------------------------------------------------------------

// Caracteres de controle e de inversão de sentido de escrita (U+202A a 202E, U+2066 a 2069)
// disfarçam texto: viram um marcador visível em vez de mudar a leitura do que está em volta.
const PADRAO_CONTROLE = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;
export const MARCADOR = "�";
const RETICENCIAS = "…";

// ---------------------------------------------------------------------------
// TEXTO
// ---------------------------------------------------------------------------

/**
 * Troca `{nome}` pelos valores. Os valores entram como estão e não são expandidos de novo.
 *
 * @param {string} modelo - Texto com marcadores `{nome}`.
 * @param {Record<string, string | number>} [valores] - Valor de cada marcador.
 * @returns {string} O texto montado; marcador sem valor vira vazio.
 */
export const preencher = (modelo, valores = {}) =>
  modelo.replace(/\{([a-z]+)\}/g, (_, nome) => String(valores[nome] ?? ""));

/**
 * Corta um texto de terceiros e troca os caracteres de controle por um marcador visível.
 *
 * @param {string} texto - O texto original (um registro TXT, um detalhe, um seletor digitado).
 * @param {number} maximo - Quantos caracteres cabem.
 * @returns {TextoCortado} O texto limpo, com reticências no fim se foi cortado.
 */
export const cortarTexto = (texto, maximo) => {
  const limpo = String(texto).replace(PADRAO_CONTROLE, MARCADOR);
  // `Array.from` conta pontos de código, para não partir um emoji ao meio.
  const pontos = Array.from(limpo);
  if (pontos.length <= maximo) {
    return { texto: limpo, cortado: false };
  }
  return { texto: pontos.slice(0, maximo).join("") + RETICENCIAS, cortado: true };
};

/**
 * Parte um texto do catálogo em trechos de texto e de código (o que está entre crases).
 *
 * @param {string} texto - Texto com trechos entre crases.
 * @returns {Trecho[]} Os trechos, na ordem. Crase sem par deixa o resto como texto.
 */
export const partirCodigo = (texto) => {
  const partes = texto.split("`");
  // Número par de partes = número ímpar de crases: a última não fechou e vale como texto.
  const semPar = partes.length % 2 === 0;
  return partes
    .map((parte, indice) => ({
      texto: parte,
      codigo: indice % 2 === 1 && !(semPar && indice === partes.length - 1),
    }))
    .filter((trecho) => trecho.texto !== "");
};
