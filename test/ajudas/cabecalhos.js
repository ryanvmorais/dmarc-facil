/**
 * @file Os cabeçalhos fictícios dos testes da análise de cabeçalho (spec 009).
 *
 * Um cabeçalho de verdade traz endereços de pessoas, então nenhum entra no repositório: todo
 * domínio e IP daqui é reservado para documentação (RFC 2606, 3849 e 5737), e
 * `cabecalhos-ficticios.test.js` confere isso, neste arquivo e nos testes que o usam.
 *
 * `CENARIOS` são os do desenho de referência da spec; os casos de cada teste se montam com
 * `cabecalho` e `autenticado`.
 */

// @ts-check

// ---------------------------------------------------------------------------
// MONTAGEM
// ---------------------------------------------------------------------------

/**
 * @param {...string} campos - Cada campo, com as suas dobras.
 * @returns {string} O cabeçalho, um campo por linha.
 */
export const cabecalho = (...campos) => campos.join("\n");

/**
 * @param {...string} valores - O valor de cada `Authentication-Results`, de cima para baixo.
 * @returns {string} Um cabeçalho com eles e um remetente.
 */
export const autenticado = (...valores) =>
  cabecalho(
    ...valores.map((valor) => `Authentication-Results: ${valor}`),
    "From: avisos@example.com",
  );

// ---------------------------------------------------------------------------
// RESUMO DO GMAIL
// ---------------------------------------------------------------------------

// O que a tela "Mostrar original" mostra acima do cabeçalho, com os botões, como sai ao copiar a
// tela inteira. O "From:" em inglês é também nome de campo; o "De:" não é campo que a página leia.
export const RESUMO_DO_GMAIL = {
  pt: "Mensagem original\n\nID da mensagem\t<1@example.com>\nDe:\tResumo <resumo@example.com>\nPara:\tvoce@example.org\nAssunto:\tDo resumo\nSPF:\tPASS com o IP 192.0.2.1\nDKIM:\t'PASS' com o domínio example.com\nDMARC:\t'PASS'\n\nFazer o download do original\nCopiar para a área de transferência\n\n",
  en: "Original Message\n\nMessage ID\t<1@example.com>\nFrom:\tResumo <resumo@example.com>\nTo:\tvoce@example.org\nSubject:\tDo resumo\nSPF:\tPASS with IP 192.0.2.1\nDKIM:\t'PASS' with domain example.com\nDMARC:\t'PASS'\n\nDownload Original\nCopy to clipboard\n\n",
};

// ---------------------------------------------------------------------------
// CENÁRIOS DO DESENHO DE REFERÊNCIA
// ---------------------------------------------------------------------------

export const CENARIOS = {
  // DMARC falhou, com SPF e DKIM passando por outro domínio. É também o exemplo da página.
  resultado: cabecalho(
    "Return-Path: <retorno@example.net>",
    "Authentication-Results: mx.example.org;\n spf=pass smtp.mailfrom=retorno@example.net;\n dkim=pass header.d=example.net header.s=loja1;\n dmarc=fail (p=none) header.from=example.com",
    "Received: from relay.example.net (relay.example.net [203.0.113.8])\n by mx.example.org with ESMTPS id 7f3k2;\n Sat, 12 Dec 2026 12:16:49 +0000",
    "Received: from smtp.example.net (smtp.example.net [198.51.100.23])\n by relay.example.net with ESMTPS id 4c9x1;\n Sat, 12 Dec 2026 09:16:47 -0300",
    "Received: from pc-loja.example.net ([192.0.2.44])\n by smtp.example.net with ESMTPSA id 1a8d7;\n Sat, 12 Dec 2026 12:14:05 +0000",
    'From: "Loja Exemplo" <avisos@example.com>',
    "Reply-To: atendimento@example.net",
    "To: voce@example.org",
    "Subject: =?UTF-8?Q?Confirme_o_endere=C3=A7o_de_entrega?=",
    "Date: Sat, 12 Dec 2026 09:14:03 -0300",
  ),
  // Tudo passou, com duas assinaturas, outro registro, o corpo colado e duas linhas soltas.
  passou: cabecalho(
    "Return-Path: <lista-dezembro-2026+voce=example.com@retorno.example.org>",
    "Received: from mx.example.com ([203.0.113.70])\n by caixa-07.example.com with LMTP id 88q;\n Thu, 10 Dec 2026 21:02:01 +0000",
    "Authentication-Results: mx.example.com;\n spf=pass smtp.mailfrom=retorno.example.org;\n dkim=pass header.d=example.org header.s=d2026;\n dkim=fail header.d=envios-da-biblioteca-municipal-com-nome-comprido.example.net;\n dmarc=pass header.from=example.org",
    "linha solta um",
    "linha solta dois",
    "Received: from relay.example.net ([IPv6:2001:db8:85a3::8a2e:370:7334])\n by mx.example.com with ESMTPS id 51c;\n Thu, 10 Dec 2026 21:01:58 +0000",
    "Authentication-Results: relay.example.net;\n spf=pass smtp.mailfrom=example.org",
    "Received: from smtp.example.org ([192.0.2.25])\n by relay.example.net with ESMTPS id 09b",
    "Received: from app.example.org ([192.0.2.10])\n by smtp.example.org with ESMTPA id 3e1;\n Thu, 10 Dec 2026 18:02:11 -0300",
    'From: "Biblioteca Exemplo" <novidades@example.org>',
    "Reply-To: contato@example.org",
    "Subject: =?UTF-8?B?UHJvZ3JhbWHDp8OjbyBkZSBkZXplbWJybyBkYSBiaWJsaW90ZWNh?=\n =?UTF-8?Q?=3A_oficinas=2C_clube_de_leitura?=",
    "Date: Thu, 10 Dec 2026 18:02:07 -0300",
    "",
    "Olá! A programação de dezembro chegou.",
  ),
  // Nenhum Authentication-Results.
  semRegistro: cabecalho(
    "Return-Path: <>",
    "From: Mail Delivery <mailer-daemon@example.org>",
    "Subject: =?UTF-8?Q?Mensagem_n=C3=A3o_entregue?=",
  ),
  // Servidor sem nome, falha leve e um resultado que a norma não prevê.
  incomum: cabecalho(
    "Return-Path: <fatura@example.com>",
    "Authentication-Results: ;\n spf=softfail smtp.mailfrom=example.com;\n dkim=verified header.d=example.com",
    "Received: from [198.51.100.77]\n by mx.example.org with SMTP id 2k2;\n Fri, 11 Dec 2026 07:40:12 -0300",
    'From: "Conta de Luz Exemplo" <fatura@example.com>',
    "Reply-To: pagamento@example.com",
    "Reply-To: segunda-via@example.net",
    "Subject: Sua fatura de dezembro",
    "Date: Fri, 11 Dec 2026 07:40:10 -0300",
  ),
};
