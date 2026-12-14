/**
 * @file Testes de paridade entre os catálogos de textos dos idiomas (RF-04, ADR-4 e ADR-12 da
 * spec 008; RF-11 da spec 009).
 *
 * O `tsc` já recusa chave faltando ou sobrando em `textos/<idioma>/index.js` (o tipo `Textos` vem
 * do português). O que o tipo não vê, porque `string` é `string`, este teste confere: as mesmas
 * chaves, os mesmos marcadores `{nome}` em cada texto, o mesmo número de trechos entre crases e
 * nenhum texto vazio. Cada ferramenta de `FERRAMENTAS` tem os seus catálogos, e cada idioma é
 * comparado com o português, a referência. Os testes de `compararCatalogos` a alimentam com
 * catálogos defeituosos de propósito: a conferência precisa falhar quando deve, senão a paridade
 * passaria sem comparar nada.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, it } from "node:test";

import { METODOS, RESULTADOS } from "../public/js/cabecalho/autenticacao.js";
import { MOTIVOS } from "../public/js/cabecalho/analise.js";
import { SEM_ESPERA } from "../public/js/cabecalho/caminho.js";
import { CAMPOS_DE_ENDERECO, RELACOES, SITUACOES } from "../public/js/cabecalho/enderecos.js";
import { catalogosCabecalho, FERRAMENTAS } from "./ajudas/textos.js";

// ---------------------------------------------------------------------------
// COMPARAÇÃO
// ---------------------------------------------------------------------------

/**
 * Todo texto de um catálogo, com o caminho até ele.
 *
 * @param {unknown} no - Um objeto do catálogo, ou um texto.
 * @param {string} [caminho] - O caminho até aqui, com pontos.
 * @returns {Record<string, string>} O caminho de cada texto e o texto.
 */
const achatar = (no, caminho = "") => {
  if (typeof no === "string") {
    return { [caminho]: no };
  }
  if (typeof no !== "object" || no === null) {
    return {};
  }
  return Object.assign(
    {},
    ...Object.entries(no).map(([chave, valor]) =>
      achatar(valor, caminho === "" ? chave : `${caminho}.${chave}`),
    ),
  );
};

/**
 * @param {string} texto - Um texto do catálogo.
 * @returns {string[]} Os marcadores `{nome}` dele, em ordem alfabética e com repetição.
 */
const marcadores = (texto) => (texto.match(/\{[A-Za-z0-9_]+\}/g) ?? []).sort();

/**
 * @param {string} texto - Um texto do catálogo.
 * @returns {number} Quantos trechos entre crases ele tem (um par de crases, um trecho).
 */
const trechosEntreCrases = (texto) => Math.floor((texto.split("`").length - 1) / 2);

/**
 * Compara um catálogo com a referência.
 *
 * @param {unknown} referencia - O catálogo de referência.
 * @param {unknown} outro - O catálogo a conferir.
 * @returns {string[]} Os problemas, um por linha; vazio se há paridade.
 */
const compararCatalogos = (referencia, outro) => {
  const base = achatar(referencia);
  const alvo = achatar(outro);
  /** @type {string[]} */
  const problemas = [];

  for (const caminho of Object.keys(base)) {
    if (!Object.hasOwn(alvo, caminho)) {
      problemas.push(`falta a chave ${caminho}`);
    }
  }
  for (const caminho of Object.keys(alvo)) {
    if (!Object.hasOwn(base, caminho)) {
      problemas.push(`sobra a chave ${caminho}`);
    }
  }
  for (const [caminho, texto] of Object.entries(alvo)) {
    const original = base[caminho];
    if (original === undefined) {
      continue;
    }
    if (marcadores(original).join() !== marcadores(texto).join()) {
      problemas.push(
        `${caminho}: marcadores [${marcadores(texto)}] no lugar de [${marcadores(original)}]`,
      );
    }
    if (trechosEntreCrases(original) !== trechosEntreCrases(texto)) {
      problemas.push(
        `${caminho}: ${trechosEntreCrases(texto)} trechos entre crases no lugar de ${trechosEntreCrases(original)}`,
      );
    }
  }
  return problemas;
};

/**
 * @param {unknown} catalogo - Um catálogo.
 * @returns {string[]} Os caminhos dos textos vazios (ou só de espaço).
 */
const textosVazios = (catalogo) =>
  Object.entries(achatar(catalogo))
    .filter(([, texto]) => texto.trim() === "")
    .map(([caminho]) => caminho);

// ---------------------------------------------------------------------------
// OS CATÁLOGOS DE VERDADE
// ---------------------------------------------------------------------------

describe("paridade dos catálogos de textos", () => {
  it("todo catálogo de public/js/ está na lista de ferramentas", async () => {
    const pasta = new URL("../public/js/", import.meta.url);
    const achados = [];
    for (const nome of await readdir(pasta, { recursive: true })) {
      const caminho = nome.replaceAll("\\", "/");
      if (
        caminho.endsWith(".js") &&
        /^export const textos\b/m.test(await readFile(new URL(caminho, pasta), "utf8"))
      ) {
        achados.push(caminho);
      }
    }
    const daLista = FERRAMENTAS.flatMap(({ arquivo, catalogos }) =>
      Object.keys(catalogos).map((idioma) => arquivo.replaceAll("*", idioma)),
    );

    assert.deepEqual(achados.sort(), daLista.sort());
  });

  for (const { nome, minimo, catalogos } of FERRAMENTAS) {
    it(`${nome}: o catálogo de referência tem texto para conferir`, () => {
      const textos = Object.keys(achatar(catalogos.pt));

      assert.ok(textos.length > minimo, `só ${textos.length} textos`);
    });

    it(`${nome}: mesmas chaves, marcadores e trechos de código que a referência`, () => {
      assert.deepEqual(compararCatalogos(catalogos.pt, catalogos.en), []);
    });

    for (const [idioma, catalogo] of Object.entries(catalogos)) {
      it(`${nome}, ${idioma}: nenhum texto vazio`, () => {
        assert.deepEqual(textosVazios(catalogo), []);
      });
    }
  }
});

