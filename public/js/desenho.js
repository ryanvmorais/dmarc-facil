/**
 * @file Desenho: as peças que as páginas do site desenham do mesmo jeito.
 *
 * Só o que não depende de nenhuma ferramenta: achar um elemento, criar um nó, o texto com trechos
 * de código, o selo e a ida ao resultado. O que uma ferramenta decide mostrar fica na página dela.
 * A lista do que é comum é fechada (ADR-2 da spec 009): `test/modulos-por-pagina.test.js` segue os
 * `import` de cada entrada, e este módulo só importa `dom.js` e `preencher.js`.
 *
 * Usa o `document`, mas não faz nada ao ser importado. Todo nó nasce de `criar` (dom.js), que só
 * usa `textContent`.
 */

// @ts-check

import { criar } from "./dom.js";
import { partirCodigo } from "./preencher.js";

/** @typedef {import("./selo.js").Selo} Selo */

// ---------------------------------------------------------------------------
// CONSTANTES
// ---------------------------------------------------------------------------

// Traços de cada ícone do selo (viewBox 14x14, traço de 2): a forma distingue os quatro
// estados também para quem não vê a cor (RF-07 da spec 006).
const ICONES_SELO = {
  ok: "M2.5 7.5l3 3 6-7",
  atencao: "M7 1.5L13 12H1Z",
  problema: "M3.5 3.5l7 7M10.5 3.5l-7 7",
  "nao-verificado": "M3 7h8",
};

// ---------------------------------------------------------------------------
// ELEMENTO DA PÁGINA
// ---------------------------------------------------------------------------

/**
 * @template {HTMLElement} T
 * @param {string} id - O `id` de um elemento do index.html.
 * @returns {T} O elemento.
 * @throws {Error} Se o index.html não o tem (erro de programação).
 */
export const pegar = (id) => {
  const elemento = document.getElementById(id);
  if (elemento === null) {
    throw new Error(`Faltou #${id} no index.html.`);
  }
  return /** @type {T} */ (elemento);
};

// ---------------------------------------------------------------------------
// DESENHO
// ---------------------------------------------------------------------------

/**
 * @param {string} tag - Tag da lista de `criar`.
 * @param {Record<string, string | number | boolean | null | undefined>} [atributos] - Atributos.
 * @param {Parameters<typeof criar>[3]} [filhos] - Filhos.
 * @returns {Element} O elemento.
 */
export const c = (tag, atributos, filhos) => criar(document, tag, atributos, filhos);

/**
 * Texto do catálogo com os trechos entre crases em fonte monoespaçada.
 *
 * @param {string} texto - O texto.
 * @returns {Array<Node | string>} Texto e elementos `code`.
 */
export const trechos = (texto) =>
  partirCodigo(texto).map((trecho) =>
    trecho.codigo ? c("code", { class: "codigo" }, trecho.texto) : trecho.texto,
  );

/**
 * @param {string} tracado - O traço do ícone (atributo `d`).
 * @param {boolean} [comoEnfeite=true] - Se o ícone é decorativo.
 * @returns {Element} O `<svg>`.
 */
export const icone = (tracado, comoEnfeite = true) =>
  c(
    "svg",
    {
      viewBox: "0 0 14 14",
      width: 14,
      height: 14,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": comoEnfeite ? "true" : null,
      focusable: "false",
    },
    [c("path", { d: tracado })],
  );

/**
 * @param {Selo} selo - O selo.
 * @returns {Element} O selo: ícone e palavra.
 */
export const desenharSelo = (selo) =>
  c("span", { class: `selo selo-${selo.estado}` }, [icone(ICONES_SELO[selo.estado]), selo.texto]);

// ---------------------------------------------------------------------------
// IDA AO RESULTADO
// ---------------------------------------------------------------------------

/**
 * Leva o foco ao título do resultado e a tela até ele, para os selos e o próximo passo aparecerem
 * sem nenhum gesto (ADR-15 da spec 006). Quando a pessoa já rolou durante a consulta, só o foco
 * muda: não se tira a página de quem lê. Quando o domínio não existe, vale a rolagem mínima do
 * próprio foco: o que falta corrigir é o campo, logo acima, e o aviso só precisa caber na tela.
 *
 * @param {{
 *   focus(opcoes?: FocusOptions): void, scrollIntoView(opcoes: ScrollIntoViewOptions): void
 * }} titulo - O título do resultado.
 * @param {{ inexistente: boolean, rolou: boolean, semMovimento: boolean }} situacao - Se o DNS não
 *   conhece o domínio, se a página rolou desde o envio e se o visitante pediu menos movimento.
 */
export const irAoResultado = (titulo, { inexistente, rolou, semMovimento }) => {
  if (inexistente) {
    titulo.focus();
    return;
  }
  titulo.focus({ preventScroll: true });
  if (rolou) {
    return;
  }
  titulo.scrollIntoView({ block: "start", behavior: semMovimento ? "instant" : "smooth" });
};
