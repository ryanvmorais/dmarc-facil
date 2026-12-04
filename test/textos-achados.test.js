/**
 * @file Testes do catálogo de textos dos achados (RF-08 e RF-09 da spec 006, ADR-7).
 *
 * O catálogo tem de cobrir exatamente os códigos que os cinco módulos de leitura emitem. O
 * teste lê o fonte desses módulos e extrai os códigos por padrões de texto, nos dois sentidos:
 * código sem entrada (a página mostraria o texto genérico) e entrada sem código (texto
 * morto). A varredura é textual, então outro teste exige que cada arquivo renda ao menos um
 * código: se alguém mudar o jeito de escrever achados, a varredura vazia falha alto em vez de
 * calar.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

import { textoDoAchado } from "../public/js/textos/resolver.js";
import { catalogos, textos } from "./ajudas/textos.js";

// Os achados do catálogo em português, o idioma de referência, por código.
const TEXTOS_ACHADOS = textos.achados.porCodigo;

// ---------------------------------------------------------------------------
// VARREDURA DOS MÓDULOS
// ---------------------------------------------------------------------------

const ARQUIVOS = ["dmarc", "spf", "spf-consultas", "dkim", "dkim-busca"];

// Os jeitos de escrever um achado nos módulos. O quarto padrão amplia o terceiro do ADR-7
// (`("x", "gravidade"`): o `spf.js` guarda os códigos do `all` numa tabela, como
// `["rigido", "all-rigido", "info"]`, sem o parêntese. O quinto cobre os códigos montados por
// `${tipo}-...`, que só `include` e `redirect` usam.
const PADROES = [
  /codigo: "([a-z0-9-]+)"/g,
  /achar\(\s*"([a-z0-9-]+)"/g,
  /"([a-z0-9-]+)",\s*"(?:erro|aviso|info)"/g,
];
const PADRAO_MODELO = /achar\(`\$\{tipo\}-([a-z0-9-]+)`/g;
const TIPOS_SEGUIDOS = ["include", "redirect"];

/**
 * @param {string} nome - Nome do módulo, sem extensão.
 * @returns {Promise<Set<string>>} Os códigos de achado escritos no fonte dele.
 */
const codigosDe = async (nome) => {
  const fonte = await readFile(new URL(`../public/js/${nome}.js`, import.meta.url), "utf8");
  const codigos = new Set();
  for (const padrao of PADROES) {
    for (const achado of fonte.matchAll(padrao)) {
      codigos.add(achado[1]);
    }
  }
  for (const achado of fonte.matchAll(PADRAO_MODELO)) {
    for (const tipo of TIPOS_SEGUIDOS) {
      codigos.add(`${tipo}-${achado[1]}`);
    }
  }
  return codigos;
};

/** @returns {Promise<Set<string>>} Os códigos dos cinco módulos juntos. */
const todosOsCodigos = async () => {
  const conjuntos = await Promise.all(ARQUIVOS.map(codigosDe));
  return new Set(conjuntos.flatMap((conjunto) => [...conjunto]));
};

// ---------------------------------------------------------------------------
// COBERTURA
// ---------------------------------------------------------------------------

describe("catálogo de textos: cobertura dos códigos", () => {
  for (const arquivo of ARQUIVOS) {
    it(`a varredura de ${arquivo}.js acha ao menos um código`, async () => {
      assert.ok((await codigosDe(arquivo)).size > 0);
    });
  }

  for (const [idioma, catalogo] of Object.entries(catalogos)) {
    it(`${idioma}: todo código emitido pelos módulos tem entrada no catálogo`, async () => {
      const semEntrada = [...(await todosOsCodigos())].filter(
        (codigo) => !Object.hasOwn(catalogo.achados.porCodigo, codigo),
      );

      assert.deepEqual(semEntrada, []);
    });

    it(`${idioma}: toda entrada do catálogo é de um código que algum módulo emite`, async () => {
      const emitidos = await todosOsCodigos();
      const sobrando = Object.keys(catalogo.achados.porCodigo).filter(
        (codigo) => !emitidos.has(codigo),
      );

      assert.deepEqual(sobrando, []);
    });
  }
});

