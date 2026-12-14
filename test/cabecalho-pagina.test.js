/**
 * @file Testes da página da análise de cabeçalho, do clique ao resultado desenhado (RF-02, RF-03,
 * RF-09 e RF-10 da spec 009; ADR-12, ADR-14 e ADR-15).
 *
 * A árvore é a do HTML de verdade, montada no documento falso, e o script é o que a página carrega:
 * um `id` trocado num lado só derruba tudo. O que depende de um navegador (a política, o histórico,
 * o campo vazio ao recarregar, o leitor de tela) é conferido à mão.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, describe, it } from "node:test";

import { analisarCabecalho, LIMITE_CARACTERES } from "../public/js/cabecalho/analise.js";
import { apresentarCabecalho } from "../public/js/cabecalho/apresentacao.js";
import { iniciarCabecalho } from "../public/js/cabecalho/pagina.js";
import { cabecalho, CENARIOS } from "./ajudas/cabecalhos.js";
import { montarPagina } from "./ajudas/documento-falso.js";
import { lerFolhas } from "./ajudas/folhas.js";
import { catalogosCabecalho } from "./ajudas/textos.js";

/** @typedef {import("./ajudas/documento-falso.js").NoFalso} NoFalso */
/** @typedef {import("../public/js/cabecalho/textos/tipos.js").Textos} Textos */

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

const PAGINAS = /** @type {const} */ ([
  { idioma: "pt", arquivo: "cabecalho-de-email/index.html" },
  { idioma: "en", arquivo: "en/email-header/index.html" },
]);

/** @type {Record<string, string>} */
const HTML = Object.fromEntries(
  await Promise.all(
    PAGINAS.map(async ({ idioma, arquivo }) => [
      idioma,
      await readFile(new URL(`../public/${arquivo}`, import.meta.url), "utf8"),
    ]),
  ),
);

/**
 * Abre a página de um idioma e a liga, como a entrada dela faz.
 *
 * @param {"pt" | "en"} [idioma="pt"] - O idioma.
 * @param {{ restaurado?: string, semMovimento?: boolean }} [opcoes] - O texto que o navegador
 *   devolveu ao campo ao recarregar, e se a pessoa pediu movimento reduzido.
 */
const abrir = (idioma = "pt", { restaurado = "", semMovimento = false } = {}) => {
  const { raiz, documento, pegar } = montarPagina(HTML[idioma] ?? "");
  globalThis.document = documento;
  globalThis.matchMedia = /** @type {any} */ (
    (/** @type {string} */ consulta) => ({
      matches: semMovimento && consulta === "(prefers-reduced-motion: reduce)",
    })
  );
  const campo = pegar("cabecalho");
  campo.value = restaurado;
  iniciarCabecalho(catalogosCabecalho[idioma]);
  return {
    raiz,
    campo,
    pegar,
    resultado: pegar("resultado"),
    exemplo: () => pegar("botao-exemplo").disparar("click"),
    voltar: () => pegar("botao-voltar").disparar("click"),
    /** @param {string} texto Cola o texto, sem analisar. */
    colar: (texto) => {
      campo.value = texto;
      campo.disparar("input");
    },
    /** @param {string} texto @returns {boolean} Se o envio do formulário foi impedido. */
    analisar: (texto) => {
      campo.value = texto;
      campo.disparar("input");
      return pegar("formulario").disparar("submit");
    },
  };
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "document");
  Reflect.deleteProperty(globalThis, "matchMedia");
});

/**
 * @param {string} texto - Um texto com trechos entre crases e espaço inseparável.
 * @returns {string} O mesmo como aparece na tela, para comparar.
 */
const naTela = (texto) => texto.replaceAll("`", "").replace(/\s+/g, " ").trim();

/**
 * @param {unknown} valor - O que a apresentação devolveu, ou parte.
 * @returns {string[]} Todo texto dela, menos os códigos que viram ícone e cor.
 */
const textosDe = (valor) => {
  if (typeof valor === "string") {
    return [valor];
  }
  return valor !== null && typeof valor === "object"
    ? Object.entries(valor)
        .filter(([chave]) => chave !== "estado" && chave !== "relacao")
        .flatMap(([, item]) => textosDe(item))
    : [];
};

