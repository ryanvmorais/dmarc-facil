/**
 * @file Página da análise de cabeçalho: liga o formulário e desenha o resultado (spec 009).
 *
 * É o único módulo da ferramenta que toca o DOM. A leitura roda aqui mesmo, no clique: nada é
 * consultado, então não há o que esperar. Todo nó nasce de `criar` (dom.js), que só usa
 * `textContent`: o cabeçalho é dado de terceiros e pode trazer marcação.
 *
 * O texto colado não sai desta página: nada dele vai para o endereço, o histórico, o armazenamento
 * ou um link, e o lint proíbe os caminhos para isso (ADR-5). Não faz nada ao ser importado.
 */

// @ts-check

import { c, desenharSelo, icone, irAoResultado, pegar, trechos } from "../desenho.js";
import { analisarCabecalho } from "./analise.js";
import { apresentarCabecalho, apresentarRecusa } from "./apresentacao.js";

/** @typedef {import("./analise.js").RecusaCabecalho} RecusaCabecalho */
/** @typedef {import("./apresentacao.js").CabecalhoVisivel} CabecalhoVisivel */
/** @typedef {import("./apresentacao.js").CaminhoVisivel} CaminhoVisivel */
/** @typedef {import("./apresentacao.js").EtapaVisivel} EtapaVisivel */
/** @typedef {import("./apresentacao.js").LinhaEndereco} LinhaEndereco */
/** @typedef {import("./apresentacao.js").LinhaMetodo} LinhaMetodo */
/** @typedef {import("./enderecos.js").Relacao} Relacao */
/** @typedef {import("./textos/tipos.js").Textos} Textos */

// ---------------------------------------------------------------------------
// CONSTANTES
// ---------------------------------------------------------------------------

// Traços do ícone de cada relação entre domínios (viewBox 14x14). A cor é sempre a neutra: os
// nomes não provam nada, e o amarelo ou o vermelho afirmariam uma suspeita (RF-08).
/** @type {Record<Relacao, string>} */
const ICONES_RELACAO = {
  mesmo: "M3 5h8M3 9h8",
  subdominio: "M3 2v6h8M8 5l3 3-3 3",
  diferente: "M3 5h8M3 9h8M9.5 2l-5 10",
};

// ---------------------------------------------------------------------------
// PEÇAS
// ---------------------------------------------------------------------------

/**
 * @param {string} classe - A classe do parágrafo.
 * @param {string | null} texto - O texto, com trechos entre crases; `null` não desenha nada.
 * @returns {Element | null} O parágrafo.
 */
const paragrafo = (classe, texto) =>
  texto === null ? null : c("p", { class: classe }, trechos(texto));

/**
 * @param {string} frase - A frase principal, que é o título do resultado.
 * @returns {Element} O título, que recebe o foco quando o resultado chega (ADR-14).
 */
const tituloDoResultado = (frase) =>
  c("h2", { class: "titulo frase", id: "titulo-resultado", tabindex: -1 }, trechos(frase));

/**
 * @param {string} titulo - O título do cartão.
 * @param {Array<Element | null>} filhos - O que há dentro dele.
 * @returns {Element} O cartão.
 */
const cartao = (titulo, filhos) => c("div", { class: "cartao" }, [c("h3", {}, titulo), ...filhos]);

// ---------------------------------------------------------------------------
// CARTÕES
// ---------------------------------------------------------------------------

/**
 * @param {LinhaMetodo} linha - Um dos três métodos.
 * @returns {Element} O nome, o selo, a explicação e o resultado como está no cabeçalho.
 */
const desenharMetodo = ({ metodo, selo, valor, explicacao, assinaturas, noTexto }) =>
  c("li", { class: "linha" }, [
    c("div", { class: "linha-topo" }, [
      c("span", { class: "linha-nome" }, [metodo, c("span", { class: "so-leitor" }, ":\u{a0}")]),
      desenharSelo(selo),
      valor === null ? null : c("span", { class: "linha-valor" }, trechos(valor)),
    ]),
    paragrafo("linha-texto", explicacao),
    assinaturas.length === 0
      ? null
      : c(
          "ul",
          { class: "assinaturas" },
          assinaturas.map((item) => c("li", { class: "linha-valor" }, trechos(item))),
        ),
    paragrafo("linha-campo", noTexto),
  ]);

/**
 * @param {NonNullable<CabecalhoVisivel["outros"]>} outros - Os registros abaixo do primeiro.
 * @returns {Element} A lista recolhida.
 */
