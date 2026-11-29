/**
 * @file Testes de `criar` e `urlHttps`, a defesa do DOM contra dado de terceiros.
 *
 * Um registro TXT é texto de quem controla o DNS do domínio e pode trazer `<script>`,
 * `<img onerror>`, `javascript:`, aspas, caracteres de controle ou 100 KB. Aqui o ataque é
 * alimentado de verdade num documento falso que lança se alguém atribuir `innerHTML`: o
 * conteúdo hostil tem de virar um nó de texto, sem criar nenhum nó extra nem atributo.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { criar, urlHttps } from "../public/js/dom.js";
import { criarDocumentoFalso, NoFalso } from "./ajudas/documento-falso.js";

/** @param {unknown} no @returns {NoFalso} */
const falso = (no) => /** @type {NoFalso} */ (no);

// ---------------------------------------------------------------------------
// URL
// ---------------------------------------------------------------------------

describe("urlHttps", () => {
  it("aceita https e normaliza", () => {
    assert.equal(urlHttps("https://exemplo.com.br/doc"), "https://exemplo.com.br/doc");
  });

  /** @type {Array<[string, unknown]>} Rótulo e entrada recusada. */
  const recusadas = [
    ["http", "http://exemplo.com.br/"],
    ["javascript:", "javascript:alert(1)"],
    ["data:", "data:text/html,<script>alert(1)</script>"],
    ["relativa", "/pagina"],
    ["malformada", "https://"],
    ["com credencial", "https://usuario:senha@exemplo.com.br/"],
    // Cada parte da credencial sozinha: a recusa de uma não pode depender da outra.
    ["só com usuário", "https://usuario@exemplo.com.br/"],
    ["só com senha", "https://:senha@exemplo.com.br/"],
    ["vazia", ""],
    ["não é texto", 42],
    // Um `URL` https válido: só a guarda de tipo o recusa (o `new URL` o aceitaria).
    ["não é texto, mesmo sendo uma URL https", new URL("https://exemplo.com.br/")],
  ];

  for (const [rotulo, entrada] of recusadas) {
    it(`recusa ${rotulo}`, () => {
      assert.equal(urlHttps(entrada), null);
    });
  }
});

// ---------------------------------------------------------------------------
// TAGS E ATRIBUTOS
// ---------------------------------------------------------------------------

describe("criar: tags e atributos", () => {
  it("monta elemento com atributos e filhos", () => {
    const documento = criarDocumentoFalso();
    const filho = criar(documento, "span", {}, "dentro");
    const no = falso(
      criar(documento, "div", { class: "cartao", "aria-live": "polite" }, ["texto ", filho]),
    );

    assert.equal(no.tag, "div");
    // Elemento HTML nasce de `createElement` (sem namespace), não de `createElementNS`.
    assert.equal(no.namespace, "");
    assert.deepEqual(no.atributos, { class: "cartao", "aria-live": "polite" });
    assert.equal(no.texto(), "texto dentro");
  });

  // As listas de `dom.js`, escritas aqui na mesma ordem: tirar uma tag ou um atributo da lista
  // quebra o desenho da página, e acrescentar um é decisão consciente que muda este teste também.
  /** @type {string[]} */
  const tagsHtml = [
    "div",
    "section",
    "p",
    "h2",
    "h3",
    "ol",
    "ul",
    "li",
    "span",
    "strong",
    "code",
    "a",
    "details",
    "summary",
    "button",
    "form",
    "label",
    "input",
  ];

  for (const tag of tagsHtml) {
    it(`aceita a tag ${tag}, como elemento HTML`, () => {
      const no = falso(criar(criarDocumentoFalso(), tag));

      assert.equal(no.tag, tag);
      assert.equal(no.namespace, "");
    });
  }

  /** @type {string[]} */
  const tagsRecusadas = [
    "script",
    "iframe",
    "img",
    "style",
    "object",
    "link",
    "meta",
    "SCRIPT",
    // Quase-acertos das tags aceitas.
    "h1",
    "DIV",
    "sections",
  ];

  for (const tag of tagsRecusadas) {
    it(`recusa a tag ${tag}`, () => {
      assert.throws(() => criar(criarDocumentoFalso(), tag), {
        name: "TypeError",
        message: `Tag fora da lista: "${tag}".`,
      });
    });
  }

  /** @type {string[]} */
  const atributos = [
    "class",
    "id",
    "href",
    "rel",
    "type",
    "value",
    "for",
    "name",
    "role",
    "disabled",
    "hidden",
    "tabindex",
    "autocomplete",
    "placeholder",
    "viewBox",
    "d",
    "fill",
    "fill-rule",
    "width",
    "height",
    "stroke",
    "stroke-width",
    "stroke-linecap",
    "stroke-linejoin",
    "focusable",
    "aria-label",
    "aria-live",
  ];

  for (const nome of atributos) {
    it(`aceita o atributo ${nome}`, () => {
      // `href` só aceita https; o resto recebe um valor qualquer.
      const valor = nome === "href" ? "https://exemplo.com.br/" : "1";
      const no = falso(criar(criarDocumentoFalso(), "a", { [nome]: valor, rel: "noopener" }));

      assert.equal(no.atributos[nome], nome === "rel" ? "noopener" : valor);
    });
  }

  // `on*` e `style` caem na guarda própria, antes da lista: a mensagem diz qual guarda recusou.
  /** @type {string[]} */
  const atributosPerigosos = ["onclick", "onerror", "ONLOAD", "onAuxClick", "style", "STYLE"];

  for (const nome of atributosPerigosos) {
    it(`recusa o atributo ${nome} pela guarda de evento e estilo`, () => {
      assert.throws(() => criar(criarDocumentoFalso(), "div", { [nome]: "x" }), {
        name: "TypeError",
        message: `Atributo recusado: "${nome}".`,
      });
    });
  }

  /** @type {string[]} */
  const atributosForaDaLista = [
    "srcdoc",
    "src",
    "target",
    // Quase-acertos do `aria-*`: prefixo antes, número, hífen a mais e o prefixo sozinho.
    "data-aria-label",
    "aria-label1",
    "aria-label-x",
    "aria-",
  ];

  for (const nome of atributosForaDaLista) {
    it(`recusa o atributo ${nome} pela lista`, () => {
      assert.throws(() => criar(criarDocumentoFalso(), "div", { [nome]: "x" }), {
        name: "TypeError",
        message: `Atributo fora da lista: "${nome}".`,
      });
    });
  }

  it("omite o atributo com false, null e undefined, e deixa true sem valor", () => {
    const no = falso(
      criar(criarDocumentoFalso(), "button", {
        disabled: true,
        hidden: false,
        id: null,
        class: undefined,
      }),
    );

    assert.deepEqual(no.atributos, { disabled: "" });
  });

  it("cria SVG com createElementNS", () => {
    const svg = falso(
      criar(criarDocumentoFalso(), "svg", { viewBox: "0 0 10 10" }, [
        criar(criarDocumentoFalso(), "path", { d: "M0 0", "fill-rule": "evenodd" }),
      ]),
    );

    assert.equal(svg.namespace, "http://www.w3.org/2000/svg");
    assert.equal(svg.filhos[0]?.namespace, "http://www.w3.org/2000/svg");
    assert.equal(svg.filhos[0]?.atributos["fill-rule"], "evenodd");
  });

  it("ignora filho null, undefined e false", () => {
    const no = falso(criar(criarDocumentoFalso(), "p", {}, [null, "a", undefined, false, 2]));

    assert.equal(no.texto(), "a2");
  });
});

