/**
 * @file Os `Received` → as etapas do caminho, com quem entregou, quem recebeu, o horário e a espera
 * (RF-07 da spec 009, RFC 5321, seção 4.4).
 *
 * Cada servidor acrescenta o seu `Received` no topo, na forma `from quem entregou (comentário) by
 * quem recebeu with protocolo id código; horário`. Tudo abaixo do que o provedor de quem recebeu
 * escreveu pode ter sido inventado por quem enviou: este módulo marca onde começa o trecho do
 * servidor que registrou o resultado (ADR-7), e quem o usa diz isso na tela.
 *
 * É puro: sem DOM, sem rede e sem frase. O horário não passa pelo `Date.parse`, que aceita formatos
 * que mudam de um navegador para outro (ADR-10).
 */

// @ts-check

import { separar } from "./campos.js";

/** @typedef {import("./campos.js").Parte} Parte */
/**
 * Por que uma etapa não tem espera. `primeira` é a única em que não falta nada.
 *
 * @typedef {"primeira" | "sem-horario" | "horario-ilegivel" | "anterior-sem-horario"
 *   | "relogio"} SemEspera
 */
/**
 * Um `Received`.
 *
 * @typedef {object} Etapa
 * @property {string | null} de - O nome com que quem entregou se apresentou.
 * @property {string | null} ip - O endereço de quem entregou.
 * @property {string | null} por - Quem recebeu e escreveu o campo.
 * @property {number | null} instante - Em milissegundos desde 1970, UTC, ou ``null`` sem horário.
 * @property {number | null} espera - Milissegundos desde a etapa anterior, ou ``null``.
 * @property {SemEspera | null} semEspera - Por que não há espera, ou ``null`` se há.
 * @property {boolean} desdeORegistro - Se vai do servidor que registrou o resultado em diante.
 */
/**
 * O que um campo diz, antes de ser comparado com os outros.
 *
 * @typedef {object} Lida
 * @property {string | null} de
 * @property {string | null} ip
 * @property {string | null} por
 * @property {number | null} instante
 * @property {boolean} horarioIlegivel - Há algo no lugar do horário, mas não se lê.
 * @property {boolean} incompleta - Há aspas ou comentário sem fim: o que vem depois não foi lido.
 */

// ---------------------------------------------------------------------------
// CÓDIGOS E TABELAS
// ---------------------------------------------------------------------------

/** @type {readonly SemEspera[]} */
export const SEM_ESPERA = [
  "primeira",
  "sem-horario",
  "horario-ilegivel",
  "anterior-sem-horario",
  "relogio",
];

// A norma só prevê os nomes em inglês.
const MESES = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

// Os fusos com nome da sintaxe antiga (RFC 5322, seção 4.3), em horas. `UTC` não está na norma, mas
// só tem um significado. As letras militares ficam de fora, menos o `Z`: a própria norma avisa que
// elas já foram usadas com o sinal trocado.
/** @type {ReadonlyMap<string, number>} */
const FUSOS = new Map([
  ["ut", 0],
  ["utc", 0],
  ["gmt", 0],
  ["z", 0],
  ["edt", -4],
  ["est", -5],
  ["cdt", -5],
  ["cst", -6],
  ["mdt", -6],
  ["mst", -7],
  ["pdt", -7],
  ["pst", -8],
]);

// RFC 5322, seções 3.3 e 4.3: `Sat, 12 Dec 2026 12:16:49 +0000`. O dia da semana e os segundos são
// opcionais. A fração de segundo não está na norma, mas há servidor que a escreve.
const PADRAO_HORARIO =
  /^(?:[a-z]+\s*,\s*)?(\d{1,2})\s+([a-z]{3})\s+(\d{2,4})\s+(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2})(?:\.\d+)?)?\s+([+-]\d{4}|[a-z]+)$/i;

// Um pedaço de comentário: o que está entre colchetes, ou uma palavra.
const PADRAO_PEDACO = /\[([^\][]*)\]|[^\s()[\],]+/g;

// Há servidor que escreve no comentário o nome com que o outro se apresentou: `(HELO nome)` ou
// `(helo=nome)`.
const PADRAO_HELO = /^(?:helo|ehlo)(?:=(.*))?$/i;

// ---------------------------------------------------------------------------
// ENDEREÇO IP
// ---------------------------------------------------------------------------

/**
 * @param {string} texto - Um pedaço do campo.
 * @returns {boolean} Se é um IPv4.
 */
