/**
 * @file Utilitários compartilhados pelos hooks do Claude: raiz do projeto, leitura do evento
 * e execução das ferramentas de desenvolvimento.
 *
 * As ferramentas rodam pelo `node` direto nos binários de `node_modules`, e não por
 * `pnpm exec`: o hook roda a cada edição, e assim evita o custo de subir o pnpm e a diferença
 * entre `.cmd` (Windows) e shell script (Unix).
 */

// @ts-check

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// RAIZ E BINÁRIOS
// ---------------------------------------------------------------------------

// <raiz>/.claude/hooks/ferramentas.mjs  ->  <raiz>
export const RAIZ = fileURLToPath(new URL("../../", import.meta.url));

/**
 * Dá o caminho de um arquivo em relação à raiz do projeto.
 *
 * O agente também edita arquivo fora do repositório (um rascunho numa pasta temporária, outro
 * projeto aberto na mesma sessão). Os hooks usam esta função para agir só no que é do projeto.
 *
 * @param {string} caminho Caminho absoluto do arquivo, como o Claude Code envia.
 * @returns {string | null} O caminho relativo à raiz, com `/`, ou `null` se o arquivo fica fora
 *   do projeto. A própria raiz (não é um arquivo) e o caminho relativo ou vazio também dão
 *   `null`.
 */
export const relativoAoProjeto = (caminho) => {
  // Um caminho relativo dependeria do diretório em que o hook foi chamado.
  if (!isAbsolute(caminho)) return null;
  const relativo = relative(RAIZ, caminho);
  // Em outra unidade do Windows, o `relative` devolve o caminho absoluto de destino.
  const fora = relativo === ".." || relativo.startsWith(`..${sep}`) || isAbsolute(relativo);
  return relativo === "" || fora ? null : relativo.split(sep).join("/");
};

// Caminhos fixos dentro do `node_modules`: é o que dispensa o `pnpm exec` (ver o cabeçalho).
const BINARIOS = {
  prettier: "node_modules/prettier/bin/prettier.cjs",
  eslint: "node_modules/eslint/bin/eslint.js",
  tsc: "node_modules/typescript/bin/tsc",
};

// ---------------------------------------------------------------------------
// EVENTO E EXECUÇÃO
// ---------------------------------------------------------------------------

/**
 * Lê o evento que o Claude Code envia ao hook pelo stdin.
 *
 * @returns {Promise<Record<string, any>>} O evento, ou `{}` se a entrada não for um objeto JSON.
 */
export const lerEvento = async () => {
  let texto = "";
  for await (const pedaco of process.stdin) texto += pedaco;
  try {
    const evento = JSON.parse(texto);
    // `null`, número e texto também são JSON válido, e ler um campo de `null` derrubaria o hook.
    return typeof evento === "object" && evento !== null ? evento : {};
  } catch {
    return {};
  }
};

/**
 * Diz se as dependências de desenvolvimento estão instaladas.
 *
 * Sem `node_modules` o hook não faz nada: um problema de ambiente não deve prender o agente.
 *
 * @returns {boolean} `true` se o `node_modules` existe.
 */
export const dependenciasInstaladas = () => existsSync(join(RAIZ, "node_modules"));

/**
 * Roda uma ferramenta de desenvolvimento a partir da raiz do projeto.
 *
 * @param {"prettier" | "eslint" | "tsc"} nome A ferramenta.
 * @param {string[]} argumentos Argumentos da linha de comando.
 * @returns {{ status: number, saida: string }} O código de saída e stdout + stderr juntos.
 */
export const rodar = (nome, argumentos) => {
  const resultado = spawnSync(process.execPath, [BINARIOS[nome], ...argumentos], {
    cwd: RAIZ,
    encoding: "utf8",
  });
  return {
    status: resultado.status ?? 1,
    saida: `${resultado.stdout ?? ""}${resultado.stderr ?? ""}`,
  };
};
