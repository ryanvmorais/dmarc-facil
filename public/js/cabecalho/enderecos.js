/**
 * @file `From`, `Reply-To` e `Return-Path` → nome, endereço e a relação entre os domínios (RF-08 da
 * spec 009); e os textos codificados da RFC 2047, do nome e do assunto (RF-04).
 *
 * O valor é separado em nome e endereço **antes** de qualquer decodificação (ADR-11): um nome
 * codificado com `<endereço>` dentro continua sendo só um nome. Campo que dá margem a mais de uma
 * leitura sai como ilegível, porque programas de e-mail diferentes mostrariam endereços diferentes.
 *
 * A comparação é feita pelos nomes: saber se dois domínios são da mesma organização exigiria DNS, e
 * este módulo não afirma isso.
 *
 * É puro: sem DOM, sem rede e sem frase.
 */

// @ts-check

import { normalizarDominio } from "../dominio.js";
import { separar } from "./campos.js";

/** @typedef {import("./campos.js").Parte} Parte */
/** @typedef {"from" | "replyTo" | "returnPath"} CampoDeEndereco */
/** @typedef {"um" | "ausente" | "repetido" | "varios" | "vazio" | "ilegivel"} Situacao */
/** @typedef {"mesmo" | "subdominio" | "diferente"} Relacao */
/**
 * O que um campo de endereço diz.
 *
 * @typedef {object} Endereco
 * @property {Situacao} situacao - Só em `um` há o que comparar.
 * @property {number} vezes - Quantas vezes o campo aparece.
 * @property {string | null} nome - O nome de exibição, já decodificado. Só no `From`.
 * @property {string[]} enderecos - Como estão no texto. Vazio no campo repetido: cada programa de
 *   e-mail pode usar uma das ocorrências.
 * @property {string | null} dominio - O domínio para comparar: minúsculo e em ASCII, ou ``null`` se
 *   não é um nome de domínio.
 * @property {Relacao | null} relacao - Com o domínio do `From`, ou ``null`` se não se compara.
 */
/**
 * Um endereço da lista de um campo.
 *
 * @typedef {{ nome: string | null, endereco: string, dominio: string }} Lido
 */
/**
 * Trechos codificados vizinhos, do mesmo conjunto de caracteres.
 *
 * @typedef {{ conjunto: string, bytes: string[], inicio: number }} Grupo
 */

// ---------------------------------------------------------------------------
// CÓDIGOS E GRAMÁTICA
// ---------------------------------------------------------------------------

/** @type {readonly CampoDeEndereco[]} */
export const CAMPOS_DE_ENDERECO = ["from", "replyTo", "returnPath"];
/** @type {readonly Situacao[]} */
export const SITUACOES = ["um", "ausente", "repetido", "varios", "vazio", "ilegivel"];
/** @type {readonly Relacao[]} */
export const RELACOES = ["mesmo", "subdominio", "diferente"];

// Um trecho codificado: `=?conjunto?Q?texto?=` ou com `B`. A norma proíbe espaço no texto, mas há
// programa que o escreve.
const PADRAO_CODIFICADO = /=\?([^?\s]+)\?([bq])\?([^?]*)\?=/gi;