const ehIpv4 = (texto) =>
  /^\d{1,3}(?:\.\d{1,3}){3}$/.test(texto) &&
  texto.split(".").every((numero) => Number(numero) <= 255);

/**
 * @param {string} texto - Um pedaço do campo.
 * @returns {boolean} Se é um IPv6. Conta os grupos, para um horário (`12:16:49`) não passar por um.
 */
const ehIpv6 = (texto) => {
  // O final pode ser um IPv4 (`::ffff:192.0.2.1`), que ocupa o lugar de dois grupos.
  const corte = texto.lastIndexOf(":") + 1;
  const inteiro = ehIpv4(texto.slice(corte)) ? `${texto.slice(0, corte)}0:0` : texto;
  const metades = inteiro.split("::");
  const grupos = metades.flatMap((metade) => (metade === "" ? [] : metade.split(":")));
  const quantidadeServe =
    metades.length === 1 ? grupos.length === 8 : metades.length === 2 && grupos.length < 8;
  return quantidadeServe && grupos.every((grupo) => /^[\da-f]{1,4}$/i.test(grupo));
};

/**
 * @param {string} texto - Um pedaço do campo, ex.: ``"[IPv6:2001:db8::1]"`` ou ``"192.0.2.1:25"``.
 * @returns {string | null} O endereço, sem os colchetes, o prefixo e a porta, ou ``null``.
 */
const lerIp = (texto) => {
  const limpo = texto.replace(/^\[|\]$/g, "").replace(/^ipv6:/i, "");
  const semPorta = limpo.replace(/^([\d.]+):\d+$/, "$1");
  return ehIpv4(semPorta) ? semPorta : ehIpv6(limpo) ? limpo : null;
};

// ---------------------------------------------------------------------------
// HORÁRIO
// ---------------------------------------------------------------------------

/**
 * @param {string} ano - Dois a quatro algarismos.
 * @returns {number} O ano inteiro. Com menos de quatro, vale a conta da norma (seção 4.3).
 */
const completarAno = (ano) => {
  const numero = Number(ano);
  if (ano.length === 4) {
    return numero;
  }
  return ano.length === 2 && numero < 50 ? 2000 + numero : 1900 + numero;
};

/**
 * @param {string} fuso - Ex.: ``"-0300"`` ou ``"GMT"``.
 * @returns {number | null} A diferença para o UTC, em minutos, ou ``null`` se não se sabe qual é.
 */
const lerFuso = (fuso) => {
  if (!/^[+-]/.test(fuso)) {
    const horas = FUSOS.get(fuso.toLowerCase());
    return horas === undefined ? null : horas * 60;
  }
  const minutos = Number(fuso.slice(3));
  const total = Number(fuso.slice(1, 3)) * 60 + minutos;
  return minutos > 59 ? null : fuso.startsWith("-") ? -total : total;
};

/**
 * @param {string} texto - O horário, sem comentários.
 * @returns {number | null} O instante em UTC, ou ``null`` se não se lê, se a data não existe no
 *   calendário ou se o fuso é desconhecido: adivinhar qualquer um deles inventaria uma espera.
 */
const lerHorario = (texto) => {
  const lido = PADRAO_HORARIO.exec(texto);
  if (lido === null) {
    return null;
  }
  const [, diaLido = "", mesLido = "", anoLido = "", hora = "", minuto = ""] = lido;
  const [segundo = "0", fusoLido = ""] = lido.slice(6);
  const dia = Number(diaLido);
  const mes = MESES.indexOf(mesLido.toLowerCase());
  const ano = completarAno(anoLido);
  const fuso = lerFuso(fusoLido);
  if (
    fuso === null ||
    mes === -1 ||
    // O `Date.UTC` lê os anos de 0 a 99 como 1900 a 1999.
    ano < 1900 ||
    // Ele também aceita 31 de fevereiro, e devolve 3 de março.
    new Date(Date.UTC(ano, mes, dia)).getUTCDate() !== dia ||
    Number(hora) > 23 ||
    Number(minuto) > 59 ||
    // 60 é o segundo a mais que alguns anos têm.
    Number(segundo) > 60
  ) {
    return null;
  }
  return Date.UTC(ano, mes, dia, Number(hora), Number(minuto) - fuso, Number(segundo));
};

/**
 * @param {Parte[]} partes - As partes de um valor que formam um horário.
 * @returns {string} O texto dele, sem os comentários.
 */
