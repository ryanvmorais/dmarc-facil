/**
 * @file Testes das regras de tipografia que valem para a página inteira.
 *
 * Sem navegador: lê `public/` como texto. Todo tamanho de letra sai da escala; o código no meio do
 * texto nunca fica abaixo de 12 px (no texto de 14 px, `0.85em` daria 11,9); o título é um texto
 * só; títulos e parágrafos evitam a palavra sozinha na última linha; domínio, registro e seletor
 * quebram em qualquer ponto, para não passar da tela; cada fonte nossa tem, logo
 * depois dela, uma reserva do aparelho com as mesmas medidas, para o texto não pular quando ela
 * chega. A medida num navegador de verdade (tamanho calculado, quebra de linha) fica fora deste
 * teste.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * @param {string} caminho - Caminho dentro de `public/`.
 * @returns {Promise<string>} O conteúdo do arquivo.
 */
const ler = (caminho) => readFile(new URL(`../public/${caminho}`, import.meta.url), "utf8");

const css = await ler("css/pagina.css");

/**
 * O corpo da primeira regra cujo seletor começa exatamente por `seletor`.
 *
 * @param {string} seletor - O seletor como está no CSS, ex.: ``".codigo"``.
 * @returns {string} O texto entre as chaves.
 */
const regra = (seletor) => {
  const achada = new RegExp(
    `(?:^|\\n)${seletor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`,
  ).exec(css);
  assert.ok(achada, `não achei a regra "${seletor}"`);
  return achada[1] ?? "";
};

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("tipografia da página", () => {
  it("todo tamanho de letra em px é um da escala", () => {
    // Tamanhos a 1 px um do outro (13, 14, 15) não se distinguem: a página parece ter níveis que
    // não tem. Um tamanho novo entra na escala de propósito, aqui e no comentário do CSS.
    const escala = [12, 14, 16, 18, 22, 24, 28, 44];
    const tamanhos = [...css.matchAll(/font-size: ([^;]+);/g)].map((m) => m[1] ?? "");
    const foraDaEscala = tamanhos.filter((valor) => {
      const px = /^(\d+)px$/.exec(valor)?.[1];
      // O código acompanha o texto em volta (`em`), com o piso da escala; o teste abaixo o confere.
      return valor !== "max(0.85em, 12px)" && !escala.includes(Number(px));
    });

    assert.ok(tamanhos.length > 30, "não achei os tamanhos do CSS");
    assert.deepEqual(foraDaEscala, []);
  });

  it("o código no meio do texto nunca fica abaixo de 12 px", () => {
    assert.match(regra(".codigo"), /font-size: max\(0\.85em, 12px\);/);
  });

  it("o título é um texto só, sem elemento dentro, nas duas páginas", async () => {
    // Um elemento dentro do h1 parte o texto em pedaços, e quando a fonte do título chega e a
    // quebra de linha muda, cada pedaço que troca de linha conta como deslocamento de layout
    // (o CLS do Lighthouse no celular passou de 0,1 com um <span> em volta de "e-mail").
    for (const pagina of ["index.html", "en/index.html"]) {
      const h1 = (await ler(pagina)).match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1];

      assert.ok(h1, `${pagina}: não achei o h1`);
      assert.doesNotMatch(h1, /</, `${pagina}: o h1 tem elemento dentro`);
    }
  });

  it("títulos, parágrafos e itens evitam a palavra sozinha na última linha", () => {
    assert.match(regra("h1,\nh2,\nh3,\np,\nli,\nsummary"), /text-wrap: pretty;/);
  });

  it("todo lugar que mostra o domínio, o registro ou o seletor quebra em qualquer ponto", () => {
    // Domínio, registro TXT e seletor não têm espaço onde quebrar: um domínio longo sem hífen no
    // título "Resultado para…" passava da tela de 320 px e a página rolava de lado (WCAG 1.4.10).
    for (const seletor of [
      ".resultado-titulo",
      ".codigo",
      ".registro",
      ".achado-detalhe",
      ".lista-seletores li",
    ]) {
      assert.match(regra(seletor), /overflow-wrap: anywhere;/, seletor);
    }
  });
});

describe("fontes de reserva", () => {
  // Cada fonte nossa, as reservas que vêm logo depois dela e as medidas verticais dela (em
  // milésimos do tamanho), que cada reserva copia: `ascent-override` vezes `size-adjust` volta à
  // ascendente da fonte, e o mesmo na descendente.
  const familias = [
    {
      fonte: "Sora",
      token: "--fonte-titulo",
      peso: "800",
      reservas: ["Sora reserva", "Sora reserva Roboto"],
      ascendente: 970,
      descendente: 290,
    },
    {
      fonte: "JetBrains Mono",
      token: "--fonte-codigo",
      peso: "400",
      reservas: ["JetBrains Mono reserva"],
      ascendente: 1020,
      descendente: 300,
    },
  ];

  /**
   * O corpo da `@font-face` de uma família.
   *
   * @param {string} familia - O nome da família, sem aspas.
   * @returns {string} O texto entre as chaves.
   */
  const fontFace = (familia) => {
    const achada = [...css.matchAll(/@font-face \{([^}]*)\}/g)].find((m) =>
      (m[1] ?? "").includes(`font-family: "${familia}";`),
    );
    assert.ok(achada, `não achei a @font-face de "${familia}"`);
    return achada[1] ?? "";
  };

  /**
   * O valor de um descritor em porcentagem, como número.
   *
   * @param {string} corpo - O corpo da `@font-face`.
   * @param {string} nome - O descritor, ex.: ``"size-adjust"``.
   * @returns {number} O número antes do `%`.
   */
  const porcentagem = (corpo, nome) => {
    const achado = new RegExp(`${nome}: ([\\d.]+)%;`).exec(corpo);
    assert.ok(achado, `sem ${nome}`);
    return Number(achado[1]);
  };

  for (const { fonte, token, peso, reservas, ascendente, descendente } of familias) {
    it(`${fonte}: as reservas vêm logo depois dela, antes da fonte do sistema`, () => {
      // Quem vem antes da reserva na lista é usado antes dela, e o texto volta a pular na troca.
      const lista = new RegExp(`${token}: ([^;]+);`).exec(css)?.[1];
      const esperado = [fonte, ...reservas].map((nome) => `"${nome}"`).join(", ");

      assert.ok(lista?.startsWith(`${esperado}, `), `${token}: ${lista}`);
    });

    for (const reserva of reservas) {
      it(`${reserva}: fonte do aparelho com o peso e as medidas da ${fonte}`, () => {
        const corpo = fontFace(reserva);
        const ajuste = porcentagem(corpo, "size-adjust") / 100;

        // Só `local()`: a reserva não baixa nada (a CSP e a privacidade não mudam).
        assert.match(corpo, /src:\s*local\(/);
        assert.doesNotMatch(corpo, /url\(/);
        // Com outro peso, o navegador engrossaria a fonte por conta própria e mudaria a largura.
        assert.match(corpo, new RegExp(`font-weight: ${peso};`));
        assert.ok(
          Math.abs(porcentagem(corpo, "ascent-override") * ajuste * 10 - ascendente) < 1,
          `ascent-override de ${reserva} não volta à ascendente da ${fonte}`,
        );
        assert.ok(
          Math.abs(porcentagem(corpo, "descent-override") * ajuste * 10 - descendente) < 1,
          `descent-override de ${reserva} não volta à descendente da ${fonte}`,
        );
        assert.equal(porcentagem(corpo, "line-gap-override"), 0);
      });
    }
  }
});
