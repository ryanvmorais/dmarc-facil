/**
 * @file Os catálogos da análise de cabeçalho nunca dão veredito (RF-06 e RF-08, e o ADR-13,
 * da spec 009).
 *
 * Quem aplica um golpe pode passar nas três verificações com um domínio próprio, e uma mensagem
 * boa pode falhar. A página conta o que foi registrado; dizer que o e-mail é seguro ou falso seria
 * afirmar o que ela não sabe. O teste acha as palavras de veredito e só aceita as frases escritas
 * aqui: quem acrescentar outra decide isso de propósito.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { catalogosCabecalho } from "./ajudas/textos.js";

// ---------------------------------------------------------------------------
// PALAVRAS E EXCEÇÕES
// ---------------------------------------------------------------------------

const VEREDITO = {
  pt: /\b(?:segur[oa]s?|segurança|leg[ií]tim\w*|fals\w*|golp\w*|suspeit\w*|fraud\w*|confi[aá]ve\w*|perigos\w*|verdadeir\w*|aut[eê]ntic\w*|malicios\w*|phishing)/i,
  en: /\b(?:safe\w*|secur\w*|legit\w*|fake\w*|forged|scam\w*|suspicious|fraud\w*|trust\w*|dangerous|genuine|authentic|malicious|phishing|spoof\w*)/i,
};

// Cada uma nega o veredito ou conta uma possibilidade entre outras.
const ACEITAS = {
  pt: [
    "enderecos.relacao.diferente.replyTo",
    "explicacao.dmarc.fail.semDominio",
    "explicacao.dmarc.fail.texto",
    "sentido.passaram",
    "sentido.passaramSemDominio",
  ],
  en: [
    "enderecos.relacao.diferente.replyTo",
    "explicacao.dmarc.fail.semDominio",
    "explicacao.dmarc.fail.texto",
    "sentido.passaram",
    "sentido.passaramSemDominio",
  ],
};

// O trecho que faz de cada frase aceita uma negação ou uma possibilidade. Sem ele, a exceção
// deixaria passar a frase reescrita como afirmação.
const RESSALVAS = {
  pt: /não que a mensagem seja confiável|Acontece com mensagem falsificada, mas também com|sozinho, não prova golpe/,
  en: /not that the message is trustworthy|It happens with spoofed messages, but also with|on its own, does not prove a scam/,
};

/**
 * @param {unknown} no - Um catálogo, ou parte dele.
 * @param {string} [caminho] - O caminho até aqui.
 * @returns {Array<[string, string]>} O caminho e o texto de cada frase.
 */
const frasesDe = (no, caminho = "") =>
  typeof no === "string"
    ? [[caminho, no]]
    : Object.entries(/** @type {object} */ (no)).flatMap(([chave, valor]) =>
        frasesDe(valor, caminho === "" ? chave : `${caminho}.${chave}`),
      );

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("nenhum veredito nos catálogos", () => {
  for (const idioma of /** @type {const} */ (["pt", "en"])) {
    it(`${idioma}: só as frases aceitas têm palavra de veredito, e com a ressalva`, () => {
      // O exemplo é um cabeçalho, e não uma frase da página: `Authentication-Results` é nome de campo.
      const frases = frasesDe(catalogosCabecalho[idioma]).filter(
        ([caminho]) => caminho !== "exemplo",
      );
      const achadas = frases.filter(([, texto]) => VEREDITO[idioma].test(texto));

      assert.ok(frases.length > 80, `só ${frases.length} frases`);
      assert.deepEqual(achadas.map(([caminho]) => caminho).sort(), ACEITAS[idioma]);
      for (const [caminho, texto] of achadas) {
        assert.match(texto, RESSALVAS[idioma], caminho);
      }
    });
  }

  // Uma frase por palavra, para uma alternativa quebrada do padrão não passar despercebida.
  const ACUSA = {
    pt: [
      "Este e-mail é seguro.",
      "A mensagem é segura.",
      "Não há problema de segurança.",
      "O remetente é legítimo.",
      "A mensagem é falsa.",
      "O remetente foi falsificado.",
      "É golpe.",
      "O domínio é suspeito.",
      "É uma fraude.",
      "O remetente é confiável.",
      "É perigoso responder.",
      "O remetente é verdadeiro.",
      "A mensagem é autêntica.",
      "O texto é malicioso.",
      "Parece phishing.",
    ],
    en: [
      "This email is safe.",
      "The message is secure.",
      "The sender is legitimate.",
      "The message is fake.",
      "The sender was forged.",
      "It is a scam.",
      "The domain is suspicious.",
      "It is fraud.",
      "You can trust it.",
      "It is dangerous to reply.",
      "The sender is genuine.",
      "The message is authentic.",
      "The text is malicious.",
      "It looks like phishing.",
      "The sender was spoofed.",
    ],
  };
  const DEIXA = {
    pt: ["O servidor falhou.", "`mx.example.org` registrou: SPF passou", "A assinatura confere."],
    en: ["The check failed.", "`mx.example.org` recorded: SPF passed", "The signature checks out."],
  };

  for (const idioma of /** @type {const} */ (["pt", "en"])) {
    it(`${idioma}: a busca acusa cada palavra e deixa passar o resto`, () => {
      for (const frase of ACUSA[idioma]) {
        assert.match(frase, VEREDITO[idioma]);
        // Nenhuma delas passaria pela ressalva.
        assert.doesNotMatch(frase, RESSALVAS[idioma]);
      }
      for (const frase of DEIXA[idioma]) {
        assert.doesNotMatch(frase, VEREDITO[idioma]);
      }
    });
  }
});
