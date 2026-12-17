/**
 * @file Testes de impessoalidade: o que está versionado é escrito para quem clona o repositório.
 *
 * Nenhum arquivo versionado cita o mantenedor pelo nome, a não ser os de autoria e licença; o
 * `CLAUDE.md`, o `.claude/` e as specs não dependem de comandos (skills) que só existem na
 * máquina de quem mantém o projeto; e nenhum arquivo aponta para o que só existe nessa máquina
 * (pasta de usuário, configuração pessoal do Claude Code, nota da memória) ou para o rastro de
 * uma sessão (link de Artifact). Instrução e operação que só o mantenedor executa (conta, token,
 * divulgação) ficam fora do repositório. O papel vem no lugar do nome: "o mantenedor".
 */

// @ts-check

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const RAIZ = new URL("../", import.meta.url);

// Binários não têm texto a conferir.
const EXTENSOES_BINARIAS = /\.(woff2?|png|jpe?g|webp|ico)$/i;

/**
 * Lista os arquivos versionados. Fora de um clone (um tarball, por exemplo) não há `.git`, e o
 * teste não tem o que conferir. Dentro de um clone, um `git` que falha derruba o teste com o
 * erro dele, em vez de virar um `skip` silencioso.
 *
 * @returns {string[] | null} Os caminhos relativos à raiz, ou `null` sem repositório git.
 */
const listarVersionados = () => {
  if (!existsSync(new URL(".git", RAIZ))) {
    return null;
  }
  const saida = execFileSync("git", ["ls-files", "-z"], { cwd: RAIZ, encoding: "utf8" });
  return saida.split("\0").filter(Boolean);
};

const versionados = listarVersionados();
const opcoes = { skip: versionados === null ? "sem repositório git" : false };

// ---------------------------------------------------------------------------
// O NOME DO MANTENEDOR
// ---------------------------------------------------------------------------

// Autoria e licença são metadados: o nome fica. Este arquivo cita o nome na regra abaixo.
const PODEM_CITAR_O_NOME = new Set(["LICENSE", "package.json", "test/impessoalidade.test.js"]);
// O primeiro nome, como palavra inteira: o usuário do GitHub nos endereços (`ryanvmorais`) fica.
const NOME = /\bRyan\b/;

describe("impessoalidade: o nome do mantenedor", () => {
  it("só aparece nos arquivos de autoria e licença", opcoes, async () => {
    /** @type {string[]} */
    const achados = [];
    for (const arquivo of versionados ?? []) {
      if (PODEM_CITAR_O_NOME.has(arquivo) || EXTENSOES_BINARIAS.test(arquivo)) continue;
      const linhas = (await readFile(new URL(arquivo, RAIZ), "utf8")).split("\n");
      linhas.forEach((linha, indice) => {
        if (NOME.test(linha)) achados.push(`${arquivo}:${indice + 1}`);
      });
    }

    assert.deepEqual(
      achados,
      [],
      `Cite o papel ("o mantenedor") em vez do nome, ou tire o trecho do repositório:\n${achados.join("\n")}`,
    );
  });
});

// ---------------------------------------------------------------------------
// ORIENTAÇÃO PARA O CLAUDE CODE
// ---------------------------------------------------------------------------

// Comandos de skills pessoais: quem clona o repositório não os tem. As famílias (`atualizar-*`,
// `auditoria-*`, `enxugar-*`) pegam também o comando que ainda não existe.
const COMANDOS_PESSOAIS =
  /(?<![\w/.-])\/(spec|idioma|stack|estilo-arquivos|fechar-sessao|atualizar-[a-z]+|revisar-dependabot|nova-interface|novo-projeto|preparar-release|qualidade(-python)?|limpar-branches|enxugar-[a-z]+|retrospectiva|auditoria-[a-z]+)(?![\w-])/;

// O que só existe na máquina do mantenedor: a pasta de usuário dele (no Windows ou no Linux;
// `C:\Users\voce` de exemplo não conta), a configuração pessoal do Claude Code, a pasta de
// orientações fora do repositório e as regras que só valem lá.
const SO_NA_MAQUINA =
  /CLAUDE\.md global|regra global|~[/\\]\.claude\b|[A-Za-z]:[/\\]+Users[/\\]+ryanv\b|\/home\/ryan[a-z]*\b|orientacoes-pessoais/i;
// Rastro de sessão: o link de um Artifact do claude.ai, que quem clona não abre.
const LINK_ARTIFACT = /claude\.ai\/(code\/)?artifacts?\//i;
// Nota da memória do Claude: wikilink com hífen ou caminho memory/<nome>. O `[[entry]]` do TOML
// não tem hífen e o `in-memory/` tem hífen antes: nenhum dos dois casa.
const LINK_MEMORIA = new RegExp(
  String.raw`\[\[[a-z0-9]+(?:-[a-z0-9]+)+\]\]|(?<![\w/-])memory/[a-z0-9]+(?:-[a-z0-9]+)+`,
);

