/**
 * @file Campos do cabeçalho: o texto colado vira uma lista de campos (RF-04 da spec 009).
 *
 * Segue a RFC 5322: um campo é `Nome: valor`, e a linha que começa por espaço continua a de cima
 * (a dobra, seção 2.2.3). O texto vem de quem o visitante não conhece, então nada aqui confia
 * nele: o que não é campo nem continuação é ignorado e contado, e a leitura nunca lança.
 *
 * Traz também `separar`, que parte o valor de um campo em palavras, trechos entre aspas,
 * comentários e separadores. Os leitores de cada campo partem dela, para as regras de aspas e de
 * comentário ficarem num lugar só.
 *
 * É puro: sem DOM, sem rede. O texto é percorrido uma vez, e a profundidade dos comentários é
 * contada, sem recursão, para um texto montado de propósito não travar a página (ADR-6).
 */

// @ts-check

/**
 * Um campo: o nome em minúsculas e o valor já desdobrado.
 *
 * @typedef {{ nome: string, valor: string }} Campo
 */
/** @typedef {{ campos: Campo[], linhasIgnoradas: number, corpoIgnorado: boolean }} Leitura */
/**
 * Um pedaço do valor de um campo.
 *
 * @typedef {object} Parte
 * @property {"palavra" | "aspas" | "comentario" | "separador"} tipo
 * @property {string} texto - O conteúdo, sem as aspas e sem os parênteses de fora.
 * @property {boolean} colada - Se vem logo depois da parte anterior, sem espaço nem comentário.
 * @property {boolean} [aberta] - Nas aspas e no comentário: se não fecham, e foram até o fim.
 */

// ---------------------------------------------------------------------------
// GRAMÁTICA
// ---------------------------------------------------------------------------

// `\r` sozinho também quebra linha: aparece em texto que passou por mais de um sistema.
const FIM_DE_LINHA = /\r\n|\r|\n/;

// RFC 5322, seção 3.6.8: o nome de um campo é ASCII visível, sem espaço e sem dois pontos. É o que
// separa `Received: ...` de uma frase com dois pontos no meio.
const PADRAO_NOME = /^[!-9;-~]+$/;

// A tela "Mostrar original" do Gmail traz um resumo acima do cabeçalho, com estes três rótulos em
// qualquer idioma. Nenhum é nome de campo. Os outros confundem: "From:", no resumo em inglês, é.
const ROTULOS_DO_RESUMO = new Set(["spf", "dkim", "dmarc"]);

// O que o servidor que recebe a mensagem escreve no topo dela.
const CAMPOS_DO_SERVIDOR = new Set(["received", "authentication-results"]);

// Marca de ordem de bytes, que alguns editores põem no começo do arquivo.
const MARCA_DE_ORDEM = "\u{feff}";

/**
 * @param {string} caractere - Um caractere.
 * @returns {boolean} Se é espaço. Inclui o espaço que não quebra, comum em texto copiado da tela.
 */
const ehEspaco = (caractere) => caractere.trim() === "";

/**
 * @param {string} linha - Uma linha não vazia.
 * @returns {boolean} Se ela continua a de cima. Aqui só valem os dois espaços da norma: com outro,
 *   uma linha que o servidor não leu como dobra entraria no registro que ele escreveu.
 */
const ehDobra = (linha) => linha.startsWith(" ") || linha.startsWith("\t");

// ---------------------------------------------------------------------------
// CAMPOS
// ---------------------------------------------------------------------------

/**
 * @param {string} linha - Uma linha que não começa por espaço.
 * @returns {{ nome: string, partes: string[] } | null} O campo que ela abre, ou ``null``.
 */
const abrirCampo = (linha) => {
  const posicao = linha.indexOf(":");
  // A sintaxe antiga (seção 4.5) aceita espaço antes dos dois pontos.
  const nome = linha.slice(0, Math.max(posicao, 0)).trimEnd();
  return PADRAO_NOME.test(nome)
    ? { nome: nome.toLowerCase(), partes: [linha.slice(posicao + 1)] }
    : null;
};

/**
 * Acha onde começa o cabeçalho quando o texto traz antes o resumo do Gmail.
 *
 * Só conta o rótulo acima do primeiro campo do servidor e antes da primeira linha vazia. Num
 * cabeçalho completo o servidor escreve no topo, então quem enviou a mensagem não faz a leitura
 * pular nada; e num cabeçalho colado em parte, um resumo falso no corpo também não vale. Sem campo
 * do servidor não há o que procurar adiante, e o texto é lido do começo.
 *
 * @param {string[]} linhas - As linhas do texto.
 * @returns {number} A linha depois do último rótulo do resumo, ou 0 se não há resumo.
 */
const pularResumo = (linhas) => {
  let comeco = 0;
  let abriu = false;
  let fechou = false;
  for (const [indice, linha] of linhas.entries()) {
    const nome = ehDobra(linha) ? undefined : abrirCampo(linha)?.nome;
    abriu ||= nome !== undefined;
    fechou ||= abriu && linha === "";
    if (nome !== undefined && CAMPOS_DO_SERVIDOR.has(nome)) {
      return comeco;
    }
    if (nome !== undefined && !fechou && ROTULOS_DO_RESUMO.has(nome)) {
      comeco = indice + 1;
    }
  }
  return 0;
};