// RFC 5322, seção 3.4.1: o que cabe, fora de aspas, antes e depois do `@`. O domínio pode também
// ser um IP entre colchetes.
const PADRAO_LOCAL = /^[^\s()<>[\]:;@\\,"]+$/;
const PADRAO_DOMINIO = /^(?:\[[^\s[\]]+\]|[^\s()<>[\]:;@\\,"]+)$/;

// O que se aceita comparar. O `normalizarDominio` foi feito para o que se digita: corta em `/`,
// desfaz `%61` e descarta caractere invisível. Aqui isso faria de um domínio estranho o "mesmo
// domínio" do remetente.
const PADRAO_COMPARAVEL = /^[\p{L}\p{M}\p{N}.-]+$/u;

// ---------------------------------------------------------------------------
// TEXTO CODIFICADO
// ---------------------------------------------------------------------------

/**
 * @param {string} tipo - ``"B"`` (base64) ou ``"Q"``, em qualquer caixa.
 * @param {string} texto - O que está entre o tipo e o `?=`.
 * @returns {string | null} Os bytes, um por caractere, ou ``null`` se o texto está malformado.
 */
const lerBytes = (tipo, texto) => {
  if (tipo.toLowerCase() === "b") {
    try {
      return atob(texto);
    } catch {
      return null;
    }
  }
  // No `Q`, só ASCII visível, e todo `=` abre dois algarismos hexadecimais.
  return /[^ -~]|=(?![\da-f]{2})/i.test(texto)
    ? null
    : texto
        .replaceAll("_", " ")
        .replace(/=(..)/g, (_, hexa) => String.fromCharCode(Number.parseInt(hexa, 16)));
};

/**
 * @param {Grupo} grupo - Os trechos.
 * @returns {string | null} O texto, ou ``null`` se o navegador não conhece o conjunto ou se os
 *   bytes não são dele.
 */
const decodificarGrupo = ({ conjunto, bytes }) => {
  try {
    return new TextDecoder(conjunto, { fatal: true }).decode(
      Uint8Array.from(bytes.join(""), (byte) => byte.charCodeAt(0)),
    );
  } catch {
    return null;
  }
};

/**
 * Decodifica os trechos da RFC 2047 de um nome ou de um assunto.
 *
 * Trechos vizinhos do mesmo conjunto são decodificados juntos, porque há programa que parte um
 * caractere entre dois deles. O espaço entre dois trechos faz parte da codificação e some.
 *
 * @param {string} texto - O texto, ex.: ``"=?UTF-8?Q?Ol=C3=A1?="``.
 * @returns {string} O texto decodificado. O que não se decodifica fica como está escrito.
 */
export const decodificar = (texto) => {
  /** @type {string[]} */
  const saida = [];
  /** @type {Grupo | null} */
  let grupo = null;
  // Onde termina o último trecho que se leu.
  let fim = 0;
  const mostrar = (/** @type {Grupo} */ lido) =>
    decodificarGrupo(lido) ?? texto.slice(lido.inicio, fim);

  for (const achado of texto.matchAll(PADRAO_CODIFICADO)) {
    const [inteiro, rotulo = "", tipo = "", conteudo = ""] = achado;
    const bytes = lerBytes(tipo, conteudo);
    // O trecho malformado é texto comum: fica entre o anterior e o próximo.
    if (bytes === null) {
      continue;
    }
    // A RFC 2231 permite o idioma depois do conjunto: `utf-8*pt`.
    const conjunto = (rotulo.split("*", 1)[0] ?? "").toLowerCase();
    const entre = texto.slice(fim, achado.index);
    const vizinho = grupo !== null && entre.trim() === "";
    if (grupo !== null && vizinho && grupo.conjunto === conjunto) {
      grupo.bytes.push(bytes);
    } else {
      if (grupo !== null) {
        saida.push(mostrar(grupo));
      }
      if (!vizinho) {
        saida.push(entre);
      }
      grupo = { conjunto, bytes: [bytes], inicio: achado.index };
    }
    fim = achado.index + inteiro.length;
  }
  if (grupo !== null) {
    saida.push(mostrar(grupo));
  }
  saida.push(texto.slice(fim));
  return saida.join("");
};

// ---------------------------------------------------------------------------
// UM CAMPO
// ---------------------------------------------------------------------------

/**
 * @param {Parte[]} partes - Partes do valor.
 * @returns {Parte[]} As que não são comentário.
 */
const semComentarios = (partes) => partes.filter(({ tipo }) => tipo !== "comentario");

/**
 * @param {Parte[]} partes - O que está entre `<` e `>`, ou solto.
 * @returns {{ endereco: string, dominio: string } | null} O endereço, ou ``null`` se não é um.
 */
const lerEndereco = (partes) => {
  const [primeira, segunda, ...resto] = semComentarios(partes);
  if (primeira === undefined || resto.length > 0) {
    return null;
  }
  // 1. `"nome com espaço"@example.com`: as aspas continuam à vista, porque dentro delas cabe
  //    qualquer coisa, até outro `@`.
  if (primeira.tipo === "aspas") {
    const final = segunda?.tipo === "palavra" && segunda.colada ? segunda.texto : "";
    const dominio = final.slice(1);
    return final.startsWith("@") && PADRAO_DOMINIO.test(dominio)
      ? { endereco: `"${primeira.texto.replace(/["\\]/g, "\\$&")}"@${dominio}`, dominio }
      : null;
  }
  // 2. `nome@example.com`.
  const { texto } = primeira;
  const arroba = texto.lastIndexOf("@");
  const dominio = texto.slice(arroba + 1);
  return segunda === undefined &&
    PADRAO_LOCAL.test(texto.slice(0, Math.max(arroba, 0))) &&
    PADRAO_DOMINIO.test(dominio)
    ? { endereco: texto, dominio }
    : null;
};

/**
 * @param {Parte[]} partes - O que vem antes do `<`.
 * @returns {string | null} O nome de exibição decodificado, ou ``null`` se não há um.
 */
const montarNome = (partes) => {
  const escrito = partes
    .map(({ tipo, texto, colada }) => {
      const pedaco = tipo === "comentario" ? `(${texto})` : texto;
      return colada ? pedaco : ` ${pedaco}`;
    })
    .join("");
  return decodificar(escrito).trim() || null;
};

/**
 * Lê a lista de endereços de um campo.
 *
 * Nome com vírgula pede aspas, mas há quem não as ponha (`Silva, Ana <ana@example.com>`): o trecho
 * sem endereço antes da vírgula entra no nome do endereço seguinte.
 *
 * @param {string} valor - O valor do campo, já desdobrado.
 * @returns {Lido[] | null} Os endereços, ou ``null`` se alguma parte não se lê como um. Vazia se o
 *   campo não tem nada escrito.
 */
const lerLista = (valor) => {
  const partes = separar(valor, "<>,;");
  // Aspas ou comentário sem fim: pode haver outro endereço no que não foi lido.
  if (partes.at(-1)?.aberta) {
    return null;
  }
  /** @type {Lido[]} */
  const lidos = [];
  // O que já passou por uma vírgula sem ter endereço, e o trecho desde a última.
  /** @type {Parte[]} */
  let pendentes = [];
  /** @type {Parte[]} */
  let trecho = [];
  // O que está entre `<` e `>`, se um deles está aberto.
  /** @type {Parte[] | null} */
  let dentro = null;

  /** @returns {boolean} Se o trecho era um endereço solto, sem `<` e `>`, e foi guardado. */
  const guardarSolto = () => {
    const lido = pendentes.length === 0 ? lerEndereco(trecho) : null;
    if (lido === null) {
      return false;
    }
    // Na forma antiga, o nome vem num comentário: `ana@example.com (Ana)`.
    const comentario = trecho.find(({ tipo }) => tipo === "comentario")?.texto ?? "";
    lidos.push({ ...lido, nome: decodificar(comentario).trim() || null });
    trecho = [];
    return true;
  };

  for (const parte of partes) {
    const sinal = parte.tipo === "separador" ? parte.texto : "";
    if (dentro !== null && sinal !== ">") {
      dentro.push(parte);
    } else if (dentro !== null) {
      const lido = lerEndereco(dentro);
      if (lido === null) {
        return null;
      }
      lidos.push({ ...lido, nome: montarNome([...pendentes, ...trecho]) });
      pendentes = [];
      trecho = [];
      dentro = null;
    } else if (sinal === "<") {
      dentro = [];
    } else if (sinal === ">") {
      return null;
    } else if (sinal === "") {
      trecho.push(parte);
    } else if (semComentarios(trecho).length > 0 && !guardarSolto()) {
      // Um endereço com palavras soltas em volta não é um nome: há mais de um jeito de o ler.
      if (trecho.some(({ tipo, texto }) => tipo === "palavra" && texto.includes("@"))) {
        return null;
      }
      for (const pedaco of [...trecho, parte]) {
        pendentes.push(pedaco);
      }
      trecho = [];
    }
  }

  const sobrou = pendentes.length > 0 || semComentarios(trecho).length > 0;
  return dentro !== null || (sobrou && !guardarSolto()) ? null : lidos;
};

/**
 * @param {string} dominio - O que vem depois do `@`.
 * @returns {string | null} O domínio em minúsculas e em ASCII, ou ``null`` se não é um nome.
 */
const normalizar = (dominio) => {
  const lido = PADRAO_COMPARAVEL.test(dominio) ? normalizarDominio(dominio) : null;
  return lido?.ok ? lido.dominio : null;
};

/**
 * @param {CampoDeEndereco} campo - Qual dos três.
 * @param {string[]} valores - O valor de cada ocorrência dele.
 * @returns {Endereco} O que o campo diz, ainda sem a relação.
 */
const lerCampo = (campo, valores) => {
  const [valor] = valores;
  /** @type {Endereco} */
  const base = {
    situacao: "ilegivel",
    vezes: valores.length,
    nome: null,
    enderecos: [],
    dominio: null,
    relacao: null,
  };
  if (valor === undefined) {
    return { ...base, situacao: "ausente" };
  }
  if (valores.length > 1) {
    return { ...base, situacao: "repetido" };
  }
  // Só o `Return-Path` pode ser vazio (RFC 5321, seção 4.5.5): é como se marca um aviso automático.
  if (campo === "returnPath" && /^<\s*>$/.test(valor)) {
    return { ...base, situacao: "vazio" };
  }
  const lidos = lerLista(valor);
  const primeiro = lidos?.[0];
  if (lidos === null || primeiro === undefined) {
    return base;
  }
  return lidos.length > 1
    ? { ...base, situacao: "varios", enderecos: lidos.map(({ endereco }) => endereco) }
    : {
        ...base,
        situacao: "um",
        nome: campo === "from" ? primeiro.nome : null,
        enderecos: [primeiro.endereco],
        dominio: normalizar(primeiro.dominio),
      };
};

// ---------------------------------------------------------------------------
// OS TRÊS CAMPOS
// ---------------------------------------------------------------------------

/**
 * @param {string | null} dominio - Um domínio normalizado.
 * @param {string | null} doRemetente - O do `From`.
 * @returns {Relacao | null} A relação entre os dois, ou ``null`` se falta um deles. Subdomínio vale
 *   nos dois sentidos, e o ponto na comparação impede `notexample.com` de passar por `example.com`.
 */
const comparar = (dominio, doRemetente) => {
  if (dominio === null || doRemetente === null) {
    return null;
  }
  if (dominio === doRemetente) {
    return "mesmo";
  }
  return dominio.endsWith(`.${doRemetente}`) || doRemetente.endsWith(`.${dominio}`)
    ? "subdominio"
    : "diferente";
};

/**
 * Lê os endereços do remetente e compara os domínios com o do `From`.
 *
 * @param {Record<CampoDeEndereco, string[]>} valores - O valor de cada ocorrência de cada campo.
 * @returns {Record<CampoDeEndereco, Endereco>} O que cada campo diz. Nunca lança.
 */
export const lerEnderecos = (valores) => {
  const from = lerCampo("from", valores.from);
  const replyTo = lerCampo("replyTo", valores.replyTo);
  const returnPath = lerCampo("returnPath", valores.returnPath);
  return {
    from,
    replyTo: { ...replyTo, relacao: comparar(replyTo.dominio, from.dominio) },
    returnPath: { ...returnPath, relacao: comparar(returnPath.dominio, from.dominio) },
  };
};