// ---------------------------------------------------------------------------
// LINKS
// ---------------------------------------------------------------------------

describe("criar: href", () => {
  it("aceita https e fixa rel noopener noreferrer", () => {
    const no = falso(criar(criarDocumentoFalso(), "a", { href: "https://exemplo.com.br/" }, "doc"));

    assert.equal(no.atributos["href"], "https://exemplo.com.br/");
    assert.equal(no.atributos["rel"], "noopener noreferrer");
  });

  it("grava o href normalizado pelo URL, não o texto recebido", () => {
    const no = falso(criar(criarDocumentoFalso(), "a", { href: "HTTPS://Exemplo.com.br" }, "doc"));

    assert.equal(no.atributos["href"], "https://exemplo.com.br/");
  });

  it("mantém o rel que o chamador deu", () => {
    const no = falso(
      criar(criarDocumentoFalso(), "a", { href: "https://exemplo.com.br/", rel: "noreferrer" }),
    );

    assert.equal(no.atributos["rel"], "noreferrer");
  });

  /** @type {string[]} */
  const hrefsRecusados = [
    "javascript:alert(1)",
    "data:text/html,x",
    "http://exemplo.com.br/",
    "/relativo",
    "mailto:relatorios@exemplo.com.br",
  ];

  for (const href of hrefsRecusados) {
    it(`recusa href ${href}`, () => {
      assert.throws(() => criar(criarDocumentoFalso(), "a", { href }, "x"), TypeError);
    });
  }
});

// ---------------------------------------------------------------------------
// DADO DE TERCEIROS
// ---------------------------------------------------------------------------

describe("criar: TXT hostil vira texto", () => {
  /** @type {Array<[string, string]>} Rótulo e conteúdo de um registro TXT malicioso. */
  const hostis = [
    ["script", "v=DMARC1; p=none; <script>alert(1)</script>"],
    ["img onerror", 'v=DMARC1; <img src=x onerror="alert(1)">'],
    ["javascript:", "v=DMARC1; rua=javascript:alert(1)"],
    ["aspas e sinais", `v=DMARC1; "';--></div><div onclick='x'>`],
    ["controle", "v=DMARC1;\u0000\u0007\u001b[31m‮"],
    ["100 KB", `v=DMARC1; ${"a".repeat(100_000)}`],
  ];

  for (const [rotulo, registro] of hostis) {
    it(`${rotulo}: um único nó de texto, sem elemento nem atributo extra`, () => {
      const documento = criarDocumentoFalso();
      const no = falso(criar(documento, "code", { class: "registro" }, registro));

      // Só o `code` e o nó de texto com o registro inteiro, intocado.
      assert.deepEqual(
        no.todos().map((n) => n.tag),
        ["code", "#texto"],
      );
      assert.equal(no.texto(), registro);
      assert.deepEqual(no.atributos, { class: "registro" });
    });
  }

  it("o texto hostil também é inofensivo como valor de atributo", () => {
    const hostil = '"><script>alert(1)</script>';
    const no = falso(criar(criarDocumentoFalso(), "span", { "aria-label": hostil }, "x"));

    assert.equal(no.atributos["aria-label"], hostil);
    assert.equal(no.filhos.length, 1);
  });

  it("o documento falso lança se alguém atribuir innerHTML ou outerHTML", () => {
    const no = new NoFalso("div");

    assert.throws(() => {
      /** @type {any} */ (no).innerHTML = "<script>";
    }, /innerHTML/);
    assert.throws(() => {
      /** @type {any} */ (no).outerHTML = "<script>";
    }, /outerHTML/);
  });
});
