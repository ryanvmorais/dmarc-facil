/**
 * @file Catálogo em inglês da análise de cabeçalho (spec 009).
 *
 * Mesmas chaves do português (`pt.js`), a referência; o `tsc` e o teste de paridade conferem.
 * Trecho entre crases aparece em fonte monoespaçada, e `{nome}` marca o lugar de um valor, trocado
 * por `preencher`. A página nunca diz se o e-mail é confiável: ver
 * `test/cabecalho-veredito.test.js`.
 *
 * É dado puro: sem DOM, sem rede, sem lógica.
 */

// @ts-check

/** @typedef {import("./tipos.js").Explicacao} Explicacao */

// ---------------------------------------------------------------------------
// EXPLICAÇÃO DE CADA RESULTADO
// ---------------------------------------------------------------------------

// Iguais nos três métodos.
/** @type {Explicacao} */
const ERRO_PASSAGEIRO = {
  texto: "The server hit a temporary error and did not finish the check.",
};
/** @type {Explicacao} */
const DESCONHECIDO = {
  texto:
    "The server wrote `{cru}`, which is not one of the results defined by the standard. It does not count as “passed”.",
};

/** @type {Record<"spf" | "dkim" | "dmarc", Record<string, Explicacao>>} */
const explicacao = {
  spf: {
    pass: {
      texto: "The server that delivered the message is allowed to send on behalf of `{dominio}`.",
      semDominio:
        "The server that delivered the message is allowed to send on behalf of the sending domain.",
    },
    fail: {
      texto:
        "`{dominio}` says this server is not allowed to send on its behalf. It also happens with forwarded messages.",
      semDominio:
        "The sending domain says this server is not allowed to send on its behalf. It also happens with forwarded messages.",
    },
    softfail: {
      texto:
        "`{dominio}` says this server is probably not allowed to send on its behalf, but does not ask for rejection.",
      semDominio:
        "The sending domain says this server is probably not allowed to send on its behalf, but does not ask for rejection.",
    },
    none: {
      texto: "The server found no SPF record for `{dominio}`.",
      semDominio: "The server found no SPF record for the sending domain.",
    },
    neutral: {
      texto: "`{dominio}` does not say whether this server may send on its behalf.",
      semDominio: "The sending domain does not say whether this server may send on its behalf.",
    },
    policy: { texto: "A rule of the server itself changed the SPF result." },
    temperror: ERRO_PASSAGEIRO,
    permerror: {
      texto: "The SPF record of `{dominio}` has an error that prevents the check.",
      semDominio: "The SPF record of the sending domain has an error that prevents the check.",
    },
    desconhecido: DESCONHECIDO,
  },
  dkim: {
    pass: {
      texto: "The signature of `{dominio}` checks out: what it covers did not change on the way.",
      semDominio: "The signature checks out: what it covers did not change on the way.",
    },
    fail: {
      texto:
        "The signature of `{dominio}` does not check out. The message may have changed on the way, as mailing lists do, or the signature may not come from there.",
      semDominio:
        "The signature does not check out. The message may have changed on the way, as mailing lists do, or the signature may not come from the domain it names.",
    },
    none: { texto: "The message was not signed." },
    neutral: { texto: "There was a signature, but the server neither accepted nor rejected it." },
    policy: {
      texto: "The message was signed, but the server did not accept something in the signature.",
    },
    temperror: ERRO_PASSAGEIRO,
    permerror: { texto: "An error in the signature or in the key prevented the check." },
    desconhecido: DESCONHECIDO,
  },
  dmarc: {
    pass: {
      texto: "SPF or DKIM passed for a domain that matches the sender's, `{dominio}`.",
      semDominio: "SPF or DKIM passed for a domain that matches the sender's.",
    },
    fail: {
      texto:
        "Neither SPF nor DKIM passed for a domain that matches the sender's, `{dominio}`. It happens with spoofed messages, but also with misconfigured sending or forwarded messages.",
      semDominio:
        "Neither SPF nor DKIM passed for a domain that matches the sender's. It happens with spoofed messages, but also with misconfigured sending or forwarded messages.",
    },
    none: {
      texto:
        "The server noted that it found no DMARC record for `{dominio}`. In a company's internal email, this can appear even when the record is published: check it in “Check a domain”.",
      semDominio:
        "The server noted that it found no DMARC record for the sender's domain. In a company's internal email, this can appear even when the record is published: check it in “Check a domain”.",
    },
    temperror: ERRO_PASSAGEIRO,
    permerror: {
      texto: "An error, such as a malformed DMARC record, prevented the check.",
    },
    desconhecido: DESCONHECIDO,
  },
};

