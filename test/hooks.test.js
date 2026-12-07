/**
 * @file Testes dos hooks do Claude Code (`.claude/hooks/`).
 *
 * Os hooks recebem o caminho do arquivo que o agente acabou de editar, ou vai editar, e agem
 * sobre ele. O agente também edita arquivo fora do repositório (um rascunho numa pasta
 * temporária, outro projeto aberto na mesma sessão), e o hook não pode formatar nem bloquear o
 * que não é do projeto. Os testes rodam os scripts de verdade, com o evento pelo stdin, como o
 * Claude Code faz.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { relativoAoProjeto } from "../.claude/hooks/ferramentas.mjs";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const RAIZ = fileURLToPath(new URL("../", import.meta.url));

/** @type {string[]} Pastas temporárias a apagar no fim. */
const temporarias = [];

after(async () => {
  for (const pasta of temporarias) {
    await rm(pasta, { recursive: true, force: true, maxRetries: 3 });
  }
});

/**
 * Cria uma pasta temporária, apagada no fim dos testes.
 *
 * @param {string} prefixo Caminho absoluto, com o começo do nome da pasta.
 * @returns {Promise<string>} Caminho absoluto da pasta criada.
 */
const criarPasta = async (prefixo) => {
  const pasta = await mkdtemp(prefixo);
  temporarias.push(pasta);
  return pasta;
};

/**
 * Roda um hook como o Claude Code roda: o evento, em JSON, pelo stdin.
 *
 * @param {string} nome Nome do arquivo em `.claude/hooks/`.
 * @param {Record<string, unknown> | string} evento O evento enviado ao hook; um texto vai como
 *   está, para simular uma entrada que não é JSON.
 * @returns {{ status: number | null, stderr: string }} O código de saída e o stderr.
 */
const rodarHook = (nome, evento) => {
  const resultado = spawnSync(process.execPath, [join(RAIZ, ".claude", "hooks", nome)], {
    input: typeof evento === "string" ? evento : JSON.stringify(evento),
    encoding: "utf8",
  });
  return { status: resultado.status, stderr: resultado.stderr };
};

/**
 * @param {string} caminho Caminho absoluto do arquivo editado.
 * @returns {Record<string, unknown>} O evento de uma edição desse arquivo.
 */
const edicaoDe = (caminho) => ({ tool_name: "Edit", tool_input: { file_path: caminho } });

// ---------------------------------------------------------------------------
// COMANDOS DO SETTINGS.JSON
// ---------------------------------------------------------------------------

describe("settings.json: comandos dos hooks", () => {
  it("cada comando parte da pasta do projeto e aponta para um script que existe", async () => {
    const configuracao = JSON.parse(await readFile(join(RAIZ, ".claude", "settings.json"), "utf8"));
    /** @type {string[]} */
    const comandos = Object.values(configuracao.hooks)
      .flat()
      .flatMap((grupo) => grupo.hooks)
      .map((hook) => hook.command);
    // Sem comando a conferir, o laço abaixo passaria de graça.
    assert.ok(comandos.length > 0, "esperava hooks no settings.json");

    // Com caminho relativo, o comando só acha o script quando a sessão está na raiz. Numa
    // subpasta ele sai com erro, o Claude Code segue em frente e a edição que o hook devia
    // bloquear passa.
    for (const comando of comandos) {
      const script = /^node "\$CLAUDE_PROJECT_DIR\/(\.claude\/hooks\/[\w-]+\.mjs)"$/.exec(
        comando,
      )?.[1];

      assert.ok(script, `o comando '${comando}' não parte de $CLAUDE_PROJECT_DIR`);
      assert.ok(existsSync(join(RAIZ, script)), `o script '${script}' não existe`);
    }
  });
});

// ---------------------------------------------------------------------------
// O QUE É DO PROJETO
// ---------------------------------------------------------------------------