const desenharOutros = ({ titulo, itens }) =>
  c("details", { class: "tentados" }, [
    c("summary", {}, titulo),
    ...itens.map((item) => paragrafo("linha-texto", item)),
  ]);

/**
 * @param {LinhaEndereco} linha - Um dos três campos de endereço.
 * @returns {Element} O papel do campo, os endereços, a relação e a explicação.
 */
const desenharEndereco = ({ rotulo, campo, nomeExibido, enderecos, selo, explicacao }) =>
  c("li", { class: "linha" }, [
    c("div", { class: "linha-topo" }, [
      c("span", { class: "linha-nome" }, rotulo),
      c("span", { class: "linha-campo" }, [c("code", { class: "codigo" }, campo)]),
    ]),
    nomeExibido === null ? null : c("p", { class: "nome-exibido" }, nomeExibido),
    ...enderecos.map((endereco) => c("p", { class: "endereco" }, endereco)),
    selo === null
      ? null
      : c("div", { class: "linha-topo" }, [
          c("span", { class: "selo selo-nao-verificado" }, [
            icone(ICONES_RELACAO[selo.relacao]),
            selo.texto,
          ]),
        ]),
    paragrafo("linha-texto", explicacao),
  ]);

/**
 * @param {EtapaVisivel} etapa - Uma passagem de servidor a servidor.
 * @returns {Element} Quem recebeu, de quem, quando e a espera.
 */
const desenharEtapa = ({ nome, de, espera, horario, motivo, cheia, soLeitor }) =>
  c("li", { class: cheia ? "etapa etapa-registrada" : "etapa" }, [
    c("p", { class: "etapa-nome" }, nome),
    paragrafo("etapa-de", de),
    c("p", { class: "etapa-hora" }, [
      // A distância entre os dois é só do CSS: sem a vírgula, o leitor de tela os lê grudados.
      espera === null
        ? null
        : c("span", { class: "espera" }, [espera, c("span", { class: "so-leitor" }, ",\u{a0}")]),
      c("span", {}, horario),
    ]),
    paragrafo("etapa-motivo", motivo),
    soLeitor === null ? null : c("p", { class: "so-leitor" }, soLeitor),
  ]);

/**
 * @param {CaminhoVisivel} caminho - As etapas, ou só a nota que diz que o texto não as traz.
 * @returns {Array<Element | null>} O que vai dentro do cartão.
 */
const desenharCaminho = ({ nota, etapas, total }) =>
  etapas.length === 0
    ? [paragrafo("resumo resumo-suave", nota)]
    : [
        paragrafo("cartao-nota", nota),
        c("ol", { class: "caminho" }, etapas.map(desenharEtapa)),
        total === null
          ? null
          : c("p", { class: "total" }, [`${total.rotulo} `, c("strong", {}, total.valor)]),
      ];

// ---------------------------------------------------------------------------
// RESULTADO
// ---------------------------------------------------------------------------

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {CabecalhoVisivel} visivel - O que `apresentarCabecalho` devolveu.
 * @returns {Array<Element | null>} A resposta primeiro, e depois os três cartões.
 */
const desenharAnalise = (textos, visivel) => [
  visivel.mensagem === null ? null : c("p", { class: "mensagem" }, visivel.mensagem),
  tituloDoResultado(visivel.frase),
  paragrafo("sentido", visivel.sentido),
  paragrafo("quem-afirma", visivel.quemAfirma),
  cartao(textos.cartoes.registros, [
    c("ul", { class: "linhas" }, visivel.registros.map(desenharMetodo)),
    visivel.outros === null ? null : desenharOutros(visivel.outros),
  ]),
  cartao(textos.cartoes.enderecos, [
    c("ul", { class: "linhas" }, visivel.enderecos.map(desenharEndereco)),
  ]),
  cartao(textos.cartoes.caminho, desenharCaminho(visivel.caminho)),
  visivel.avisos.length === 0
    ? null
    : c(
        "div",
        { class: "avisos" },
        visivel.avisos.map((aviso) => paragrafo("nota", aviso)),
      ),
];

/**
 * Os passos para achar o cabeçalho, copiados da seção fixa da página: eles têm um lugar só por
 * idioma, o HTML.
 *
 * @returns {Element} A lista, um item por programa de e-mail.
 */
