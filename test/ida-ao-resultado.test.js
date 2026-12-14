/**
 * @file Testes da ida ao resultado (ADR-15 da spec 006): o foco sempre vai ao título, e a tela só
 * vai junto quando isso ajuda. O título é um falso que anota as chamadas, sem navegador; a posição
 * na tela é conferida num navegador de verdade, fora daqui.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { irAoResultado } from "../public/js/desenho.js";

/**
 * Chama `irAoResultado` com um título falso.
 *
 * @param {Partial<Parameters<typeof irAoResultado>[1]>} situacao - O que muda do caso comum.
 * @returns {{ foco: Array<FocusOptions | undefined>, rolagem: ScrollIntoViewOptions[] }} As
 *   chamadas recebidas.
 */
const ir = (situacao) => {
  /** @type {{ foco: Array<FocusOptions | undefined>, rolagem: ScrollIntoViewOptions[] }} */
  const chamadas = { foco: [], rolagem: [] };
  irAoResultado(
    {
      focus: (opcoes) => void chamadas.foco.push(opcoes),
      scrollIntoView: (opcoes) => void chamadas.rolagem.push(opcoes),
    },
    { inexistente: false, rolou: false, semMovimento: false, ...situacao },
  );
  return chamadas;
};

describe("irAoResultado", () => {
  it("leva o foco e a tela ao título do resultado", () => {
    assert.deepEqual(ir({}), {
      foco: [{ preventScroll: true }],
      rolagem: [{ block: "start", behavior: "smooth" }],
    });
  });

  it("vai sem animação para quem pediu menos movimento", () => {
    assert.deepEqual(ir({ semMovimento: true }).rolagem, [{ block: "start", behavior: "instant" }]);
  });

  it("não mexe na tela de quem já rolou, e o foco vai assim mesmo", () => {
    // `preventScroll` é o que impede o próprio foco de puxar a tela.
    assert.deepEqual(ir({ rolou: true }), { foco: [{ preventScroll: true }], rolagem: [] });
  });

  it("no domínio que não existe, deixa só a rolagem mínima do foco", () => {
    // Com `preventScroll`, o aviso ficaria fora de uma tela de 320 x 640.
    assert.deepEqual(ir({ inexistente: true }), { foco: [undefined], rolagem: [] });
  });
});
