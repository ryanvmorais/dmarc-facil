/**
 * @file Um `Authentication-Results` → o servidor que o escreveu e o que ele registrou de SPF, DKIM
 * e DMARC (RF-05 da spec 009, RFC 8601).
 *
 * O campo tem a forma `servidor; método=resultado (comentário) tipo.propriedade=valor; ...`. O que
 * está nele é uma afirmação, e quem envia também consegue escrever um campo desses: este módulo
 * só lê, e quem o usa diz na tela quem afirma. Método e resultado não diferenciam maiúsculas; o
 * que a norma não prevê vira `desconhecido`, com o texto original ao lado.
 *
 * É puro: sem DOM, sem rede e sem frase.
 */

// @ts-check

import { separar } from "./campos.js";

/** @typedef {import("./campos.js").Parte} Parte */
/** @typedef {"spf" | "dkim" | "dmarc"} Metodo */
/**
 * @typedef {"pass" | "fail" | "softfail" | "none" | "neutral" | "policy" | "temperror"
 *   | "permerror" | "desconhecido"} Codigo
 */
/**
 * O resultado de um método.
 *
 * @typedef {object} Resultado
 * @property {Codigo} codigo
 * @property {string} cru - O resultado como o servidor o escreveu.
 * @property {string | null} dominio - O domínio a que ele se refere, se o campo o traz.
 * @property {string | null} origem - A propriedade de onde veio o domínio, ex.: ``"smtp.helo"``.
 */
/**
 * Um `Authentication-Results`.
 *
 * @typedef {object} Registro
 * @property {string | null} servidor - O nome de quem escreveu, ou ``null`` se o campo não o traz.
 * @property {boolean} nadaVerificado - O campo diz só `none`: nenhuma verificação foi feita.
 * @property {boolean} incompleto - Há aspas ou comentário sem fim: o que vem depois não foi lido.
 * @property {Record<Metodo, Resultado[]>} metodos
 */
/**
 * @typedef {object} Par
 * @property {string} chave - Em minúsculas, ex.: ``"spf"`` ou ``"smtp.mailfrom"``.
 * @property {string} valor
 * @property {number} inicio - O índice da primeira parte da chave.
 */

// ---------------------------------------------------------------------------
// O QUE A NORMA PREVÊ
// ---------------------------------------------------------------------------

/** @type {readonly Metodo[]} */
export const METODOS = ["spf", "dkim", "dmarc"];

// O que cada método pode dizer (RFC 8601, seções 2.7.1 e 2.7.2; RFC 9989, seção 9.2). A lista é por
// método porque `softfail` só existe no SPF, e `neutral` e `policy` não existem no DMARC.
/** @type {Record<Metodo, readonly Codigo[]>} */
export const RESULTADOS = {
  spf: ["pass", "fail", "softfail", "none", "neutral", "policy", "temperror", "permerror"],
  dkim: ["pass", "fail", "none", "neutral", "policy", "temperror", "permerror"],
  dmarc: ["pass", "fail", "none", "temperror", "permerror"],
};

// Onde está o domínio, na ordem de preferência. O DKIM pode vir só com `header.i`, a identidade de
// quem assinou: há provedor grande que escreve assim.
/** @type {Record<Metodo, readonly string[]>} */
const PROPRIEDADES = {
  spf: ["smtp.mailfrom", "smtp.helo"],
  dkim: ["header.d", "header.i"],
  dmarc: ["header.from"],
};

// Do mais cauteloso ao menos. Com mais de um resultado do mesmo método, vale o primeiro desta
// lista que aparecer (ADR-8).
/** @type {readonly Codigo[]} */
const CAUTELA = [
  "fail",
  "softfail",
  "policy",
  "permerror",
  "temperror",
  "desconhecido",
  "neutral",
  "none",
  "pass",
];

// ---------------------------------------------------------------------------
// PARES `CHAVE=VALOR`
// ---------------------------------------------------------------------------

/**
 * @param {Parte | undefined} parte - Uma parte do valor.
 * @returns {boolean} Se é o sinal de igual.
 */
