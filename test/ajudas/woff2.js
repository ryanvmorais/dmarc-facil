/**
 * @file Lê de um arquivo `woff2` os caracteres que a fonte tem, sem biblioteca.
 *
 * O `woff2` é um diretório de tabelas seguido de todas elas num só fluxo Brotli, que o Node já
 * descomprime. Só a tabela `cmap` (caractere → glifo) interessa, e só o formato 4, o das fontes
 * reduzidas pelo `pyftsubset`; um arquivo em outro formato falha com mensagem, em vez de devolver
 * uma fonte vazia.
 */

// @ts-check

import { brotliDecompressSync } from "node:zlib";

// Bytes do cabeçalho `woff2`, antes do diretório de tabelas.
const CABECALHO = 48;
// Posição de cada tabela na lista fixa do formato (seção 4.1 da especificação); 63 = nome escrito.
const CMAP = 0;
const GLYF = 10;
const LOCA = 11;
const NOME_ESCRITO = 63;

/**
 * Lê um inteiro `UIntBase128`: sete bits por byte, o bit alto diz se continua.
 *
 * @param {Buffer} bytes - O arquivo.
 * @param {number} inicio - Onde o número começa.
 * @returns {{ valor: number, fim: number }} O número e a posição logo depois dele.
 */
const lerBase128 = (bytes, inicio) => {
  let valor = 0;
  let fim = inicio;
  let byte = 0x80;
  while (byte & 0x80) {
    byte = bytes.readUInt8(fim);
    valor = valor * 128 + (byte & 0x7f);
    fim += 1;
  }
  return { valor, fim };
};

/**
 * @param {Buffer} bytes - O arquivo `woff2`.
 * @returns {Buffer} A tabela `cmap`, descomprimida.
 * @throws {Error} Se o arquivo não é `woff2` ou não tem `cmap`.
 */
const tabelaCmap = (bytes) => {
  if (bytes.toString("latin1", 0, 4) !== "wOF2") {
    throw new Error("não é um arquivo woff2");
  }
  const quantas = bytes.readUInt16BE(12);
  const comprimido = bytes.readUInt32BE(20);
  let posicao = CABECALHO;
  let deslocamento = 0;
  /** @type {{ inicio: number, tamanho: number } | undefined} */
  let cmap;
  for (let i = 0; i < quantas; i += 1) {
    const marca = bytes.readUInt8(posicao);
    const tabela = marca & 0x3f;
    const versao = marca >> 6;
    posicao += tabela === NOME_ESCRITO ? 5 : 1;
    const original = lerBase128(bytes, posicao);
    posicao = original.fim;
    let tamanho = original.valor;
    // `glyf` e `loca` vêm transformadas na versão 0; as outras, só fora dela.
    const transformada = tabela === GLYF || tabela === LOCA ? versao !== 3 : versao !== 0;
    if (transformada) {
      const novo = lerBase128(bytes, posicao);
      posicao = novo.fim;
      tamanho = novo.valor;
    }
    if (tabela === CMAP) {
      cmap = { inicio: deslocamento, tamanho };
    }
    deslocamento += tamanho;
  }
  if (cmap === undefined) {
    throw new Error("a fonte não tem a tabela cmap");
  }
  const tabelas = brotliDecompressSync(bytes.subarray(posicao, posicao + comprimido));
  return tabelas.subarray(cmap.inicio, cmap.inicio + cmap.tamanho);
};

/**
 * Os caracteres que a fonte desenha.
 *
 * @param {Buffer} bytes - O arquivo `woff2`.
 * @returns {Set<number>} Os pontos de código com glifo próprio.
 * @throws {Error} Se o arquivo não é `woff2` ou não tem um `cmap` de formato 4.
 */
export const caracteresDa = (bytes) => {
  const cmap = tabelaCmap(bytes);
  const inicios = Array.from({ length: cmap.readUInt16BE(2) }, (_, i) =>
    cmap.readUInt32BE(4 + i * 8 + 4),
  );
  const inicio = inicios.find((posicao) => cmap.readUInt16BE(posicao) === 4);
  if (inicio === undefined) {
    throw new Error("a fonte não tem um cmap de formato 4");
  }
  // Quatro listas paralelas, uma posição por faixa: fim, início, diferença e endereço dos glifos.
  const faixas = cmap.readUInt16BE(inicio + 6) / 2;
  const fins = inicio + 14;
  const comecos = fins + faixas * 2 + 2;
  const diferencas = comecos + faixas * 2;
  const enderecos = diferencas + faixas * 2;
  /** @type {Set<number>} */
  const caracteres = new Set();
  for (let i = 0; i < faixas; i += 1) {
    const comeco = cmap.readUInt16BE(comecos + i * 2);
    const fim = cmap.readUInt16BE(fins + i * 2);
    const diferenca = cmap.readUInt16BE(diferencas + i * 2);
    const endereco = cmap.readUInt16BE(enderecos + i * 2);
    for (let codigo = comeco; codigo <= fim && codigo !== 0xffff; codigo += 1) {
      const glifo =
        endereco === 0
          ? codigo + diferenca
          : cmap.readUInt16BE(enderecos + i * 2 + endereco + (codigo - comeco) * 2);
      // Glifo 0 é o "não existe", o quadrado vazio.
      if ((glifo & 0xffff) !== 0) {
        caracteres.add(codigo);
      }
    }
  }
  return caracteres;
};