// ---------------------------------------------------------------------------
// CÓDIGOS DA ANÁLISE DE CABEÇALHO
// Cada lista fechada que os módulos exportam, comparada com as chaves do catálogo: código sem texto
// deixaria um buraco na tela, e texto sem código é texto morto.
// ---------------------------------------------------------------------------

describe("cobertura dos códigos da análise de cabeçalho", () => {
  for (const [idioma, textos] of Object.entries(catalogosCabecalho)) {
    const chaves = (/** @type {object} */ parte) => Object.keys(parte).sort();
    const codigos = new Set([...METODOS.flatMap((metodo) => RESULTADOS[metodo]), "desconhecido"]);

    it(`${idioma}: selo e trecho de cada resultado`, () => {
      assert.deepEqual(chaves(textos.selo), [...codigos, "nao-encontrado", "sem-registro"].sort());
      assert.deepEqual(chaves(textos.trecho), [...codigos, "nao-encontrado"].sort());
    });

    it(`${idioma}: explicação de cada resultado de cada método`, () => {
      assert.deepEqual(chaves(textos.explicacao), [...METODOS].sort());
      for (const metodo of METODOS) {
        assert.deepEqual(
          chaves(textos.explicacao[metodo]),
          [...RESULTADOS[metodo], "desconhecido"].sort(),
          metodo,
        );
      }
    });

    it(`${idioma}: frase de cada motivo de recusa`, () => {
      assert.deepEqual(chaves(textos.recusa), [...MOTIVOS].sort());
    });

    it(`${idioma}: rótulo, situação e relação de cada campo de endereço`, () => {
      const { rotulo, situacao, selo, relacao } = textos.enderecos;

      assert.deepEqual(chaves(rotulo), [...CAMPOS_DE_ENDERECO].sort());
      assert.deepEqual(chaves(situacao.ausente), [...CAMPOS_DE_ENDERECO].sort());
      // Com um endereço só, quem fala é a relação.
      assert.deepEqual([...chaves(situacao), "um"].sort(), [...SITUACOES].sort());
      assert.deepEqual(chaves(selo), [...RELACOES].sort());
      // O subdomínio tem uma frase para cada sentido.
      assert.deepEqual(chaves(relacao), [...RELACOES, "subdominioInverso"].sort());
      // O remetente não se compara com ele mesmo.
      assert.deepEqual(
        ["from", ...chaves(relacao.diferente)].sort(),
        [...CAMPOS_DE_ENDERECO].sort(),
      );
    });

    it(`${idioma}: frase de cada motivo de não haver espera`, () => {
      // Na primeira etapa não falta espera: não há o que explicar.
      assert.deepEqual(
        [...chaves(textos.caminho.motivo), "primeira"].sort(),
        [...SEM_ESPERA].sort(),
      );
    });
  }
});

// ---------------------------------------------------------------------------
// A CONFERÊNCIA FALHA QUANDO DEVE
// ---------------------------------------------------------------------------

describe("compararCatalogos", () => {
  const referencia = {
    a: { texto: "Resultado para {dominio}." },
    b: { texto: "Troque `p=none` por `p=quarantine`." },
  };

  it("não acusa catálogo igual, nem texto traduzido que mantém marcadores e código", () => {
    const traduzido = {
      a: { texto: "Result for {dominio}." },
      b: { texto: "Replace `p=none` with `p=quarantine`." },
    };

    assert.deepEqual(compararCatalogos(referencia, referencia), []);
    assert.deepEqual(compararCatalogos(referencia, traduzido), []);
  });

  it("acusa chave que falta e chave que sobra", () => {
    const outro = { a: { texto: "x {dominio}" }, c: { texto: "y" } };

    assert.deepEqual(compararCatalogos(referencia, outro).sort(), [
      "falta a chave b.texto",
      "sobra a chave c.texto",
    ]);
  });

  it("acusa marcador trocado, perdido ou repetido", () => {
    for (const texto of ["Result for {domain}.", "Result.", "{dominio} {dominio}"]) {
      const problemas = compararCatalogos(referencia, { ...referencia, a: { texto } });

      assert.equal(problemas.length, 1, texto);
      assert.match(problemas[0] ?? "", /^a\.texto: marcadores/);
    }
  });

  it("acusa trecho de código perdido ou acrescentado", () => {
    const sem = { ...referencia, b: { texto: "Replace p=none with p=quarantine." } };
    const demais = {
      ...referencia,
      b: { texto: "Replace `p=none` with `p=quarantine` in `_dmarc`." },
    };

    assert.match(compararCatalogos(referencia, sem)[0] ?? "", /^b\.texto: 0 trechos/);
    assert.match(compararCatalogos(referencia, demais)[0] ?? "", /^b\.texto: 3 trechos/);
  });

  it("acha o texto vazio", () => {
    assert.deepEqual(textosVazios({ a: { texto: "ok" }, b: { texto: "  " } }), ["b.texto"]);
  });
});
