/**
 * @file Entrada da página de cabeçalho em português: liga a página com o catálogo do idioma.
 *
 * A página carrega só este arquivo. O import é estático de propósito: o navegador baixa a página e
 * o catálogo em paralelo (ADR-2 da spec 008).
 */

// @ts-check

import { iniciarCabecalho } from "./pagina.js";
import { textos } from "./textos/pt.js";

iniciarCabecalho(textos);
