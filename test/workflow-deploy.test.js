/**
 * @file Testes de forma do workflow `deploy.yml` (RF-05, RNF-04 da spec 007; ADR-5).
 *
 * O workflow publica o site e mexe num segredo, e `workflow_run` só roda o arquivo da `main`:
 * não dá para testá-lo antes do merge. Estes testes leem o YAML como texto e guardam o que não
 * pode regredir — nada de `pull_request`, toda ação por SHA, o segredo só no passo que fala com
 * a Cloudflare, a versão do `wrangler` fixa e a concorrência sem cancelamento.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * @param {string} caminho - Caminho relativo à raiz do repositório.
 * @returns {Promise<string>} O conteúdo do arquivo.
 */
const ler = (caminho) => readFile(new URL(`../${caminho}`, import.meta.url), "utf8");

/**
 * Tira os comentários `#` do YAML, para os testes não casarem com o que só está explicado.
 *
 * @param {string} yaml - O workflow.
 * @returns {string} O YAML sem comentários de linha inteira nem de fim de linha.
 */
const semComentarios = (yaml) =>
  yaml
    .split("\n")
    .filter((linha) => !linha.trimStart().startsWith("#"))
    .map((linha) => linha.replace(/\s+#\s.*$/, ""))
    .join("\n");

const deploy = semComentarios(await ler(".github/workflows/deploy.yml"));

/** Os passos do job, cada um a partir do nome (o texto depois de `- name: `). */
const PASSOS = deploy.split(/\n {6}- name: /).slice(1);

/**
 * @param {string} nome - O nome do passo.
 * @returns {string} O texto do passo, do nome até o passo seguinte.
 */
const passo = (nome) => {
  const achados = PASSOS.filter((p) => p.split("\n")[0] === nome);
  assert.equal(achados.length, 1, `passo "${nome}"`);
  return achados[0] ?? "";
};

/**
 * @param {string} texto - O texto de um passo.
 * @returns {string | null} A condição `if:` do passo, como está escrita, ou `null` sem condição.
 */
const condicao = (texto) => /^ {8}if: (.+)$/m.exec(texto)?.[1] ?? null;

// Toda menção a `secrets`, em qualquer grafia que o GitHub aceita: `secrets.X`, `secrets['X']`,
// `SECRETS.X` (o GitHub não distingue caixa), `${{secrets.X}}` colado e `toJSON(secrets)`.
const SEGREDO = /\bsecrets\b/gi;

// Um comando que engole a falha do anterior: `|| true`, `|| :` ou `|| exit 0`.
const ENGOLE = /\|\|\s*(?:true|:|exit 0)(?![\w-])/;

// ---------------------------------------------------------------------------
// GATILHOS E CONDIÇÃO
// ---------------------------------------------------------------------------

describe("deploy.yml: quem dispara", () => {
  it("roda depois do CI na main e à mão, e só", () => {
    const gatilhos = deploy.slice(deploy.indexOf("\non:"), deploy.indexOf("\npermissions:"));
    assert.match(
      gatilhos,
      /workflow_run:\n\s+workflows: \[CI\]\n\s+types: \[completed\]\n\s+branches: \[main\]/,
    );
    assert.match(gatilhos, /workflow_dispatch:/);
    assert.deepEqual(gatilhos.match(/^ {2}[a-z_]+:/gm), [
      "  workflow_run:",
      "  workflow_dispatch:",
    ]);
  });

  it("nunca roda em pull_request nem em push (RF-05)", () => {
    assert.doesNotMatch(deploy, /pull_request/);
    assert.doesNotMatch(deploy, /^ {2}push:/m);
  });

  it("o job só roda à mão na main ou depois de um CI bem-sucedido de push do próprio repositório", () => {
    const inicio = deploy.indexOf("    if: >-\n");
    const bloco = deploy.slice(inicio, deploy.indexOf("\n    runs-on:", inicio));

    // A expressão inteira, linha a linha: trocar um `&&` por `||` (o deploy de um CI vermelho,
    // de PR ou de fork) muda uma linha.
    assert.deepEqual(bloco.split("\n"), [
      "    if: >-",
      "      (github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main') ||",
      "      (github.event_name == 'workflow_run' &&",
      "      github.event.workflow_run.conclusion == 'success' &&",
      "      github.event.workflow_run.event == 'push' &&",
      "      github.event.workflow_run.head_repository.full_name == github.repository)",
    ]);
  });

  it("publica o commit que passou no CI, e só se ele ainda for a ponta da main (ADR-5)", () => {
    assert.match(deploy, /ref: \$\{\{ github\.event\.workflow_run\.head_sha \|\| github\.sha \}\}/);
    // O script da conferência inteiro: a comparação, e qual lado escreve `atual=true`.
    const ponta = passo("Conferir que o commit ainda é a ponta da main");
    assert.deepEqual(ponta.slice(ponta.indexOf("        run: |\n")).trimEnd().split("\n"), [
      "        run: |",
      '          ponta=$(gh api "repos/${{ github.repository }}/commits/main" --jq .sha)',
      "          atual=$(git rev-parse HEAD)",
      '          if [ "$ponta" = "$atual" ]; then',
      '            echo "atual=true" >> "$GITHUB_OUTPUT"',
      '            echo "Publicando $atual"',
      "          else",
      '            echo "atual=false" >> "$GITHUB_OUTPUT"',
      '            echo "::notice title=Deploy pulado::$atual não é mais a ponta da main ($ponta); o run dela publica."',
      "          fi",
    ]);
  });
});

// ---------------------------------------------------------------------------
// SEGURANÇA
// ---------------------------------------------------------------------------

describe("deploy.yml: segurança", () => {
  it("toda ação (`uses:`) está fixada por SHA de 40 caracteres", () => {
    const usos = [...deploy.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1] ?? "");
    assert.ok(usos.length >= 3);
    for (const uso of usos) {
      assert.match(uso, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, uso);
    }
  });

  it("roda em ubuntu-26.04, nunca em ubuntu-latest", () => {
    assert.match(deploy, /runs-on: ubuntu-26\.04/);
    assert.doesNotMatch(deploy, /ubuntu-latest/);
  });

  it("tem só a permissão contents: read, no workflow e em nenhum job", () => {
    assert.match(deploy, /\npermissions:\n {2}contents: read\n/);
    assert.equal(deploy.match(/permissions:/g)?.length, 1);
    assert.doesNotMatch(deploy, /write/);
  });

  it("usa o ambiente producao", () => {
    assert.match(deploy, /environment: producao/);
  });

  it("não deixa o token do GitHub no disco depois do checkout", () => {
    assert.match(deploy, /persist-credentials: false/);
  });

  it("o detector de segredo acha toda grafia que o GitHub aceita, e só a palavra inteira", () => {
    for (const grafia of [
      "${{ secrets.CLOUDFLARE_API_TOKEN }}",
      "${{secrets.CLOUDFLARE_API_TOKEN}}",
      "${{ secrets['CLOUDFLARE_API_TOKEN'] }}",
      "${{ SECRETS.cloudflare_api_token }}",
      "${{ toJSON(secrets) }}",
    ]) {
      assert.equal(grafia.match(SEGREDO)?.length, 1, grafia);
    }
    assert.equal("secretsX segredos my_secrets".match(SEGREDO), null);
  });

  it("os segredos da Cloudflare aparecem só no passo que publica, em nenhum outro lugar", () => {
    // O arquivo inteiro: o `env:` do workflow e do job ficam fora dos passos.
    assert.equal(deploy.match(SEGREDO)?.length, 2);
    assert.deepEqual(
      passo("Publicar na Cloudflare")
        .split("\n")
        .filter((linha) => new RegExp(SEGREDO.source, "i").test(linha))
        .map((linha) => linha.trim()),
      [
        "CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}",
        "CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}",
      ],
    );
  });
});

// ---------------------------------------------------------------------------
// FERRAMENTAS E CONCORRÊNCIA
// ---------------------------------------------------------------------------

describe("deploy.yml: ferramentas e concorrência", () => {
  it("fixa a versão do wrangler e a usa por npx", () => {
    assert.match(deploy, /WRANGLER_VERSION: "\d+\.\d+\.\d+"/);
    assert.match(deploy, /npx --yes wrangler@\$\{\{ env\.WRANGLER_VERSION \}\} deploy/);
  });

  it("baixa o wrangler num passo sem segredo, logo antes do que publica", () => {
    const passos = deploy.split(/\n {6}- name: /).slice(1);
    const nomes = passos.map((passo) => passo.split("\n")[0]);
    const baixar = passos[nomes.indexOf("Baixar o wrangler")] ?? "";
    assert.match(baixar, /run: npx --yes wrangler@\$\{\{ env\.WRANGLER_VERSION \}\} --version/);
    assert.match(baixar, /if: steps\.ponta\.outputs\.atual == 'true'/);
    assert.doesNotMatch(baixar, /secrets\./);
    assert.equal(nomes.indexOf("Publicar na Cloudflare"), nomes.indexOf("Baixar o wrangler") + 1);
  });

  it("usa a mesma versão do Lighthouse CI que o lighthouse.yml", async () => {
    const lighthouse = semComentarios(await ler(".github/workflows/lighthouse.yml"));
    const doDeploy = deploy.match(/LHCI_VERSION: "([^"]+)"/)?.[1];
    assert.ok(doDeploy);
    assert.equal(lighthouse.match(/LHCI_VERSION: "([^"]+)"/)?.[1], doDeploy);
  });

  it("o npx tem a mesma carência de release do pnpm, nos dois workflows", async () => {
    const pnpm = await ler("pnpm-workspace.yaml");
    const minutos = Number(pnpm.match(/^minimumReleaseAge: (\d+)$/m)?.[1]);
    assert.ok(minutos > 0);
    const dias = String(minutos / (24 * 60));
    const lighthouse = semComentarios(await ler(".github/workflows/lighthouse.yml"));
    for (const workflow of [deploy, lighthouse]) {
      assert.equal(workflow.match(/^ {2}npm_config_min_release_age: "(\d+)"$/m)?.[1], dias);
    }
  });

  it("tem exatamente estes passos, nesta ordem", () => {
    assert.deepEqual(
      PASSOS.map((p) => p.split("\n")[0]),
      [
        "Baixar o commit que passou no CI",
        "Conferir que o commit ainda é a ponta da main",
        "Instalar o Node",
        "Baixar o wrangler",
        "Publicar na Cloudflare",
        "Conferir o que está no ar",
        "Medir o endereço real no celular",
        "Medir o endereço real no desktop",
        "Guardar os relatórios",
      ],
    );
  });

  it("cada passo tem exatamente a sua condição", () => {
    const ponta = "steps.ponta.outputs.atual == 'true'";
    const depois = "${{ !cancelled() && steps.deploy.outcome == 'success' }}";
    assert.deepEqual(
      PASSOS.map((p) => [p.split("\n")[0], condicao(p)]),
      [
        ["Baixar o commit que passou no CI", null],
        ["Conferir que o commit ainda é a ponta da main", null],
        ["Instalar o Node", ponta],
        ["Baixar o wrangler", ponta],
        ["Publicar na Cloudflare", ponta],
        ["Conferir o que está no ar", depois],
        ["Medir o endereço real no celular", depois],
        ["Medir o endereço real no desktop", depois],
        ["Guardar os relatórios", depois],
      ],
    );
  });

  it("nenhum passo engole a própria falha", () => {
    assert.doesNotMatch(deploy, /continue-on-error/);
    assert.doesNotMatch(deploy, ENGOLE);
    // Controle: as mesmas buscas acham o que procuram.
    assert.match("        continue-on-error: true", /continue-on-error/);
    for (const engole of ["x || true", "x ||true", "x || :", "x || exit 0"]) {
      assert.match(engole, ENGOLE, engole);
    }
    for (const passa of ["a || b", "x || trueish"]) {
      assert.doesNotMatch(passa, ENGOLE, passa);
    }
  });

  it("confere o que está no ar e mede os dois modos depois de publicar", () => {
    assert.match(deploy, /run: node scripts\/conferir-hospedagem\.mjs --aguardar$/m);
    assert.match(deploy, /--config=\.github\/lighthouse\/producao-mobile\.json/);
    assert.match(deploy, /--config=\.github\/lighthouse\/producao-desktop\.json/);
    assert.ok(
      deploy.indexOf("wrangler@") < deploy.indexOf("conferir-hospedagem") &&
        deploy.indexOf("conferir-hospedagem") < deploy.indexOf("producao-mobile"),
    );
  });

  it("a concorrência espera o deploy em curso, sem cancelá-lo", () => {
    assert.match(
      deploy,
      /concurrency:\n {2}group: deploy\n {2}cancel-in-progress: false\n {2}queue: max/,
    );
  });

  it("limita o tempo do job a 30 minutos", () => {
    assert.deepEqual(deploy.match(/timeout-minutes: \d+/g), ["timeout-minutes: 30"]);
  });
});