const montarHorario = (partes) =>
  partes
    .filter(({ tipo }) => tipo !== "comentario" && tipo !== "separador")
    .map(({ texto, colada }) => (colada ? texto : ` ${texto}`))
    .join("")
    .trim();

/**
 * Lê o campo `Date`, com as mesmas regras do horário de uma etapa.
 *
 * @param {string} valor - O valor do campo, ex.: ``"Sat, 12 Dec 2026 09:14:03 -0300"``.
 * @returns {number | null} O instante em UTC, ou ``null`` se não se lê.
 */
export const lerData = (valor) => lerHorario(montarHorario(separar(valor, "")));

// ---------------------------------------------------------------------------
// UM CAMPO
// ---------------------------------------------------------------------------

/**
 * @param {Parte | undefined} parte - Uma parte do valor.
 * @param {string} palavra - Em minúsculas.
 * @returns {boolean} Se a parte é essa palavra, fora de aspas e de comentário.
 */
const ehPalavra = (parte, palavra) =>
  parte?.tipo === "palavra" && parte.texto.toLowerCase() === palavra;

/**
 * Lê os comentários entre o `from` e o `by`: é neles que o servidor anota o que viu da conexão.
 *
 * O IP entre colchetes vale antes do solto. O nome reverso, que quem envia controla, aparece solto
 * e pode ser escrito como um endereço.
 *
 * @param {Parte[]} partes - As partes entre o `from` e o `by`.
 * @returns {{ helo: string | null, ip: string | null }} O nome com que o outro se apresentou, se o
 *   comentário o traz, e o endereço dele.
 */
const lerComentarios = (partes) => {
  /** @type {string | null} */
  let helo = null;
  /** @type {string | null} */
  let entreColchetes = null;
  /** @type {string | null} */
  let solto = null;
  for (const { tipo, texto } of partes) {
    if (tipo !== "comentario") {
      continue;
    }
    // O que vem depois de `HELO` é o nome, mesmo com cara de endereço: foi o outro que o escreveu.
    let seguinteEHelo = false;
    for (const [pedaco, dentro] of texto.matchAll(PADRAO_PEDACO)) {
      const marca = PADRAO_HELO.exec(pedaco);
      if (seguinteEHelo) {
        helo ??= pedaco;
        seguinteEHelo = false;
      } else if (marca !== null) {
        helo ??= marca[1] || null;
        seguinteEHelo = !marca[1];
      } else if (dentro !== undefined) {
        entreColchetes ??= lerIp(dentro);
      } else {
        solto ??= lerIp(pedaco);
      }
    }
  }
  return { helo, ip: entreColchetes ?? solto };
};

/**
 * @param {string | null} texto - O que está no lugar de um nome.
 * @returns {texto is string} Se é mesmo um nome. `unknown` é o que o servidor escreve sem ter um.
 */
const ehNome = (texto) =>
  texto !== null && texto.toLowerCase() !== "unknown" && lerIp(texto) === null;

/**
 * Lê o valor de um `Received`.
 *
 * @param {string} valor - O valor do campo, já desdobrado.
 * @returns {Lida} O que ele diz. Nunca lança.
 */
const lerReceived = (valor) => {
  const partes = separar(valor, ";");
  const incompleta = partes.at(-1)?.aberta ?? false;

  // 1. O horário vem depois do último `;` que tem algo adiante.
  const ultimoTexto = partes.findLastIndex(({ tipo }) => tipo === "palavra" || tipo === "aspas");
  const corte = partes.findLastIndex(
    ({ tipo }, indice) => tipo === "separador" && indice < ultimoTexto,
  );
  const horario = corte === -1 ? "" : montarHorario(partes.slice(corte + 1));
  const instante = lerHorario(horario);

  // 2. Quem entregou. A palavra depois do `from` é sempre o nome, mesmo que seja `by`: ela vem de
  //    quem se conectou, e não pode tomar o lugar de quem recebeu.
  const antes = corte === -1 ? partes : partes.slice(0, corte);
  const inicio = antes.findIndex(({ tipo }) => tipo !== "comentario");
  const temFrom = ehPalavra(antes[inicio], "from");
  const posicaoDoBy = antes.findIndex(
    (parte, indice) => indice >= inicio + (temFrom ? 2 : 0) && ehPalavra(parte, "by"),
  );
  const origem = temFrom
    ? antes.slice(inicio + 1, posicaoDoBy === -1 ? undefined : posicaoDoBy)
    : [];
  const apresentado = origem[0]?.tipo === "palavra" ? origem[0].texto : null;
  const { helo, ip } = lerComentarios(origem);

  // 3. Quem recebeu.
  const destino = posicaoDoBy === -1 ? undefined : antes[posicaoDoBy + 1];
  const por = destino?.tipo === "palavra" ? destino.texto : null;

  return {
    de: [apresentado, helo].find(ehNome) ?? null,
    ip: ip ?? (apresentado === null ? null : lerIp(apresentado)),
    por: por === null ? null : (lerIp(por) ?? por),
    instante,
    horarioIlegivel: instante === null && (horario !== "" || incompleta),
    incompleta,
  };
};