const ehIgual = (parte) => parte?.tipo === "separador" && parte.texto === "=";

/**
 * Junta uma parte às que vêm coladas nela: um valor sem aspas pode ter `=` no meio, como a
 * assinatura em base64 do `header.b`.
 *
 * @param {Parte[]} partes - As partes de uma seção, sem comentários.
 * @param {number} inicio - Por onde começar.
 * @returns {{ texto: string, fim: number }} O texto junto e o índice da primeira parte de fora.
 */
const juntarColadas = (partes, inicio) => {
  let texto = partes[inicio]?.texto ?? "";
  let fim = inicio + 1;
  while (partes[fim]?.colada) {
    texto += partes[fim]?.texto;
    fim += 1;
  }
  return { texto, fim };
};

/**
 * Lê os pares `chave=valor` de uma seção. Os espaços são livres: a norma aceita
 * `dkim / 1 = fail` (RFC 8601, apêndice B.7).
 *
 * @param {Parte[]} partes - As partes da seção, sem comentários.
 * @returns {Par[]} Os pares, na ordem. Palavra sem `=` é pulada.
 */
const lerPares = (partes) => {
  /** @type {Par[]} */
  const pares = [];
  let chave = "";
  let inicio = 0;
  let i = 0;

  while (i < partes.length) {
    const parte = /** @type {Parte} */ (partes[i]);
    if (ehIgual(parte)) {
      const seguinte = partes[i + 1];
      // Em `smtp.mailfrom= smtp.helo=x`, o que vem depois do espaço é a próxima chave, e o valor
      // ficou vazio (aviso automático, sem remetente).
      const vazio = seguinte === undefined || (!seguinte.colada && ehIgual(partes[i + 2]));
      const { texto, fim } = vazio ? { texto: "", fim: i + 1 } : juntarColadas(partes, i + 1);
      if (chave !== "") {
        pares.push({ chave: chave.toLowerCase(), valor: texto, inicio });
      }
      chave = "";
      i = fim;
    } else {
      // A barra da versão e o ponto da propriedade ligam palavras separadas por espaço. Olha-se a
      // parte anterior, e não a chave já montada: relê-la a cada parte deixaria de ser linear.
      const anterior = partes[i - 1]?.texto ?? "";
      const continua =
        chave !== "" &&
        (parte.colada || /^[./]/.test(parte.texto) || /[./]/.test(anterior.slice(-1)));
      if (!continua) {
        chave = "";
        inicio = i;
      }
      chave += parte.texto;
      i += 1;
    }
  }
  return pares;
};

// ---------------------------------------------------------------------------
// RESULTADOS
// ---------------------------------------------------------------------------

/**
 * @param {string} valor - O valor de uma propriedade: um domínio ou um endereço.
 * @returns {string | null} O domínio, ou ``null`` se não há um. Sem ponto não é domínio: há
 *   servidor que escreve `header.d=none` quando não existe assinatura.
 */
const dominioDe = (valor) => {
  const endereco = valor.startsWith("<") && valor.endsWith(">") ? valor.slice(1, -1) : valor;
  const dominio = endereco.slice(endereco.lastIndexOf("@") + 1);
  return dominio.includes(".") ? dominio : null;
};

/**
 * @param {Par[]} pares - Os pares de uma seção; o primeiro é o método.
 * @returns {{ metodo: Metodo, resultado: Resultado } | null} O resultado, ou ``null`` se a seção
 *   não traz um método que a página mostra.
 */
const lerResultado = (pares) => {
  const primeiro = pares[0];
  // O método pode trazer a versão: `dkim/1`.
  const nome = primeiro?.chave.split("/", 1)[0];
  const metodo = METODOS.find((conhecido) => conhecido === nome);
  if (primeiro === undefined || metodo === undefined || primeiro.valor === "") {
    return null;
  }

  const cru = primeiro.valor;
  const codigo = RESULTADOS[metodo].find((previsto) => previsto === cru.toLowerCase());
  /** @type {Resultado} */
  const resultado = { codigo: codigo ?? "desconhecido", cru, dominio: null, origem: null };
  for (const origem of PROPRIEDADES[metodo]) {
    const dominio = dominioDe(pares.find(({ chave }) => chave === origem)?.valor ?? "");
    if (dominio !== null) {
      return { metodo, resultado: { ...resultado, dominio, origem } };
    }
  }
  return { metodo, resultado };
};

