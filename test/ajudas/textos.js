/**
 * @file O catálogo de textos que os testes passam às funções de apresentação (ADR-3 da spec 008).
 *
 * As funções que escolhem texto recebem o catálogo como primeiro parâmetro, em vez de o
 * importarem; este arquivo entrega os catálogos dos idiomas. `textos` é o português, o mesmo da
 * página em português, para os testes que conferem a frase; os testes que só precisam de "um
 * catálogo" usam o mesmo. `catalogos` traz os dois idiomas, para os testes que rodam em cada um, e
 * `catalogosCabecalho` é o mesmo para a análise de cabeçalho (spec 009).
 *
 * `FERRAMENTAS` é a lista de todos os catálogos do site: os testes de paridade, de injeção e da
 * fonte dos títulos a percorrem, e `paridade-textos.test.js` falha se um catálogo de `public/js/`
 * não estiver nela.
 */

// @ts-check

import { textos as cabecalhoEn } from "../../public/js/cabecalho/textos/en.js";
import { textos as cabecalhoPt } from "../../public/js/cabecalho/textos/pt.js";
import { textos as textosEn } from "../../public/js/textos/en/index.js";
import { textos } from "../../public/js/textos/pt/index.js";

export { textos };

/** @type {Record<"pt" | "en", import("../../public/js/textos/tipos.js").Textos>} */
export const catalogos = { pt: textos, en: textosEn };

/** @type {Record<"pt" | "en", import("../../public/js/cabecalho/textos/tipos.js").Textos>} */
export const catalogosCabecalho = { pt: cabecalhoPt, en: cabecalhoEn };

/**
 * Um catálogo por ferramenta. O português, o primeiro de `catalogos`, é a referência. `arquivo` é
 * onde ele mora, com o idioma no lugar de `*`, e `minimo` garante que os testes tenham o que olhar.
 *
 * @type {Array<{
 *   nome: string, arquivo: string, minimo: number, catalogos: Record<"pt" | "en", unknown>
 * }>}
 */
export const FERRAMENTAS = [
  { nome: "verificação", arquivo: "textos/*/index.js", minimo: 100, catalogos },
  {
    nome: "cabeçalho",
    arquivo: "cabecalho/textos/*.js",
    minimo: 80,
    catalogos: catalogosCabecalho,
  },
];