describe("relativoAoProjeto: dentro e fora do projeto", () => {
  /** @type {Array<[string, string]>} Caminho absoluto e o relativo esperado. */
  const dentro = [
    [join(RAIZ, "README.md"), "README.md"],
    [join(RAIZ, "public", "js", "x.js"), "public/js/x.js"],
    // Uma pasta do projeto cujo nome começa com dois pontos não é "a pasta de cima".
    [join(RAIZ, "..rascunho", "x.js"), "..rascunho/x.js"],
  ];
  for (const [caminho, esperado] of dentro) {
    it(`dá '${esperado}' para o arquivo do projeto`, () => {
      assert.equal(relativoAoProjeto(caminho), esperado);
    });
  }

  /** @type {Array<[string, string]>} Rótulo e caminho. */
  const fora = [
    ["a própria raiz", RAIZ],
    ["o caminho vazio", ""],
    // Existe na raiz, mas um caminho relativo depende de onde o hook foi chamado.
    ["um caminho relativo", "README.md"],
    ["a pasta de cima", join(RAIZ, "..")],
    ["um arquivo da pasta de cima", join(RAIZ, "..", "x.js")],
    // O nome começa igual ao do projeto: comparar só o começo do texto o tomaria por dele.
    ["uma pasta vizinha de nome parecido", join(RAIZ, "..", `${basename(RAIZ)}-copia`, "x.js")],
    ["a pasta temporária do sistema", join(tmpdir(), "x.js")],
  ];
  for (const [rotulo, caminho] of fora) {
    it(`dá null para ${rotulo}`, () => {
      assert.equal(relativoAoProjeto(caminho), null);
    });
  }

  it(
    "dá null para outra unidade de disco",
    { skip: process.platform === "win32" ? false : "letra de unidade só existe no Windows" },
    () => {
      const outraUnidade = RAIZ.toUpperCase().startsWith("Z") ? "Y" : "Z";

      assert.equal(relativoAoProjeto(`${outraUnidade}:\\projeto\\x.js`), null);
    },
  );
});

// ---------------------------------------------------------------------------
// PROTEÇÃO DO QUE É GERADO
// ---------------------------------------------------------------------------

describe("hook proteger-gerados: o que bloqueia e o que deixa passar", () => {
  for (const relativo of [
    "pnpm-lock.yaml",
    // No Windows e no macOS, o nome em maiúsculas é o mesmo arquivo.
    "PNPM-LOCK.YAML",
  ]) {
    it(`bloqueia a edição de ${relativo}`, () => {
      const { status, stderr } = rodarHook("proteger-gerados.mjs", edicaoDe(join(RAIZ, relativo)));

      assert.equal(status, 2);
      assert.match(stderr, /^Edição bloqueada: /);
    });
  }

  // Um arquivo qualquer e um de nome parecido com o protegido, que não é gerado.
  for (const relativo of ["README.md", "notas-pnpm-lock.yaml"]) {
    it(`deixa editar ${relativo}`, () => {
      const { status, stderr } = rodarHook("proteger-gerados.mjs", edicaoDe(join(RAIZ, relativo)));

      assert.equal(status, 0);
      assert.equal(stderr, "");
    });
  }

  // O mesmo nome que o hook bloqueia no projeto, numa pasta que não é dele.
  it("não se mete com pnpm-lock.yaml fora do projeto", () => {
    const { status, stderr } = rodarHook(
      "proteger-gerados.mjs",
      edicaoDe(join(tmpdir(), "outro-projeto", "pnpm-lock.yaml")),
    );

    assert.equal(status, 0);
    assert.equal(stderr, "");
  });

  for (const [rotulo, evento] of /** @type {Array<[string, Record<string, unknown> | string]>} */ ([
    ["sem caminho de arquivo", { tool_name: "Edit" }],
    ["que não é JSON", "isto não é JSON"],
    ["que é JSON, mas não um objeto", "null"],
  ])) {
    it(`deixa passar o evento ${rotulo}`, () => {
      const { status, stderr } = rodarHook("proteger-gerados.mjs", evento);

      assert.equal(status, 0);
      assert.equal(stderr, "");
    });
  }
});

// ---------------------------------------------------------------------------
// FORMATAÇÃO DO ARQUIVO EDITADO
// ---------------------------------------------------------------------------

describe("hook formatar: só o arquivo do projeto", () => {
  // Um JSON válido que o Prettier reescreve: é o que mostra se o hook agiu.
  const SEM_FORMATAR = '{"a":1}\n';
  // O mesmo JSON depois do Prettier, com a configuração do projeto.
  const FORMATADO = '{ "a": 1 }\n';

  it("formata o arquivo do projeto e deixa como está o de fora", async () => {
    // A pasta de dentro fica em `test/` só durante o teste: o hook decide pelo caminho, e o
    // controle positivo precisa de um arquivo que seja mesmo do projeto.
    const dentro = join(await criarPasta(join(RAIZ, "test", "tmp-hook-")), "amostra.json");
    const fora = join(await criarPasta(join(tmpdir(), "dmarc-facil-hook-")), "amostra.json");
    await writeFile(dentro, SEM_FORMATAR);
    await writeFile(fora, SEM_FORMATAR);

    assert.equal(rodarHook("formatar.mjs", edicaoDe(dentro)).status, 0);
    assert.equal(rodarHook("formatar.mjs", edicaoDe(fora)).status, 0);

    assert.equal(await readFile(dentro, "utf8"), FORMATADO);
    assert.equal(await readFile(fora, "utf8"), SEM_FORMATAR);
  });
});