// ---------------------------------------------------------------------------
// RÓTULO DO DETALHE
// ---------------------------------------------------------------------------

// O `fechar` do `spf-consultas.js` monta o achado do conjunto, e todos levam a contagem como
// `detalhe` (a assinatura da função o exige).
const PADRAO_FECHAR = /fechar\(\s*"([a-z0-9-]+)"/g;

/**
 * O objeto literal que envolve uma posição do fonte, achado pelo par de chaves.
 *
 * @param {string} fonte - O fonte do módulo.
 * @param {number} posicao - Uma posição dentro do objeto.
 * @returns {string} O texto do objeto, chaves incluídas.
 */
const objetoEm = (fonte, posicao) => {
  let inicio = posicao;
  for (let profundidade = 0; inicio > 0; inicio -= 1) {
    const caractere = fonte[inicio - 1];
    if (caractere === "}") {
      profundidade += 1;
    } else if (caractere === "{" && profundidade-- === 0) {
      break;
    }
  }
  let fim = inicio;
  for (let profundidade = 1; fim < fonte.length && profundidade > 0; fim += 1) {
    profundidade += fonte[fim] === "{" ? 1 : fonte[fim] === "}" ? -1 : 0;
  }
  return fonte.slice(inicio - 1, fim);
};

/**
 * Os códigos que saem com `detalhe`: o `codigo: "x"` cujo objeto tem `detalhe` (também o que só
 * às vezes o tem, como o `chave-ausente`) e os do `fechar`.
 *
 * @returns {Promise<Set<string>>} Os códigos dos cinco módulos que trazem `detalhe`.
 */
const codigosComDetalhe = async () => {
  const codigos = new Set();
  for (const nome of ARQUIVOS) {
    const fonte = await readFile(new URL(`../public/js/${nome}.js`, import.meta.url), "utf8");
    for (const achado of fonte.matchAll(/codigo: "([a-z0-9-]+)"/g)) {
      if (/\bdetalhe\b/.test(objetoEm(fonte, achado.index))) {
        codigos.add(achado[1]);
      }
    }
    for (const achado of fonte.matchAll(PADRAO_FECHAR)) {
      codigos.add(achado[1]);
    }
  }
  return codigos;
};

describe("catálogo de textos: rótulo do detalhe", () => {
  it("o objeto achado pelo par de chaves é o do achado, mesmo com objeto dentro", () => {
    const fonte = 'if (x) { lista.push({ codigo: "a", ...(y ? {} : { detalhe: 1 }) }); }';

    assert.equal(
      objetoEm(fonte, fonte.indexOf("codigo")),
      '{ codigo: "a", ...(y ? {} : { detalhe: 1 }) }',
    );
  });

  for (const [idioma, catalogo] of Object.entries(catalogos)) {
    it(`${idioma}: só o código com detalhe tem rótulo, e todo código com detalhe tem`, async () => {
      const comRotulo = Object.entries(catalogo.achados.porCodigo)
        .filter(([, entrada]) => entrada.rotuloDoDetalhe !== undefined)
        .map(([codigo]) => codigo);

      assert.deepEqual(comRotulo.sort(), [...(await codigosComDetalhe())].sort());
    });
  }
});

// ---------------------------------------------------------------------------
// CONTEÚDO
// ---------------------------------------------------------------------------

// O que a ferramenta não pode prometer, em cada idioma: "você não tem DKIM", "protegido",
// "garante" (e o equivalente em inglês).
const PROIBIDAS = {
  pt: /você não tem dkim|não tem dkim|protegid[oa]|garant(?:e|ia|ido)|100 ?%/i,
  en: /you (?:do not|don't) have dkim|you have no dkim|no dkim\b|protected|guarantee[sd]?|100 ?%/i,
};

// O título do achado de DKIM não encontrado: nunca "não tem", sempre "não encontrei nesses".
const NAO_ENCONTRADO = {
  pt: /não encontrei nesses seletores/i,
  en: /not found in these selectors/i,
};

describe("frases proibidas: o detector acusa cada forma", () => {
  // Cada alternativa do padrão tem um caso que ele acusa, e o quase-acerto passa: um padrão que
  // nunca casa também daria "nenhum texto afirma o que a ferramenta não sabe".
  /** @type {Record<"pt" | "en", [string[], string[]]>} */
  const CASOS = {
    pt: [
      [
        "Você não tem DKIM.",
        "Este domínio não tem DKIM.",
        "O domínio está protegido.",
        "A caixa fica protegida.",
        "Isto garante a entrega.",
        "Não há garantia.",
        "Resultado garantido.",
        "Funciona em 100% dos casos.",
        "Funciona em 100 % dos casos.",
      ],
      [
        "Não encontrei o DKIM nesses seletores.",
        "A proteção melhora.",
        "Aplique em 50% das mensagens.",
      ],
    ],
    en: [
      [
        "You do not have DKIM.",
        "You don't have DKIM.",
        "You have no DKIM.",
        "No DKIM here.",
        "The domain is protected.",
        "This guarantee holds.",
        "It guarantees delivery.",
        "Delivery guaranteed.",
        "Works 100% of the time.",
        "Works 100 % of the time.",
      ],
      ["DKIM not found in these selectors.", "No DKIMs found.", "Protection improves."],
    ],
  };

  for (const [idioma, [acusa, deixa]] of Object.entries(CASOS)) {
    it(`${idioma}: acusa cada frase proibida e deixa passar o quase-acerto`, () => {
      const padrao = PROIBIDAS[/** @type {"pt" | "en"} */ (idioma)];
      for (const texto of acusa) {
        assert.match(texto, padrao, texto);
      }
      for (const texto of deixa) {
        assert.doesNotMatch(texto, padrao, texto);
      }
    });
  }
});

describe("catálogo de textos: conteúdo", () => {
  for (const [idioma, catalogo] of Object.entries(catalogos)) {
    const porCodigo = catalogo.achados.porCodigo;
    const chave = /** @type {"pt" | "en"} */ (idioma);

    it(`${idioma}: nenhuma entrada tem campo vazio`, () => {
      for (const [codigo, entrada] of Object.entries(porCodigo)) {
        for (const campo of /** @type {const} */ (["titulo", "explicacao", "acao"])) {
          assert.ok(entrada[campo].trim().length > 0, `${codigo}.${campo} está vazio`);
        }
      }
    });

    it(`${idioma}: nenhum texto afirma o que a ferramenta não sabe`, () => {
      for (const [codigo, entrada] of Object.entries(porCodigo)) {
        const texto = `${entrada.titulo} ${entrada.explicacao} ${entrada.acao}`;
        assert.doesNotMatch(texto, PROIBIDAS[chave], `${codigo} tem frase proibida`);
      }
    });

    it(`${idioma}: os crases abrem e fecham em pares, para o trecho de código não ficar solto`, () => {
      for (const [codigo, entrada] of Object.entries(porCodigo)) {
        for (const campo of /** @type {const} */ (["titulo", "explicacao", "acao"])) {
          const crases = entrada[campo].split("`").length - 1;
          assert.equal(crases % 2, 0, `${codigo}.${campo} tem crase sem par`);
        }
      }
    });

    it(`${idioma}: o texto do DKIM não achado diz que não encontrou nesses seletores`, () => {
      const entrada = porCodigo["nenhum-seletor-encontrado"];

      assert.match(entrada?.titulo ?? "", NAO_ENCONTRADO[chave]);
    });
  }
});

// ---------------------------------------------------------------------------
// textoDoAchado
// ---------------------------------------------------------------------------

describe("textoDoAchado", () => {
  it("junta o achado ao texto do catálogo e guarda gravidade, tag e detalhe", () => {
    const visivel = textoDoAchado(textos, {
      codigo: "aplicacao-parcial",
      gravidade: "aviso",
      tag: "pct",
      detalhe: 50,
    });

    assert.equal(visivel.titulo, TEXTOS_ACHADOS["aplicacao-parcial"]?.titulo);
    assert.equal(visivel.gravidade, "aviso");
    assert.equal(visivel.tag, "pct");
    assert.equal(visivel.detalhe, "50");
    assert.equal(visivel.rotuloDoDetalhe, TEXTOS_ACHADOS["aplicacao-parcial"]?.rotuloDoDetalhe);
    assert.ok(visivel.rotuloDoDetalhe);
  });

  it("o rótulo do detalhe só vem junto com o detalhe", () => {
    // O `chave-ausente` só traz detalhe quando a tag `p` veio em outra caixa.
    const semDetalhe = textoDoAchado(textos, {
      codigo: "chave-ausente",
      gravidade: "erro",
      tag: "p",
    });
    const comDetalhe = textoDoAchado(textos, {
      codigo: "chave-ausente",
      gravidade: "erro",
      tag: "p",
      detalhe: "P",
    });

    assert.equal(semDetalhe.rotuloDoDetalhe, undefined);
    assert.ok(comDetalhe.rotuloDoDetalhe);
  });

  it("não inventa campos que o achado não tem", () => {
    const visivel = textoDoAchado(textos, { codigo: "sem-all", gravidade: "aviso" });

    assert.deepEqual(Object.keys(visivel).sort(), [
      "acao",
      "codigo",
      "explicacao",
      "gravidade",
      "titulo",
    ]);
  });

  it("código desconhecido vira texto genérico com o código, sem quebrar", () => {
    const visivel = textoDoAchado(textos, { codigo: "codigo-que-nao-existe", gravidade: "info" });

    assert.match(visivel.explicacao, /`codigo-que-nao-existe`/);
    assert.equal(visivel.gravidade, "info");
    assert.equal(visivel.titulo, textos.achados.generico.titulo);
    assert.equal(visivel.acao, textos.achados.generico.acao);
  });

  it("nomes que existem em todo objeto não contam como código do catálogo", () => {
    for (const codigo of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
      const visivel = textoDoAchado(textos, { codigo, gravidade: "info" });

      assert.match(visivel.explicacao, /Código:/);
    }
  });

  it("traduz o motivo do seletor digitado recusado", () => {
    const visivel = textoDoAchado(textos, {
      codigo: "seletor-invalido",
      gravidade: "info",
      detalhe: "caractere-invalido",
    });

    assert.doesNotMatch(visivel.detalhe ?? "", /caractere-invalido/);
    assert.match(visivel.detalhe ?? "", /não aceita/);
  });

  it("só traduz o detalhe do seletor-invalido, e só quando é texto", () => {
    // `vazio` é um código de motivo: noutro achado, ele é só o detalhe e passa como está.
    const outro = textoDoAchado(textos, {
      codigo: "termo-invalido",
      gravidade: "erro",
      detalhe: "vazio",
    });
    const numero = textoDoAchado(textos, {
      codigo: "seletor-invalido",
      gravidade: "info",
      detalhe: 5,
    });

    assert.equal(outro.detalhe, "vazio");
    assert.equal(numero.detalhe, "5");
  });

  it("deixa passar o detalhe de motivo desconhecido como texto", () => {
    const visivel = textoDoAchado(textos, {
      codigo: "seletor-invalido",
      gravidade: "info",
      detalhe: "<b>x</b>",
    });

    assert.equal(visivel.detalhe, "<b>x</b>");
  });
});
