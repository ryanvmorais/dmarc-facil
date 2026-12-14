/**
 * @file As folhas de estilo de `public/css/`, para os testes que leem o CSS como texto.
 *
 * O CSS do site está em mais de uma folha (ADR-2 da spec 009). Um teste que lesse uma delas pelo
 * nome aprovaria um tamanho fora da escala ou uma cor fixa escrita na outra, então a lista vem da
 * pasta, e `lerFolhas` falha se uma página carrega uma folha que não foi lida.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";

const PUBLIC = new URL("../../public/", import.meta.url);

// A folha comum: as páginas a carregam primeiro, e é dela que vêm os tokens e a base.
const COMUM = "pagina.css";

/**
 * Os nomes das folhas que um HTML carrega, na ordem.
 *
 * @param {string} html - O HTML da página.
 * @returns {string[]} Os nomes, sem a pasta.
 */
export const folhasDe = (html) =>
  [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((achado) =>
    (achado[1] ?? "").replace(/^\/css\//, ""),
  );

/**
 * Lê todas as folhas de uma pasta `public/`, com a comum na frente, como nas páginas.
 *
 * @param {URL} [publico=PUBLIC] - A pasta, com barra no fim (o teste do ajudante usa outra).
 * @returns {Promise<Map<string, string>>} O nome de cada folha e o conteúdo dela.
 * @throws {assert.AssertionError} Se uma página carrega uma folha que não está entre as lidas, ou se
 *   nenhuma página foi achada.
 */
export const lerFolhas = async (publico = PUBLIC) => {
  const nomes = (await readdir(new URL("css/", publico)))
    .filter((nome) => nome.endsWith(".css"))
    .sort((a, b) => Number(b === COMUM) - Number(a === COMUM) || a.localeCompare(b));
  const paginas = (await readdir(publico, { recursive: true })).filter((nome) =>
    nome.endsWith(".html"),
  );
  assert.ok(paginas.length > 0, "não achei nenhuma página");
  for (const pagina of paginas) {
    /** @type {string} */
    const html = await readFile(new URL(pagina.replaceAll("\\", "/"), publico), "utf8");
    for (const folha of folhasDe(html)) {
      assert.ok(nomes.includes(folha), `${pagina} carrega ${folha}, que não foi lida`);
    }
  }
  return new Map(
    await Promise.all(
      nomes.map(
        async (nome) =>
          /** @type {[string, string]} */ ([
            nome,
            await readFile(new URL(`css/${nome}`, publico), "utf8"),
          ]),
      ),
    ),
  );
};

/**
 * Todas as folhas num texto só, na ordem de `lerFolhas`.
 *
 * @returns {Promise<string>} O CSS do site.
 */
export const lerCss = async () => [...(await lerFolhas()).values()].join("\n");
