/**
 * @file Testes da divisão do CSS em folhas (ADR-2 da spec 009): cada página carrega só as folhas
 * que usa, nesta ordem, e os testes que leem o CSS como texto leem todas elas.
 */

// @ts-check

import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { folhasDe, lerFolhas } from "./ajudas/folhas.js";

const PUBLIC = new URL("../public/", import.meta.url);

/**
 * @param {string} caminho - Caminho dentro de `public/`.
 * @returns {Promise<string>} O conteúdo do arquivo.
 */
const ler = (caminho) => readFile(new URL(caminho, PUBLIC), "utf8");

/**
 * As classes que os seletores de uma folha citam.
 *
 * @param {string} css - A folha.
 * @returns {Set<string>} Os nomes, sem o ponto.
 */
const classesDe = (css) => {
  const seletores = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{[^{}]*\}/g, "{}");
  return new Set([...seletores.matchAll(/\.([a-z][\w-]*)/g)].map((achado) => achado[1] ?? ""));
};

describe("folhas de cada página", () => {
  // A ordem conta: a folha da ferramenta sobrepõe a comum, com a mesma especificidade.
  for (const [pagina, esperadas] of /** @type {const} */ ([
    ["index.html", ["pagina.css", "verificacao.css"]],
    ["en/index.html", ["pagina.css", "verificacao.css"]],
    ["cabecalho-de-email/index.html", ["pagina.css", "cabecalho.css"]],
    ["en/email-header/index.html", ["pagina.css", "cabecalho.css"]],
    ["404.html", ["pagina.css"]],
    ["en/404.html", ["pagina.css"]],
  ])) {
    it(`${pagina} carrega ${esperadas.join(" e ")}`, async () => {
      assert.deepEqual(folhasDe(await ler(pagina)), esperadas);
    });
  }

  it("a 404 não usa nenhuma classe que só existe na folha de uma ferramenta", async () => {
    const folhas = await lerFolhas();
    const comuns = classesDe(folhas.get("pagina.css") ?? "");
    const dasFerramentas = ["verificacao.css", "cabecalho.css"].flatMap((nome) => [
      ...classesDe(folhas.get(nome) ?? ""),
    ]);
    const soLa = dasFerramentas.filter((classe) => !comuns.has(classe));

    assert.ok(soLa.includes("escada"), "não achei as classes da verificação");
    assert.ok(soLa.includes("caminho"), "não achei as classes do cabeçalho");
    for (const pagina of ["404.html", "en/404.html"]) {
      const usadas = [...(await ler(pagina)).matchAll(/class="([^"]+)"/g)].flatMap((achado) =>
        (achado[1] ?? "").split(" "),
      );

      assert.ok(usadas.includes("pagina-erro"), `${pagina}: não achei as classes da página`);
      assert.deepEqual(
        usadas.filter((classe) => soLa.includes(classe)),
        [],
        pagina,
      );
    }
  });
});

describe("lerFolhas", () => {
  it("lê todas as folhas da pasta, com a comum na frente", async () => {
    assert.deepEqual(
      [...(await lerFolhas()).keys()],
      ["pagina.css", "cabecalho.css", "verificacao.css"],
    );
  });

  it("falha se uma página carrega uma folha que não está na pasta", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "folhas-"));
    try {
      await cp(new URL("css/", PUBLIC), join(pasta, "css"), { recursive: true });
      const publico = pathToFileURL(`${pasta}/`);
      const link = '<link rel="stylesheet" href="/css/pagina.css" />';
      await writeFile(join(pasta, "index.html"), link);
      // Controle: com a folha na pasta, a leitura passa.
      assert.equal((await lerFolhas(publico)).size, 3);

      await writeFile(join(pasta, "index.html"), link.replace("pagina", "outra"));
      await assert.rejects(lerFolhas(publico), {
        message: "index.html carrega outra.css, que não foi lida",
      });
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });
});
