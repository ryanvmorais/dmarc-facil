/**
 * @file Configuração flat do ESLint.
 *
 * O código do navegador (`public/`) e o dos testes e configs (Node) rodam em ambientes
 * diferentes, então cada um recebe os seus globais: sem isso o `no-undef` acusaria `document`
 * no Node e `process` no navegador. O Prettier cuida do estilo; o ESLint 10 não traz regra
 * de formatação no preset recomendado, então não há o que desligar. Os `ignores` seguem o
 * `.prettierignore`.
 */

import js from "@eslint/js";
import globals from "globals";

// ---------------------------------------------------------------------------
// PROIBIÇÕES
// As listas ficam fora da configuração porque um bloco mais específico do ESLint substitui as
// opções de uma regra, em vez de somar: quem proíbe mais tem de repetir o que já era proibido.
// ---------------------------------------------------------------------------

// Conteúdo de registro TXT é dado de terceiros e pode conter `<script>`: nada de public/
// transforma texto em HTML nem em código. Todo nó nasce de `criar` (dom.js), com `textContent`.
// Ver o ⚠️ do CLAUDE.md e o ADR-9 da spec 006.
const PROPRIEDADES_PROIBIDAS = [
  { property: "innerHTML", message: "Use textContent: TXT é dado de terceiros." },
  { property: "outerHTML", message: "Use textContent: TXT é dado de terceiros." },
  { property: "insertAdjacentHTML", message: "Use criar() de dom.js." },
  { object: "document", property: "write", message: "Use criar() de dom.js." },
  { object: "document", property: "writeln", message: "Use criar() de dom.js." },
  // O idioma é o endereço da página, nunca o navegador do visitante, e a página não
  // guarda nada dele (ADR-10 da spec 008; "sem rastreador" é promessa que vira teste).
  { object: "navigator", property: "language", message: "O idioma é o endereço (ADR-10)." },
  { object: "navigator", property: "languages", message: "O idioma é o endereço (ADR-10)." },
  {
    object: "document",
    property: "cookie",
    message: "A página não guarda dado do visitante.",
  },
  {
    object: "window",
    property: "localStorage",
    message: "A página não guarda dado do visitante.",
  },
  {
    object: "window",
    property: "sessionStorage",
    message: "A página não guarda dado do visitante.",
  },
  {
    object: "window",
    property: "indexedDB",
    message: "A página não guarda dado do visitante.",
  },
];

const GLOBAIS_PROIBIDOS = [
  { name: "localStorage", message: "A página não guarda dado do visitante." },
  { name: "sessionStorage", message: "A página não guarda dado do visitante." },
  { name: "indexedDB", message: "A página não guarda dado do visitante." },
];

// A página de cabeçalho promete que o texto colado não sai do navegador. A política de segurança
// barra a conexão com outro endereço; aqui se barra também o que ela não vê: o endereço, o
// histórico e o pedido ao próprio site (ADR-5 da spec 009).
const SEM_SAIDA = "O cabeçalho colado não sai do navegador (ADR-5 da spec 009).";

const GLOBAIS_DE_SAIDA = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "WebTransport",
  "EventSource",
  "RTCPeerConnection",
  "Worker",
  "SharedWorker",
  "Image",
  "location",
  "history",
  "open",
];

// `open` também é atributo de `<details>`: como propriedade, só é proibido na janela.
const PROPRIEDADES_DE_SAIDA = [
  ...["sendBeacon", ...GLOBAIS_DE_SAIDA.filter((nome) => nome !== "open")].map((property) => ({
    property,
    message: SEM_SAIDA,
  })),
  ...["window", "globalThis", "self"].map((object) => ({
    object,
    property: "open",
    message: SEM_SAIDA,
  })),
];

const configuracao = [
  { ignores: ["node_modules/**", "coverage/**"] },
  js.configs.recommended,
  {
    // Regras além do recomendado: igualdade estrita e nada de `var`, porque o código roda
    // direto no navegador, sem transpilador que corrija descuido.
    rules: {
      eqeqeq: ["error", "always"],
      "no-var": "error",
      "prefer-const": "error",
    },
  },
  {
    files: ["public/**/*.js"],
    languageOptions: { globals: globals.browser },
    rules: {
      "no-restricted-properties": ["error", ...PROPRIEDADES_PROIBIDAS],
      "no-restricted-globals": ["error", ...GLOBAIS_PROIBIDOS],
      "no-eval": "error",
      "no-new-func": "error",
      "no-implied-eval": "error",
    },
  },
  {
    // O que a página de cabeçalho carrega: os módulos dela e os quatro comuns (ADR-2 da spec 009).
    files: ["public/js/cabecalho/**/*.js", "public/js/{desenho,dom,dominio,preencher}.js"],
    rules: {
      "no-restricted-properties": ["error", ...PROPRIEDADES_PROIBIDAS, ...PROPRIEDADES_DE_SAIDA],
      "no-restricted-globals": [
        "error",
        ...GLOBAIS_PROIBIDOS,
        ...GLOBAIS_DE_SAIDA.map((name) => ({ name, message: SEM_SAIDA })),
      ],
      "no-restricted-syntax": ["error", { selector: "ImportExpression", message: SEM_SAIDA }],
    },
  },
  {
    files: ["test/**/*.js", "*.mjs", ".claude/**/*.mjs", "scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
];

export default configuracao;
