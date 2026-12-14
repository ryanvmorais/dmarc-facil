/**
 * @file Tipos do catálogo da análise de cabeçalho: só `typedef`, nenhum código.
 *
 * Como no catálogo da verificação de domínio, o tipo vem do português: `Textos` é o que `pt.js`
 * exporta, e o `tsc` recusa chave faltando ou sobrando em `en.js`. Os marcadores `{nome}`, os
 * trechos entre crases e o texto vazio ficam com o teste de paridade.
 */

// @ts-check

/** @typedef {typeof import("./pt.js").textos} Textos */
/**
 * O que um resultado quer dizer. `semDominio` existe quando `texto` cita `{dominio}`: é a frase
 * para o registro que não diz a que domínio se refere.
 *
 * @typedef {{ texto: string, semDominio?: string }} Explicacao
 */