// ---------------------------------------------------------------------------
// ANALISAR
// ---------------------------------------------------------------------------

for (const { idioma } of PAGINAS) {
  const textos = catalogosCabecalho[idioma];

  describe(`analisar (${idioma})`, () => {
    it("começa com o campo vazio, mesmo se o navegador devolveu o texto de antes (RF-09)", () => {
      const pagina = abrir(idioma, { restaurado: CENARIOS.resultado });

      assert.equal(pagina.campo.value, "");
      assert.equal(pagina.resultado.hidden, true);
      assert.equal(pagina.pegar("erro-cabecalho").hidden, true);
      assert.equal(pagina.pegar("guardado").hidden, true);
      assert.equal(pagina.raiz.focado, null);
    });

    it("impede o envio do formulário, que levaria a outro endereço", () => {
      for (const texto of ["", CENARIOS.resultado]) {
        assert.equal(abrir(idioma).analisar(texto), true);
      }
    });

    for (const [nome, texto] of Object.entries(CENARIOS)) {
      it(`mostra tudo o que a apresentação devolve, na mesma ordem: ${nome}`, () => {
        const pagina = abrir(idioma);
        pagina.analisar(texto);

        const analise = analisarCabecalho(texto);
        assert.ok(analise.ok);
        const visivel = apresentarCabecalho(textos, analise);
        const tela = naTela(pagina.resultado.texto());
        const { mensagem, frase, sentido, quemAfirma, registros, outros, enderecos, avisos } =
          visivel;
        const { nota, etapas, total } = visivel.caminho;
        const emOrdem = [
          ...textosDe([mensagem, frase, sentido, quemAfirma, textos.cartoes.registros]),
          ...registros.flatMap(({ metodo, selo, valor, ...resto }) =>
            textosDe([metodo, selo, valor, resto.explicacao, resto.assinaturas, resto.noTexto]),
          ),
          ...textosDe([outros, textos.cartoes.enderecos]),
          ...enderecos.flatMap((linha) =>
            textosDe([
              linha.rotulo,
              linha.campo,
              linha.nomeExibido,
              linha.enderecos,
              linha.selo,
              linha.explicacao,
            ]),
          ),
          ...textosDe([textos.cartoes.caminho, nota]),
          ...etapas.flatMap((etapa) =>
            textosDe([
              etapa.nome,
              etapa.de,
              etapa.espera,
              etapa.horario,
              etapa.motivo,
              etapa.soLeitor,
            ]),
          ),
          ...textosDe([total, avisos]),
        ].map(naTela);

        // Nada ficou de fora da lista acima.
        assert.deepEqual(
          textosDe(visivel)
            .map(naTela)
            .filter((item) => !emOrdem.includes(item)),
          [],
        );
        let posicao = 0;
        for (const item of emOrdem) {
          const achado = tela.indexOf(item, posicao);
          assert.notEqual(achado, -1, `não achei, depois do anterior: ${item}`);
          posicao = achado + item.length;
        }
      });
    }

    it("leva o foco e a tela ao título, que é a frase principal (ADR-14)", () => {
      for (const semMovimento of [false, true]) {
        const pagina = abrir(idioma, { semMovimento });
        pagina.analisar(CENARIOS.resultado);
        const titulo = pagina.pegar("titulo-resultado");

        assert.equal(pagina.raiz.focado, titulo);
        assert.equal(titulo.tag, "h2");
        assert.equal(titulo.getAttribute("tabindex"), "-1");
        assert.match(titulo.texto(), /mx\.example\.org/);
        assert.deepEqual(pagina.raiz.rolado, {
          no: titulo,
          opcoes: { block: "start", behavior: semMovimento ? "instant" : "smooth" },
        });
      }
    });

    it("só a etapa do servidor que registrou em diante tem o traço cheio (ADR-7)", () => {
      const pagina = abrir(idioma);
      pagina.analisar(CENARIOS.resultado);
      const etapas = pagina.resultado.querySelectorAll(".etapa");

      assert.equal(etapas.length, 3);
      assert.deepEqual(
        etapas.map((no) => no.classes().includes("etapa-registrada")),
        [false, false, true],
      );
      // O que o tracejado diz aos olhos, o leitor de tela ouve.
      assert.deepEqual(
        etapas.map(
          (no) => no.querySelectorAll(".so-leitor").filter((item) => item.tag === "p").length,
        ),
        [1, 1, 0],
      );
    });

    it("separa a espera do horário também para o leitor de tela (RNF-04)", () => {
      const pagina = abrir(idioma);
      pagina.analisar(CENARIOS.resultado);
      const [primeira = "", ...demais] = pagina.resultado
        .querySelectorAll(".etapa-hora")
        .map((no) => no.texto());

      // A primeira etapa não tem espera: só o horário, sem vírgula sobrando na frente.
      assert.equal(demais.length, 2);
      assert.match(primeira, /^\S+ ?\d/);
      for (const linha of demais) {
        assert.match(linha, /^2 .*(?:depois|later),\u{a0}\S/u);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // RECUSAR
  // ---------------------------------------------------------------------------

  describe(`recusar (${idioma})`, () => {
    for (const [nome, texto, mensagem] of /** @type {const} */ ([
      ["campo vazio", "", textos.recusa.vazio],
      ["só espaços", " \n\t ", textos.recusa.vazio],
      ["texto grande demais", "a".repeat(LIMITE_CARACTERES + 1), null],
    ])) {
      it(`${nome}: o erro aparece ligado ao campo, que recebe o foco`, () => {
        const pagina = abrir(idioma);
        pagina.analisar(texto);
        const erro = pagina.pegar("erro-cabecalho");

        assert.equal(erro.hidden, false);
        assert.notEqual(erro.texto().trim(), "");
        if (mensagem !== null) {
          assert.equal(pagina.pegar("erro-cabecalho-texto").texto(), naTela(mensagem.texto));
        }
        assert.equal(pagina.campo.getAttribute("aria-invalid"), "true");
        assert.match(pagina.campo.getAttribute("aria-describedby") ?? "", /\berro-cabecalho\b/);
        assert.equal(pagina.raiz.focado, pagina.campo);
        assert.equal(pagina.resultado.hidden, true);
        // O texto continua no campo, para a pessoa corrigir.
        assert.equal(pagina.campo.value, texto);
      });
    }

    it("texto que não é um cabeçalho: o cartão traz os passos da própria página", () => {
      const pagina = abrir(idioma);
      pagina.analisar("Olá, tudo bem?");
      const passos = pagina.resultado.querySelectorAll("li").map((no) => naTela(no.texto()));
      const daPagina = pagina
        .pegar("onde")
        .querySelectorAll(".apoio-item")
        .map((no) => {
          const [titulo, texto] = [no.querySelector("h3"), no.querySelector("p")];
          return `${naTela(titulo?.texto() ?? "")}: ${naTela(texto?.texto() ?? "")}`;
        });

      assert.equal(passos.length, 3);
      assert.deepEqual(passos, daPagina);
      assert.equal(pagina.raiz.focado, pagina.pegar("titulo-resultado"));
      assert.equal(pagina.pegar("erro-cabecalho").hidden, true);
      assert.equal(pagina.campo.hasAttribute("aria-invalid"), false);
    });

    it("com os passos no cartão, a seção deles some, e o link dela leva ao cartão", () => {
      const pagina = abrir(idioma);
      // Com a seção à vista, o link é um link comum.
      assert.equal(pagina.pegar("link-onde").disparar("click"), false);

      pagina.analisar("Olá, tudo bem?");
      assert.equal(pagina.pegar("onde").hidden, true);
      pagina.campo.focus();
      assert.equal(pagina.pegar("link-onde").disparar("click"), true);
      assert.equal(pagina.raiz.focado, pagina.pegar("titulo-resultado"));

      pagina.analisar(CENARIOS.resultado);
      assert.equal(pagina.pegar("onde").hidden, false);
    });

    it("apaga o resultado anterior, e a análise seguinte apaga o erro (RF-02)", () => {
      const pagina = abrir(idioma);
      pagina.analisar(CENARIOS.resultado);
      assert.equal(pagina.resultado.hidden, false);

      pagina.analisar("");
      assert.equal(pagina.resultado.hidden, true);
      assert.equal(pagina.resultado.texto(), "");

      pagina.analisar(CENARIOS.passou);
      assert.equal(pagina.pegar("erro-cabecalho").hidden, true);
      assert.equal(pagina.pegar("erro-cabecalho-texto").texto(), "");
      assert.equal(pagina.campo.hasAttribute("aria-invalid"), false);
    });

    it("uma análise substitui a outra: nada da primeira mensagem continua na tela", () => {
      const pagina = abrir(idioma);
      pagina.analisar(CENARIOS.resultado);
      assert.match(pagina.resultado.texto(), /198\.51\.100\.23/);

      pagina.analisar(CENARIOS.passou);
      assert.doesNotMatch(pagina.resultado.texto(), /198\.51\.100\.23/);
      assert.equal(pagina.resultado.querySelectorAll(".frase").length, 1);
    });
  });

  // ---------------------------------------------------------------------------
  // EXEMPLO
  // ---------------------------------------------------------------------------

  describe(`exemplo (${idioma})`, () => {
    /** @param {ReturnType<typeof abrir>} pagina @returns {string[]} O que o aviso mostra. */
    const aviso = ({ pegar }) =>
      pegar("guardado").hidden
        ? []
        : ["guardado-exemplo", "guardado-texto", "botao-voltar"].filter((id) => !pegar(id).hidden);

    it("com o campo vazio: analisa o exemplo e diz que é um, sem oferecer volta", () => {
      const pagina = abrir(idioma);
      pagina.exemplo();

      assert.equal(pagina.campo.value, textos.exemplo);
      assert.equal(pagina.resultado.hidden, false);
      assert.deepEqual(aviso(pagina), ["guardado-exemplo"]);
      assert.equal(pagina.raiz.focado, pagina.pegar("titulo-resultado"));
    });

    it("com um texto no campo: guarda, avisa e devolve, mesmo com o exemplo pedido duas vezes", () => {
      const pagina = abrir(idioma);
      pagina.colar("o meu texto");
      pagina.exemplo();
      pagina.exemplo();

      assert.equal(pagina.campo.value, textos.exemplo);
      assert.deepEqual(aviso(pagina), ["guardado-exemplo", "guardado-texto", "botao-voltar"]);

      pagina.voltar();
      assert.equal(pagina.campo.value, "o meu texto");
      assert.equal(pagina.resultado.hidden, true);
      assert.equal(pagina.resultado.texto(), "");
      assert.equal(pagina.raiz.focado, pagina.campo);
      assert.deepEqual(aviso(pagina), []);
    });

    it("mexer no exemplo tira o nome de exemplo, e a volta ao texto continua", () => {
      const pagina = abrir(idioma);
      pagina.colar("o meu texto");
      pagina.exemplo();
      pagina.colar(`${textos.exemplo}\nX-Novo: 1`);

      assert.deepEqual(aviso(pagina), ["guardado-texto", "botao-voltar"]);
    });

    it("analisar outro texto descarta o guardado; uma recusa, não", () => {
      const pagina = abrir(idioma);
      pagina.colar("o meu texto");
      pagina.exemplo();
      pagina.analisar("");
      assert.deepEqual(aviso(pagina), ["guardado-texto", "botao-voltar"]);

      pagina.analisar(CENARIOS.passou);
      assert.deepEqual(aviso(pagina), []);
    });
  });
}

// ---------------------------------------------------------------------------
// TEXTO DE TERCEIROS
// ---------------------------------------------------------------------------

// Cada valor traz marcação, um esquema perigoso e um caractere que inverte a leitura.
const HOSTIL = "<b>javascript:x</b>\u{202e}";

/** @param {string} ponto - De onde o valor vem, para o teste achar cada um. */
const hostil = (ponto) => `${ponto}${HOSTIL}`;

// Um valor hostil em cada lugar que a página mostra.
const CABECALHO_HOSTIL = cabecalho(
  `Return-Path: <"${hostil("retorno")}"@example.net>`,
  `Authentication-Results: ${hostil("servidor")};\n spf=${hostil("spf")} smtp.mailfrom=example.net;\n dkim=pass header.d="${hostil("assina")}";\n dkim=fail header.d=example.net;\n dmarc=fail header.from="${hostil("dominio")}"`,
  `Authentication-Results: ${hostil("outro")}; spf=pass smtp.mailfrom="${hostil("outrodominio")}"`,
  `Received: from ${hostil("origem")} ([192.0.2.1])\n by ${hostil("destino")} with ESMTP;\n Sat, 12 Dec 2026 12:16:49 +0000`,
  `From: "${hostil("nome")}" <"${hostil("remetente")}"@example.com>`,
  `Reply-To: "${hostil("resposta")}"@example.org`,
  `Subject: ${hostil("assunto")}`,
);

describe("texto de terceiros na tela (RF-10, ADR-12)", () => {
  // As classes cujo conteúdo o CSS isola do texto em volta.
  const isoladas = async () => {
    const css = (await lerFolhas()).get("cabecalho.css") ?? "";
    const seletores = [...css.matchAll(/([^{}]+)\{[^{}]*unicode-bidi: isolate;[^{}]*\}/g)];
    return (seletores[0]?.[1] ?? "").match(/\.[\w-]+(?=,|\s*$)/gm)?.map((s) => s.slice(1)) ?? [];
  };

  it("a marcação vira texto: nenhum link, nenhuma tag do cabeçalho, nada em atributo", () => {
    const pagina = abrir();
    pagina.analisar(CABECALHO_HOSTIL);
    const nos = pagina.resultado.todos();
    const texto = pagina.resultado.texto();

    // Controle: cada valor chegou à tela, com a marcação à vista.
    for (const ponto of [
      "servidor",
      "spf",
      "outro",
      "origem",
      "destino",
      "nome",
      "remetente",
      "resposta",
      "retorno",
      "assunto",
    ]) {
      assert.match(texto, new RegExp(`${ponto}<b>`, "i"), ponto);
    }
    // No lugar de um domínio, o que não é um nome de domínio nem chega à tela.
    for (const ponto of ["assina", "dominio", "outrodominio"]) {
      assert.doesNotMatch(texto, new RegExp(`\\b${ponto}<`), ponto);
    }
    assert.deepEqual(
      nos.filter((no) => ["a", "b", "script", "img"].includes(no.tag)),
      [],
    );
    for (const no of nos) {
      for (const [nome, valor] of Object.entries(no.atributos)) {
        assert.doesNotMatch(valor, /javascript|<b>/i, `${no.tag} ${nome}`);
      }
    }
  });

  it("o caractere que inverte a leitura nunca chega à tela", () => {
    const pagina = abrir();
    pagina.analisar(CABECALHO_HOSTIL);

    assert.ok(CABECALHO_HOSTIL.includes("\u{202e}"));
    assert.doesNotMatch(pagina.resultado.texto(), /[\u{202a}-\u{202e}\u{2066}-\u{2069}]/u);
  });

  it("todo valor do cabeçalho está num elemento isolado pelo CSS", async () => {
    const classes = await isoladas();
    assert.ok(classes.includes("codigo") && classes.includes("endereco"), classes.join(" "));

    for (const { idioma } of PAGINAS) {
      const pagina = abrir(idioma);
      pagina.analisar(CABECALHO_HOSTIL);
      const soltos = pagina.resultado
        .todos()
        .filter((no) => no.tag === "#texto" && no.conteudo.includes("<b>"))
        .filter((no) => !no.ancestrais().some((a) => a.classes().some((x) => classes.includes(x))))
        // O nome citado na explicação do From: sem caractere de direção e com aspas e letra latina
        // logo depois, ele não troca a ordem de nada em volta.
        .filter((no) => !/^[^<]*“nome<b>[^“”]*” \p{Script=Latin}/u.test(no.conteudo))
        .map((no) => no.conteudo);

      assert.deepEqual(soltos, [], idioma);
    }
  });
});