// ---------------------------------------------------------------------------
// O CAMPO
// ---------------------------------------------------------------------------

/**
 * Separa o campo nas seções entre `;`, sem os comentários. Seção vazia só é guardada se for a
 * primeira (o campo sem o nome do servidor): um texto feito só de `;` criaria um milhão de listas.
 *
 * @param {Parte[]} partes - As partes do valor do campo.
 * @returns {Parte[][]} As seções; a primeira é a do servidor.
 */
const partirSecoes = (partes) => {
  /** @type {Parte[]} */
  let atual = [];
  const secoes = [atual];
  for (const parte of partes) {
    if (parte.tipo === "separador" && parte.texto === ";") {
      if (atual.length > 0 || secoes.length === 1) {
        atual = [];
        secoes.push(atual);
      }
    } else if (parte.tipo !== "comentario") {
      atual.push(parte);
    }
  }
  return secoes;
};

/**
 * Lê o valor de um `Authentication-Results`.
 *
 * O nome do servidor é a primeira palavra. Se ela é a chave de um par (`spf=pass ...`), o campo não
 * traz o nome (ADR-9): a norma o exige, mas há servidores que não o escrevem.
 *
 * @param {string} valor - O valor do campo, já desdobrado.
 * @returns {Registro} O que o campo registra. Nunca lança.
 */
export const lerAutenticacao = (valor) => {
  const partes = separar(valor, ";=");
  const secoes = partirSecoes(partes);
  const pares = secoes.map(lerPares);
  const primeira = secoes[0] ?? [];
  // `none` só conta depois do nome do servidor, ou sozinho no campo inteiro.
  const soNone = (secoes.length === 1 ? secoes : secoes.slice(1)).some(
    (secao) => secao.length === 1 && secao[0]?.texto.toLowerCase() === "none",
  );
  const nadaVerificado = soNone && pares.every((daSecao) => daSecao.length === 0);
  const semNome = pares[0]?.[0]?.inicio === 0 || (nadaVerificado && secoes.length === 1);

  /** @type {Registro["metodos"]} */
  const metodos = { spf: [], dkim: [], dmarc: [] };
  for (const daSecao of pares) {
    const lido = lerResultado(daSecao);
    if (lido !== null) {
      metodos[lido.metodo].push(lido.resultado);
    }
  }
  return {
    servidor: semNome ? null : juntarColadas(primeira, 0).texto || null,
    nadaVerificado,
    incompleto: partes.at(-1)?.aberta ?? false,
    metodos,
  };
};

/**
 * Escolhe o resultado que vale quando o mesmo campo traz mais de um do mesmo método (ADR-8).
 *
 * No DKIM basta uma assinatura que passe. No SPF, o resultado do endereço de envio
 * (`smtp.mailfrom`) vale antes dos outros: há servidor que registra também o do nome de
 * apresentação e o de outras identidades. No mais, vale o mais cauteloso.
 *
 * @param {Metodo} metodo - O método.
 * @param {Resultado[]} resultados - Os resultados dele no campo.
 * @returns {Resultado | null} O que vale, ou ``null`` se não há nenhum.
 */
export const escolherResultado = (metodo, resultados) => {
  if (metodo === "dkim") {
    const passou = resultados.find(({ codigo }) => codigo === "pass");
    if (passou !== undefined) {
      return passou;
    }
  }
  const doEnvio = resultados.filter(({ origem }) => origem === "smtp.mailfrom");
  /** @type {Resultado | null} */
  let escolhido = null;
  for (const resultado of doEnvio.length > 0 ? doEnvio : resultados) {
    if (
      escolhido === null ||
      CAUTELA.indexOf(resultado.codigo) < CAUTELA.indexOf(escolhido.codigo)
    ) {
      escolhido = resultado;
    }
  }
  return escolhido;
};