// ---------------------------------------------------------------------------
// CATÁLOGO
// ---------------------------------------------------------------------------

/** @type {import("./tipos.js").Textos} */
export const textos = {
  // O formato dos números e dos horários na página.
  idioma: "en",
  // O formato da data, um dos nomes do `dateStyle` do navegador. O `short` deixaria o dia e o mês
  // em dúvida.
  formatoDaData: "medium",

  // A palavra do selo. O ícone e a cor vêm do estado, em `apresentacao.js`.
  selo: {
    pass: "Passed",
    fail: "Failed",
    softfail: "Soft fail",
    none: "Not used",
    neutral: "Neutral",
    policy: "Local rule",
    temperror: "Error",
    permerror: "Error",
    desconhecido: "Not recognized",
    // O `none` do DMARC: quem afirma que não há registro é o servidor, e não a página.
    "nao-encontrado": "Not found",
    "sem-registro": "Not recorded",
  },

  // O resultado dentro de uma frase, depois do nome do método: "SPF passed".
  trecho: {
    pass: "passed",
    fail: "failed",
    softfail: "with a soft fail",
    none: "not used",
    neutral: "neutral",
    policy: "with a local rule",
    temperror: "with an error",
    permerror: "with an error",
    desconhecido: "with an unrecognized result",
    "nao-encontrado": "not found",
  },

  // Como se junta uma lista: "a, b and c".
  lista: { virgula: ", ", final: " and " },

  // O que "Ver um exemplo" põe no campo. É fictício: só domínios e IPs reservados para
  // documentação. Nos dois idiomas mudam só o nome e o assunto (ADR-15).
  exemplo: [
    "Return-Path: <retorno@example.net>",
    "Authentication-Results: mx.example.org;\n spf=pass smtp.mailfrom=retorno@example.net;\n dkim=pass header.d=example.net header.s=loja1;\n dmarc=fail (p=none) header.from=example.com",
    "Received: from relay.example.net (relay.example.net [203.0.113.8])\n by mx.example.org with ESMTPS id 7f3k2;\n Sat, 12 Dec 2026 12:16:49 +0000",
    "Received: from smtp.example.net (smtp.example.net [198.51.100.23])\n by relay.example.net with ESMTPS id 4c9x1;\n Sat, 12 Dec 2026 09:16:47 -0300",
    "Received: from pc-loja.example.net ([192.0.2.44])\n by smtp.example.net with ESMTPSA id 1a8d7;\n Sat, 12 Dec 2026 12:14:05 +0000",
    'From: "Example Store" <avisos@example.com>',
    "Reply-To: atendimento@example.net",
    "To: voce@example.org",
    "Subject: Confirm your delivery address",
    "Date: Sat, 12 Dec 2026 09:14:03 -0300",
  ].join("\n"),

  // Acima da frase principal, para a pessoa reconhecer de que e-mail se trata.
  mensagem: {
    completa: "Message: “{assunto}”, dated {data}",
    soAssunto: "Message: “{assunto}”",
    soData: "Message dated {data}",
  },

  // A frase principal. `{lista}` são os trechos acima, e `{metodos}`, os nomes dos que faltam.
  frase: {
    registrou: "`{servidor}` recorded: {lista}",
    registrouSemNome: "A server that did not identify itself recorded: {lista}",
    faltam: "; {metodos} not recorded",
    nenhumRegistro: "The pasted text has no record of SPF, DKIM or DMARC",
    nenhumDosTres: "`{servidor}` did not record SPF, DKIM or DMARC",
    nenhumDosTresSemNome: "A server that did not identify itself did not record SPF, DKIM or DMARC",
    nadaVerificado: "`{servidor}` recorded that it did no checks",
    nadaVerificadoSemNome: "A server that did not identify itself recorded that it did no checks",
  },

  // A linha abaixo da frase: no máximo uma.
  sentido: {
    semRegistro:
      "This does not mean they failed. Maybe only part of the header was copied, or the provider does not record the result.",
    incompleto:
      "This record has quotes or parentheses that never close, and what comes after them was not read.",
    emOutro: "The first record has none of the three, but another one does: see “Other records”.",
    nadaVerificado: "This does not mean that SPF, DKIM or DMARC failed.",
    passaram:
      "This confirms the sender's domain, `{dominio}`, not that the message is trustworthy: anyone can register a domain and pass all three.",
    passaramSemDominio:
      "This confirms the sender's domain, not that the message is trustworthy: anyone can register a domain and pass all three.",
    outroDominio:
      "{metodo} passed for `{outro}`, not for the domain shown as the sender, `{dominio}`.",
    outroDominioDosDois:
      "SPF and DKIM passed for `{outro}`, not for the domain shown as the sender, `{dominio}`.",
    outrosDominios:
      "SPF passed for `{spf}` and DKIM for `{dkim}`, not for the domain shown as the sender, `{dominio}`.",
    semNome: "Without the server name, there is no way to know who wrote this result.",
  },

  // O título de cada cartão do resultado.
  cartoes: {
    registros: "What was recorded",
    enderecos: "The sender's addresses",
    caminho: "The message's path",
  },

  quemAfirma: {
    comNome:
      "This result only counts if `{servidor}` is your email provider's server. The sender can also write a record like this in the message.",
    semNome:
      "This result only counts if your email provider wrote it, and the record does not give the server name to check. The sender can also write a record like this in the message.",
  },

  explicacao,

  // O método que o primeiro registro não traz.
  ausente: {
    semNenhum: "The pasted text has no record of this result.",
    comOutros: "The pasted text has no record of this result. This does not mean it failed.",
    incompleto:
      "There is no way to tell: the record has quotes or parentheses that never close, and the rest of it was not read.",
    emOutro:
      "The first record does not have this result. Another one, written by `{servidor}`, does: see “Other records”.",
    emOutroSemNome:
      "The first record does not have this result. Another one, from a server that did not identify itself, does: see “Other records”.",
  },

  // Mais de uma assinatura DKIM no mesmo registro.
  assinaturas: {
    total: "{total} signatures",
    algumaPassou: "One signature that checks out is enough.",
    nenhumaPassou: "None of the signatures passed the check.",
    item: "`{dominio}` {trecho}",
    itemSemDominio: "Domain not given: {trecho}",
  },

  noTexto: "In the text: {lista}",

  // Os `Authentication-Results` abaixo do primeiro.
  outros: {
    titulo: "Other record in the text (1)",
    tituloVarios: "Other records in the text ({total})",
    passou: "{metodo} {trecho} (`{cru}`) for `{dominio}`",
    naoPassou: "{metodo} {trecho} (`{cru}`) for `{dominio}`",
    semDominio: "{metodo} {trecho} (`{cru}`)",
    mais: "{total} more",
    registro:
      "{frase}. It may have been written on the way or by the sender, so it is not part of the result above.",
  },

  // O cartão dos endereços. A relação entre os domínios nunca é dita como suspeita: os nomes não
  // provam nada.
  enderecos: {
    rotulo: {
      from: "Who says they sent it",
      replyTo: "Where your reply goes",
      returnPath: "Where error notices are returned",
    },
    nomeExibido: "Display name: {nome}",
    remetente: {
      comNome:
        "The name “{nome}” is free text: the sender can write anything. Look at the address.",
      semNome:
        "The field has only the address, without a name. The sender writes it too: DMARC is what checks the domain.",
    },
    // O campo que não traz um endereço só.
    situacao: {
      ausente: {
        from: "The pasted text does not have this field. Every message has one: maybe only part of the header was copied.",
        replyTo:
          "The pasted text does not have this field. Without it, your reply goes to the sender's address.",
        returnPath:
          "The pasted text does not have this field. It is usually written by the server that delivers the message to the inbox.",
      },
      repetido:
        "The field appears {total} times, and each email program may use a different one. That is why it was not compared.",
      varios: "The field has {total} addresses. That is why it was not compared.",
      vazio: "It is empty on purpose: this is how servers mark automatic notices.",
      ilegivel: "No address could be read in this field. That is why it was not compared.",
    },
    selo: {
      mesmo: "Same domain",
      subdominio: "Subdomain",
      diferente: "Different domain",
    },
    relacao: {
      mesmo: "It is the same domain as the sender's.",
      subdominio: "`{dominio}` is inside `{remetente}`, the sender's domain.",
      subdominioInverso: "`{remetente}`, the sender's domain, is inside `{dominio}`.",
      diferente: {
        replyTo:
          "It is another domain. This is common with newsletters and support desks and, on its own, does not prove a scam. Before you reply, check this address on the company's official website.",
        returnPath:
          "It is another domain. This is common when the company sends through an email service.",
      },
    },
    semComparacao: {
      dominio:
        "What comes after the `@` is not a valid domain name. That is why it was not compared.",
      remetente:
        "Not compared: the `From` field does not have a single address with a valid domain name.",
    },
  },

  // O cartão do caminho. A espera e o total vêm com a duração pronta, ex.: "2 min 42 sec".
  caminho: {
    nota: "Solid line: from the server that recorded the result onward. Dashed: earlier steps, which may have been written by the sender. Times are in this device's time zone.",
    notaSemEtapa:
      "No step has the name of the server that recorded the result. All of them may have been written by the sender. Times are in this device's time zone.",
    notaSemServidor:
      "The text does not have the name of a server that recorded the result. All the steps may have been written by the sender. Times are in this device's time zone.",
    vazio: "The pasted text does not have the path of the message (no `Received` field).",
    semNome: "Unidentified server",
    de: "received from `{de}` ({ip})",
    deSemIp: "received from `{de}`",
    deSemNome: "received from {ip}, which did not give its name",
    deNinguem: "does not say who delivered it",
    semHorario: "No time",
    espera: "{duracao} later",
    esperaDesconhecida: "Unknown wait",
    menosDeUmSegundo: "less than 1 sec",
    // Por que a espera é desconhecida.
    motivo: {
      "sem-horario": "This server did not record the time.",
      "horario-ilegivel": "The time this server recorded could not be read.",
      "anterior-sem-horario": "The previous step has no time.",
      relogio:
        "The time is earlier than that of a previous step: the clock of one of the servers may be wrong.",
    },
    // Só para leitor de tela: na tela, é o traço que diz.
    tracejada: "May have been written by the sender.",
    total: "Total wait:",
    totalDesconhecido: "unknown",
    totalSemUma: "{duracao}, not counting 1 step with an unknown wait",
    totalSemVarias: "{duracao}, not counting {total} steps with an unknown wait",
  },

  avisos: {
    corpo: "The text had the body of the message. It was ignored: only the header was read.",
    linha: "1 line was not recognized and was left out.",
    linhas: "{total} lines were not recognized and were left out.",
    assinaturas: "Showing {maximo} of {total} DKIM signatures.",
    outros: "Showing {maximo} of {total} other records.",
    enderecos: "Showing {maximo} of {total} addresses in the `{campo}` field.",
    etapas: "Showing the {maximo} most recent steps, of {total}.",
  },

  // Uma recusa por motivo. Só a de texto não reconhecido tem título: as outras são o erro do campo.
  recusa: {
    vazio: { texto: "Paste the email header before analyzing." },
    "grande-demais": {
      texto:
        "The text has {tamanho} MB, and the limit is {limite} MB. Nothing was read. Paste only the header, without the body and the attachments: it is the top part, up to the first blank line.",
    },
    "nao-reconhecido": {
      titulo: "No email header found in this text",
      texto:
        "A header has lines like `Received: from…` and `From: …`. The text you see when you open the email does not work. Here is how to copy it:",
    },
  },
};