/**
 * Lê os campos de um cabeçalho colado.
 *
 * O resumo que o Gmail mostra acima do cabeçalho é pulado, e as linhas dele contam como ignoradas.
 * Linhas vazias antes do primeiro campo são puladas; a primeira depois dele encerra o cabeçalho, e
 * o resto é o corpo. Linha só de espaços não é linha vazia (seção 4.2): não encerra nada.
 *
 * @param {string} texto - O texto colado.
 * @returns {Leitura} Os campos na ordem em que aparecem, quantas linhas ficaram de fora e se havia
 *   corpo.
 */
export const lerCampos = (texto) => {
  const semMarca = texto.startsWith(MARCA_DE_ORDEM) ? texto.slice(1) : texto;
  const linhas = semMarca.split(FIM_DE_LINHA);
  /** @type {Array<{ nome: string, partes: string[] }>} */
  const abertos = [];
  // O campo que as continuações completam. Depois de uma linha solta é `null`: a continuação dela
  // não pode ir parar no campo de cima.
  /** @type {{ nome: string, partes: string[] } | null} */
  let atual = null;
  const comeco = pularResumo(linhas);
  let linhasIgnoradas = linhas.slice(0, comeco).filter((linha) => linha.trim() !== "").length;
  let fim = linhas.length;

  for (const [indice, linha] of linhas.entries()) {
    if (indice < comeco) {
      continue;
    }
    if (linha === "") {
      if (abertos.length > 0) {
        fim = indice;
        break;
      }
    } else if (ehDobra(linha)) {
      if (atual !== null) {
        atual.partes.push(linha);
      } else if (linha.trim() !== "") {
        linhasIgnoradas += 1;
      }
    } else if (linha.trim() !== "") {
      atual = abrirCampo(linha);
      if (atual === null) {
        linhasIgnoradas += 1;
      } else {
        abertos.push(atual);
      }
    }
  }

  return {
    // A tabulação vira espaço: ela é só a margem da dobra, e na tela um caractere de controle
    // aparece como o marcador de texto suspeito.
    campos: abertos.map(({ nome, partes }) => ({
      nome,
      valor: partes.join("").replaceAll("\t", " ").trim(),
    })),
    linhasIgnoradas,
    corpoIgnorado: linhas.slice(fim).some((linha) => linha.trim() !== ""),
  };
};

// ---------------------------------------------------------------------------
// PARTES DE UM VALOR
// ---------------------------------------------------------------------------

/**
 * @param {string} valor - O valor de um campo.
 * @param {number} inicio - Onde está o parêntese que abre.
 * @returns {number} Onde está o que fecha, ou o fim do valor se nenhum fecha.
 */
const fimDoComentario = (valor, inicio) => {
  let profundidade = 0;
  for (let i = inicio; i < valor.length; i += 1) {
    const caractere = valor.charAt(i);
    if (caractere === "\\") {
      i += 1;
    } else if (caractere === "(") {
      profundidade += 1;
    } else if (caractere === ")") {
      profundidade -= 1;
      if (profundidade === 0) {
        return i;
      }
    }
  }
  return valor.length;
};

/**
 * @param {string} valor - O valor de um campo.
 * @param {number} inicio - Onde estão as aspas que abrem.
 * @returns {{ texto: string, fim: number }} O conteúdo, sem as barras de escape, e onde estão as
 *   aspas que fecham (ou o fim do valor).
 */
const lerAspas = (valor, inicio) => {
  let texto = "";
  let i = inicio + 1;
  while (i < valor.length && valor.charAt(i) !== '"') {
    if (valor.charAt(i) === "\\") {
      i += 1;
    }
    texto += valor.charAt(i);
    i += 1;
  }
  return { texto, fim: i };
};

/**
 * Parte o valor de um campo em palavras, trechos entre aspas, comentários e separadores.
 *
 * Aspas ou comentário que não fecham vão até o fim do valor. É o lado cauteloso: o que vem depois
 * some da leitura, em vez de um texto escrito por quem enviou virar um resultado.
 *
 * @param {string} valor - O valor, já desdobrado.
 * @param {string} separadores - Os caracteres que separam neste campo, ex.: ``";="``.
 * @returns {Parte[]} As partes, na ordem.
 */
export const separar = (valor, separadores) => {
  const fronteiras = `("${separadores}`;
  /** @type {Parte[]} */
  const partes = [];
  let colada = false;
  let i = 0;

  while (i < valor.length) {
    const caractere = valor.charAt(i);
    if (ehEspaco(caractere)) {
      colada = false;
      i += 1;
    } else if (caractere === "(") {
      const fim = fimDoComentario(valor, i);
      partes.push({
        tipo: "comentario",
        texto: valor.slice(i + 1, fim),
        colada,
        aberta: fim >= valor.length,
      });
      colada = false;
      i = fim + 1;
    } else if (caractere === '"') {
      const { texto, fim } = lerAspas(valor, i);
      partes.push({ tipo: "aspas", texto, colada, aberta: fim >= valor.length });
      colada = true;
      i = fim + 1;
    } else if (separadores.includes(caractere)) {
      partes.push({ tipo: "separador", texto: caractere, colada });
      colada = true;
      i += 1;
    } else {
      let fim = i + 1;
      while (
        fim < valor.length &&
        !ehEspaco(valor.charAt(fim)) &&
        !fronteiras.includes(valor.charAt(fim))
      ) {
        fim += 1;
      }
      partes.push({ tipo: "palavra", texto: valor.slice(i, fim), colada });
      colada = true;
      i = fim;
    }
  }
  return partes;
};
