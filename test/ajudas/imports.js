/**
 * @file Os `import` de um módulo, lidos do código como texto: quem um arquivo de `public/js/`
 * carrega.
 *
 * Dois testes dependem dele: `textos-injecao.test.js` (nenhum módulo importa o catálogo de um
 * idioma), que também testa cada forma de `import` que ele precisa ver, e
 * `modulos-por-pagina.test.js` (o que cada página alcança).
 */

// @ts-check

// Toda forma de importar: `import x from "a"` (também em várias linhas), `export { x } from "a"`,
// `import "a"` só pelo efeito e `import("a")`. O caminho não tem espaço nem vírgula: sem isso, um
// texto que termina em "from" contaria como import do que vem depois dele.
const PADRAO_IMPORT = /\b(?:from|import)\s*\(?\s*["']([^"'\s,]+)["']/g;

/**
 * Tira os comentários, para que o `@typedef {import("...")}` do JSDoc (só tipo, nada é carregado)
 * não conte como import.
 *
 * @param {string} fonte - Código de um módulo.
 * @returns {string} O código sem comentários de bloco e sem linhas de comentário.
 */
const semComentarios = (fonte) =>
  fonte.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/**
 * @param {string} fonte - Código de um módulo.
 * @returns {string[]} O caminho de cada import, como está escrito.
 */
export const importsDe = (fonte) =>
  Array.from(semComentarios(fonte).matchAll(PADRAO_IMPORT), (achado) => achado[1] ?? "");