const copiarPassos = () => {
  const limpar = (/** @type {Element | null} */ no) =>
    (no?.textContent ?? "").replace(/\s+/g, " ").trim();
  return c(
    "ul",
    { class: "passos" },
    [...pegar("onde").querySelectorAll(".apoio-item")].map((item) =>
      c("li", {}, [
        c("strong", {}, `${limpar(item.querySelector("h3"))}:`),
        ` ${limpar(item.querySelector("p"))}`,
      ]),
    ),
  );
};

// ---------------------------------------------------------------------------
// PÁGINA
// ---------------------------------------------------------------------------

/**
 * Liga a página: o formulário, o exemplo e a volta ao texto do visitante.
 *
 * @param {Textos} textos - O catálogo do idioma da página.
 */
export const iniciarCabecalho = (textos) => {
  const campo = /** @type {HTMLTextAreaElement} */ (pegar("cabecalho"));
  const erro = pegar("erro-cabecalho");
  const erroTexto = pegar("erro-cabecalho-texto");
  const resultado = pegar("resultado");
  const aviso = pegar("guardado");
  const avisoExemplo = pegar("guardado-exemplo");
  const avisoTexto = pegar("guardado-texto");
  const botaoVoltar = pegar("botao-voltar");
  const apoio = pegar("onde");

  // O texto do visitante enquanto o exemplo ocupa o campo (ADR-15). Só vive nesta variável.
  let guardado = "";

  /** Diz se o que está no campo é o exemplo e se há um texto do visitante para onde voltar. */
  const atualizarAviso = () => {
    const ehExemplo = campo.value === textos.exemplo;
    avisoExemplo.hidden = !ehExemplo;
    avisoTexto.hidden = guardado === "";
    botaoVoltar.hidden = guardado === "";
    aviso.hidden = !ehExemplo && guardado === "";
  };

  /** Tira da tela o resultado e o erro: nunca ficam à vista dados de duas mensagens (RF-02). */
  const limpar = () => {
    resultado.replaceChildren();
    resultado.hidden = true;
    apoio.hidden = false;
    erro.hidden = true;
    erroTexto.textContent = "";
    campo.removeAttribute("aria-invalid");
  };

  /** @param {Array<Element | null>} nos - O que mostrar no lugar do resultado. */
  const mostrar = (nos) => {
    resultado.replaceChildren(...nos.filter((no) => no !== null));
    resultado.hidden = false;
    irAoResultado(pegar("titulo-resultado"), {
      inexistente: false,
      rolou: false,
      semMovimento: matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
  };

  /** @param {RecusaCabecalho} recusa - Por que o texto não foi lido. */
  const recusar = (recusa) => {
    const { titulo, texto } = apresentarRecusa(textos, recusa);
    if (titulo !== null) {
      mostrar([
        c("div", { class: "cartao" }, [
          tituloDoResultado(titulo),
          paragrafo("resumo resumo-suave", texto),
          copiarPassos(),
        ]),
      ]);
      // Os passos já estão no cartão: a seção logo abaixo só os repetiria.
      apoio.hidden = true;
      return;
    }
    erroTexto.textContent = texto;
    erro.hidden = false;
    campo.setAttribute("aria-invalid", "true");
    campo.focus();
  };

  const analisar = () => {
    limpar();
    const analise = analisarCabecalho(campo.value);
    if (analise.ok && campo.value !== textos.exemplo) {
      // Outro texto foi lido: o que estava guardado já não é o que a pessoa quer de volta.
      guardado = "";
    }
    atualizarAviso();
    if (!analise.ok) {
      recusar(analise);
      return;
    }
    mostrar(desenharAnalise(textos, apresentarCabecalho(textos, analise)));
  };

  pegar("formulario").addEventListener("submit", (evento) => {
    evento.preventDefault();
    analisar();
  });

  pegar("botao-exemplo").addEventListener("click", () => {
    if (campo.value.trim() !== "" && campo.value !== textos.exemplo) {
      guardado = campo.value;
    }
    campo.value = textos.exemplo;
    analisar();
  });

  botaoVoltar.addEventListener("click", () => {
    limpar();
    campo.value = guardado;
    guardado = "";
    // Antes de o aviso sumir com o botão, que tem o foco.
    campo.focus();
    atualizarAviso();
  });

  campo.addEventListener("input", atualizarAviso);

  // Com a seção escondida, o link para ela leva aos mesmos passos, no cartão.
  pegar("link-onde").addEventListener("click", (evento) => {
    if (apoio.hidden) {
      evento.preventDefault();
      pegar("titulo-resultado").focus();
    }
  });

  // O navegador pode devolver ao campo o texto de antes de recarregar: a página começa vazia
  // (RF-09).
  campo.value = "";
};
