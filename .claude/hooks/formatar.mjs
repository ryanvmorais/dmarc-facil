/**
 * @file Hook PostToolUse (Edit|Write): formata com o Prettier o arquivo que acabou de mudar.
 *
 * O pre-commit e o CI só conferem a formatação (`format:check`) e falham se um arquivo escapou;
 * formatar na hora da edição tira esse retrabalho. `--ignore-unknown` pula o que o Prettier não
 * entende, e o `.prettierignore` continua valendo. Só formata arquivo do projeto: o de fora
 * segue as regras do lugar dele. Nunca bloqueia: sempre sai com 0.
 */

// @ts-check

import { existsSync } from "node:fs";

import { dependenciasInstaladas, lerEvento, relativoAoProjeto, rodar } from "./ferramentas.mjs";

const evento = await lerEvento();
const caminho = String(evento.tool_input?.file_path ?? "");

if (relativoAoProjeto(caminho) !== null && existsSync(caminho) && dependenciasInstaladas()) {
  rodar("prettier", ["--write", "--ignore-unknown", "--log-level", "silent", caminho]);
}