describe("impessoalidade: os detectores acusam o que procuram", () => {
  it("o nome: acusa a palavra inteira e deixa o usuário do GitHub", () => {
    for (const texto of ["Ryan", "fale com o Ryan.", "(Ryan)"]) {
      assert.match(texto, NOME, texto);
    }
    for (const texto of ["github.com/ryanvmorais", "Ryanv", "ryan"]) {
      assert.doesNotMatch(texto, NOME, texto);
    }
  });

  // Um caso por comando, na ordem do padrão: tirar um comando da lista derruba o caso dele.
  for (const comando of [
    "/spec",
    "/idioma",
    "/stack",
    "/estilo-arquivos",
    "/fechar-sessao",
    "/atualizar-docs",
    "/atualizar-dependencias",
    "/atualizar-ferramentas",
    "/atualizar-tudo",
    "/revisar-dependabot",
    "/nova-interface",
    "/novo-projeto",
    "/preparar-release",
    "/qualidade",
    "/qualidade-python",
    "/limpar-branches",
    "/enxugar-memoria",
    "/enxugar-skill",
    "/retrospectiva",
    "/auditoria-testes",
  ]) {
    it(`acusa ${comando}, solto ou entre crases`, () => {
      assert.match(`rode ${comando} antes`, COMANDOS_PESSOAIS);
      assert.match(`\`${comando}\``, COMANDOS_PESSOAIS);
    });
  }

  it("deixa passar caminho, endereço e nome maior que contém um comando", () => {
    for (const texto of [
      "docs/stack.md",
      "specs/README.md",
      "veja /specs/001",
      "https://exemplo.com/spec",
      "./spec",
      "/spec-nova",
      "/stack_x",
      "/auditoria-",
      "docs/qualidade.md",
      "/qualidades",
    ]) {
      assert.doesNotMatch(texto, COMANDOS_PESSOAIS, texto);
    }
  });

  it("a máquina: acusa a pasta de usuário, a configuração pessoal e a pasta de orientações", () => {
    for (const texto of [
      "veja o CLAUDE.md global",
      "como manda a regra global",
      "mora em `~/.claude/skills/`",
      "em ~\\.claude\\regras",
      "C:\\Users\\ryanv\\Documents",
      "c:/Users/ryanv/x",
      "/home/ryan/projetos",
      "/home/ryanv/x",
      "em orientacoes-pessoais/dmarc-facil/",
    ]) {
      assert.match(texto, SO_NA_MAQUINA, texto);
    }
    for (const texto of [
      "o `CLAUDE.md` do projeto",
      "a regra do projeto",
      "a pasta `.claude/` do repositório",
      "C:\\Users\\voce\\projeto",
      "/home/app",
      "orientações pessoais",
    ]) {
      assert.doesNotMatch(texto, SO_NA_MAQUINA, texto);
    }
  });

  it("o rastro de sessão: acusa o link de Artifact e deixa o domínio solto", () => {
    for (const texto of [
      "https://claude.ai/artifact/AbC123",
      "https://claude.ai/artifacts/AbC123",
      "https://claude.ai/code/artifact/AbC123",
    ]) {
      assert.match(texto, LINK_ARTIFACT, texto);
    }
    for (const texto of ["https://claude.ai/", "um artifact de build", "claude.ai/chat/x"]) {
      assert.doesNotMatch(texto, LINK_ARTIFACT, texto);
    }
  });

  it("a memória: acusa a nota com hífen e deixa o TOML e o in-memory", () => {
    for (const texto of ["veja [[dmarc-facil-decisoes]]", "em memory/lacunas-conhecidas.md"]) {
      assert.match(texto, LINK_MEMORIA, texto);
    }
    for (const texto of ["[[entry]]", "cache in-memory/rapido-demais", "memory/notas", "memory"]) {
      assert.doesNotMatch(texto, LINK_MEMORIA, texto);
    }
  });
});

describe("impessoalidade: orientação para o Claude Code e specs", () => {
  it("o CLAUDE.md, o .claude/ e as specs não citam skills pessoais", opcoes, async () => {
    const alvos = (versionados ?? []).filter(
      (arquivo) =>
        arquivo === "CLAUDE.md" || arquivo.startsWith(".claude/") || arquivo.startsWith("specs/"),
    );
    assert.ok(
      alvos.some((arquivo) => arquivo.startsWith("specs/")) && alvos.includes("CLAUDE.md"),
      "esperava o CLAUDE.md e as specs",
    );

    /** @type {string[]} */
    const achados = [];
    for (const arquivo of alvos) {
      const linhas = (await readFile(new URL(arquivo, RAIZ), "utf8")).split("\n");
      linhas.forEach((linha, indice) => {
        const casou = COMANDOS_PESSOAIS.exec(linha);
        if (casou) achados.push(`${arquivo}:${indice + 1} (${casou[0]})`);
      });
    }

    assert.deepEqual(achados, [], `Descreva a regra no próprio arquivo:\n${achados.join("\n")}`);
  });
});

// ---------------------------------------------------------------------------
// A MÁQUINA E A SESSÃO
// ---------------------------------------------------------------------------

describe("impessoalidade: a máquina e a sessão", () => {
  it("nenhum arquivo aponta para a máquina, um Artifact ou a memória", opcoes, async () => {
    /** @type {string[]} */
    const achados = [];
    for (const arquivo of versionados ?? []) {
      // Este arquivo cita os padrões nos próprios detectores.
      if (arquivo === "test/impessoalidade.test.js" || EXTENSOES_BINARIAS.test(arquivo)) continue;
      const linhas = (await readFile(new URL(arquivo, RAIZ), "utf8")).split("\n");
      linhas.forEach((linha, indice) => {
        for (const padrao of [SO_NA_MAQUINA, LINK_ARTIFACT, LINK_MEMORIA]) {
          const casou = padrao.exec(linha);
          if (casou) achados.push(`${arquivo}:${indice + 1} (${casou[0]})`);
        }
      });
    }

    assert.deepEqual(
      achados,
      [],
      `Descreva o que o arquivo precisa sem apontar para fora do repositório:\n${achados.join("\n")}`,
    );
  });
});