// ---------------------------------------------------------------------------
// O CAMINHO
// ---------------------------------------------------------------------------

/**
 * @param {string} nome - Um nome de servidor.
 * @returns {string} O nome para comparar: em minúsculas e sem o ponto do fim.
 */
const normalizarNome = (nome) => nome.toLowerCase().replace(/\.$/, "");

/**
 * Acha a etapa do servidor que registrou o resultado (ADR-7): de cima para baixo, a primeira cujo
 * `by` é o nome dele ou um subdomínio. De baixo para cima, um `Received` falso com o nome do
 * provedor pintaria como registradas as etapas falsas acima dele.
 *
 * @param {Lida[]} lidas - Os campos, de cima para baixo.
 * @param {string | null} servidor - Quem escreveu o primeiro `Authentication-Results`.
 * @returns {number} O índice dela, ou -1 se nenhuma serve.
 */
const acharRegistro = (lidas, servidor) => {
  const nome = normalizarNome(servidor ?? "");
  if (nome === "") {
    return -1;
  }
  for (const [indice, { por, incompleta }] of lidas.entries()) {
    const deQuem = normalizarNome(por ?? "");
    if (deQuem === nome || deQuem.endsWith(`.${nome}`)) {
      return indice;
    }
    // Um parêntese sem fim escondeu quem recebeu. Pode ser a etapa procurada, e seguir adiante
    // deixaria uma falsa, mais abaixo, tomar o lugar dela.
    if (por === null && incompleta) {
      return -1;
    }
  }
  return -1;
};

/**
 * Lê o caminho da mensagem.
 *
 * O horário de uma etapa é comparado com o último conhecido antes dela: se vier antes dele, um dos
 * relógios está errado, e não há espera para mostrar nem para somar.
 *
 * @param {string[]} valores - O valor de cada `Received`, de cima para baixo.
 * @param {string | null} servidor - Quem escreveu o primeiro `Authentication-Results`, se ele se
 *   identificou.
 * @returns {Etapa[]} As etapas, do primeiro servidor ao último.
 */
export const lerCaminho = (valores, servidor) => {
  const lidas = valores.map(lerReceived);
  const registro = acharRegistro(lidas, servidor);
  /** @type {number | null} */
  let ultimoConhecido = null;
  /** @type {number | null} */
  let anterior = null;

  return lidas
    .map((lida, indice) => ({ ...lida, desdeORegistro: indice <= registro }))
    .reverse()
    .map(({ de, ip, por, instante, horarioIlegivel, desdeORegistro }, indice) => {
      /** @type {SemEspera | null} */
      let semEspera = null;
      if (indice === 0) {
        semEspera = "primeira";
      } else if (instante === null) {
        semEspera = horarioIlegivel ? "horario-ilegivel" : "sem-horario";
      } else if (ultimoConhecido !== null && instante < ultimoConhecido) {
        semEspera = "relogio";
      } else if (anterior === null) {
        semEspera = "anterior-sem-horario";
      }
      const espera =
        semEspera === null && instante !== null && anterior !== null ? instante - anterior : null;
      anterior = instante;
      ultimoConhecido = instante ?? ultimoConhecido;
      return { de, ip, por, instante, espera, semEspera, desdeORegistro };
    });
};

/**
 * Soma as esperas conhecidas.
 *
 * @param {Etapa[]} etapas - O que `lerCaminho` devolveu.
 * @returns {{ soma: number | null, deFora: number }} A soma em milissegundos, ou ``null`` se
 *   nenhuma é conhecida, e quantas ficaram de fora. A primeira etapa não conta: nada vem antes dela.
 */
export const somarEsperas = (etapas) => {
  const conhecidas = etapas.flatMap(({ espera }) => (espera === null ? [] : [espera]));
  return {
    soma: conhecidas.length === 0 ? null : conhecidas.reduce((total, uma) => total + uma, 0),
    deFora: Math.max(etapas.length - 1, 0) - conhecidas.length,
  };
};
