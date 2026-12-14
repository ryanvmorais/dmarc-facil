/**
 * @file Catálogo em português da análise de cabeçalho, a referência dos idiomas (spec 009).
 *
 * Um texto por código que os módulos puros devolvem. Trecho entre crases aparece em fonte
 * monoespaçada, e `{nome}` marca o lugar de um valor, trocado por `preencher`. A página conta o que
 * foi registrado e por quem, e nunca diz se o e-mail é confiável: `test/cabecalho-veredito.test.js`
 * recusa frase de veredito que não esteja na lista dele.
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
  texto: "O servidor teve um erro passageiro e não concluiu a verificação.",
};
/** @type {Explicacao} */
const DESCONHECIDO = {
  texto:
    "O servidor escreveu `{cru}`, que não é um dos resultados previstos no padrão. Não conta como “passou”.",
};

/** @type {Record<"spf" | "dkim" | "dmarc", Record<string, Explicacao>>} */
const explicacao = {
  spf: {
    pass: {
      texto: "O servidor que entregou a mensagem está autorizado a enviar em nome de `{dominio}`.",
      semDominio:
        "O servidor que entregou a mensagem está autorizado a enviar em nome do domínio usado no envio.",
    },
    fail: {
      texto:
        "`{dominio}` diz que esse servidor não está autorizado a enviar em nome dele. Acontece também com mensagem reencaminhada.",
      semDominio:
        "O domínio usado no envio diz que esse servidor não está autorizado a enviar em nome dele. Acontece também com mensagem reencaminhada.",
    },
    softfail: {
      texto:
        "`{dominio}` diz que esse servidor provavelmente não está autorizado a enviar em nome dele, mas não pede a recusa.",
      semDominio:
        "O domínio usado no envio diz que esse servidor provavelmente não está autorizado a enviar em nome dele, mas não pede a recusa.",
    },
    none: {
      texto: "O servidor não encontrou um registro SPF para `{dominio}`.",
      semDominio: "O servidor não encontrou um registro SPF para o domínio usado no envio.",
    },
    neutral: {
      texto: "`{dominio}` não afirma se esse servidor pode enviar em nome dele.",
      semDominio: "O domínio usado no envio não afirma se esse servidor pode enviar em nome dele.",
    },
    policy: { texto: "Uma regra do próprio servidor mudou o resultado do SPF." },
    temperror: ERRO_PASSAGEIRO,
    permerror: {
      texto: "O registro SPF de `{dominio}` tem um erro que impede a verificação.",
      semDominio: "O registro SPF do domínio usado no envio tem um erro que impede a verificação.",
    },
    desconhecido: DESCONHECIDO,
  },
  dkim: {
    pass: {
      texto: "A assinatura de `{dominio}` confere: o que ela cobre não mudou no caminho.",
      semDominio: "A assinatura confere: o que ela cobre não mudou no caminho.",
    },
    fail: {
      texto:
        "A assinatura de `{dominio}` não confere. A mensagem pode ter mudado no caminho, como em listas de discussão, ou a assinatura pode não ser de lá.",
      semDominio:
        "A assinatura não confere. A mensagem pode ter mudado no caminho, como em listas de discussão, ou a assinatura pode não ser do domínio que ela cita.",
    },
    none: { texto: "A mensagem não estava assinada." },
    neutral: { texto: "Havia uma assinatura, mas o servidor não a aprovou nem a reprovou." },
    policy: {
      texto: "A mensagem estava assinada, mas o servidor não aceitou algo na assinatura.",
    },
    temperror: ERRO_PASSAGEIRO,
    permerror: { texto: "Um erro na assinatura ou na chave impediu a verificação." },
    desconhecido: DESCONHECIDO,
  },
  dmarc: {
    pass: {
      texto: "O SPF ou o DKIM passou por um domínio que combina com o do remetente, `{dominio}`.",
      semDominio: "O SPF ou o DKIM passou por um domínio que combina com o do remetente.",
    },
    fail: {
      texto:
        "Nem o SPF nem o DKIM passaram por um domínio que combine com o do remetente, `{dominio}`. Acontece com mensagem falsificada, mas também com envio mal configurado ou mensagem reencaminhada.",
      semDominio:
        "Nem o SPF nem o DKIM passaram por um domínio que combine com o do remetente. Acontece com mensagem falsificada, mas também com envio mal configurado ou mensagem reencaminhada.",
    },
    none: {
      texto:
        "O servidor anotou que não encontrou um registro DMARC para `{dominio}`. Em e-mail interno de empresa, isso pode aparecer mesmo com o registro publicado: confira em “Verificar domínio”.",
      semDominio:
        "O servidor anotou que não encontrou um registro DMARC para o domínio do remetente. Em e-mail interno de empresa, isso pode aparecer mesmo com o registro publicado: confira em “Verificar domínio”.",
    },
    temperror: ERRO_PASSAGEIRO,
    permerror: {
      texto: "Um erro, como um registro DMARC malformado, impediu a verificação.",
    },
    desconhecido: DESCONHECIDO,
  },
};

// ---------------------------------------------------------------------------
// CATÁLOGO
// ---------------------------------------------------------------------------

export const textos = {
  // O formato dos números e dos horários na página.
  idioma: "pt-BR",
  // O formato da data, um dos nomes do `dateStyle` do navegador.
  formatoDaData: "short",

  // A palavra do selo. O ícone e a cor vêm do estado, em `apresentacao.js`.
  selo: {
    pass: "Passou",
    fail: "Falhou",
    softfail: "Falha leve",
    none: "Não usado",
    neutral: "Neutro",
    policy: "Regra local",
    temperror: "Erro",
    permerror: "Erro",
    desconhecido: "Não reconhecido",
    // O `none` do DMARC: quem afirma que não há registro é o servidor, e não a página.
    "nao-encontrado": "Não encontrado",
    "sem-registro": "Sem registro",
  },

  // O resultado dentro de uma frase, depois do nome do método: "SPF passou".
  trecho: {
    pass: "passou",
    fail: "falhou",
    softfail: "com falha leve",
    none: "não usado",
    neutral: "neutro",
    policy: "com regra local",
    temperror: "com erro",
    permerror: "com erro",
    desconhecido: "com resultado não reconhecido",
    "nao-encontrado": "não encontrado",
  },

  // Como se junta uma lista: "a, b e c".
  lista: { virgula: ", ", final: " e " },

  // O que "Ver um exemplo" põe no campo. É fictício: só domínios e IPs reservados para
  // documentação. Nos dois idiomas mudam só o nome e o assunto (ADR-15).
  exemplo: [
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
  ].join("\n"),

  // Acima da frase principal, para a pessoa reconhecer de que e-mail se trata.
  mensagem: {
    completa: "Mensagem: “{assunto}”, de {data}",
    soAssunto: "Mensagem: “{assunto}”",
    soData: "Mensagem de {data}",
  },

  // A frase principal. `{lista}` são os trechos acima, e `{metodos}`, os nomes dos que faltam.
  frase: {
    registrou: "`{servidor}` registrou: {lista}",
    registrouSemNome: "Um servidor que não se identificou registrou: {lista}",
    faltam: "; {metodos} sem registro",
    nenhumRegistro: "O texto colado não traz registro de SPF, DKIM nem DMARC",
    nenhumDosTres: "`{servidor}` não registrou SPF, DKIM nem DMARC",
    nenhumDosTresSemNome: "Um servidor que não se identificou não registrou SPF, DKIM nem DMARC",
    nadaVerificado: "`{servidor}` registrou que não fez nenhuma verificação",
    nadaVerificadoSemNome:
      "Um servidor que não se identificou registrou que não fez nenhuma verificação",
  },

  // A linha abaixo da frase: no máximo uma.
  sentido: {
    semRegistro:
      "Isso não quer dizer que eles falharam. Pode ser que só parte do cabeçalho tenha sido copiada ou que o provedor não registre o resultado.",
    incompleto:
      "Este registro tem aspas ou parênteses que não fecham, e o que vem depois deles não foi lido.",
    emOutro:
      "O primeiro registro não traz nenhum dos três, mas outro traz: veja em “Outros registros”.",
    nadaVerificado: "Isso não quer dizer que SPF, DKIM ou DMARC falharam.",
    passaram:
      "Isso confirma o domínio do remetente, `{dominio}`, e não que a mensagem seja confiável: qualquer pessoa pode registrar um domínio e passar nas três.",
    passaramSemDominio:
      "Isso confirma o domínio do remetente, e não que a mensagem seja confiável: qualquer pessoa pode registrar um domínio e passar nas três.",
    outroDominio:
      "O {metodo} passou por `{outro}`, e não pelo domínio que aparece no remetente, `{dominio}`.",
    outroDominioDosDois:
      "O SPF e o DKIM passaram por `{outro}`, e não pelo domínio que aparece no remetente, `{dominio}`.",
    outrosDominios:
      "O SPF passou por `{spf}` e o DKIM por `{dkim}`, e não pelo domínio que aparece no remetente, `{dominio}`.",
    semNome: "Sem o nome do servidor, não dá para saber quem escreveu este resultado.",
  },

  // O título de cada cartão do resultado.
  cartoes: {
    registros: "O que foi registrado",
    enderecos: "Os endereços do remetente",
    caminho: "O caminho da mensagem",
  },

  quemAfirma: {
    comNome:
      "Este resultado só vale se `{servidor}` for o servidor do seu provedor de e-mail. Quem envia também consegue escrever um registro desses na mensagem.",
    semNome:
      "Este resultado só vale se foi escrito pelo seu provedor de e-mail, e o registro não traz o nome do servidor para conferir. Quem envia também consegue escrever um registro desses na mensagem.",
  },

  explicacao,

  // O método que o primeiro registro não traz.
  ausente: {
    semNenhum: "Não há registro deste resultado no texto colado.",
    comOutros:
      "Não há registro deste resultado no texto colado. Isso não quer dizer que ele falhou.",
    incompleto:
      "Não foi possível saber: o registro tem aspas ou parênteses que não fecham, e o resto dele não foi lido.",
    emOutro:
      "O primeiro registro não traz este resultado. Outro, escrito por `{servidor}`, traz: veja em “Outros registros”.",
    emOutroSemNome:
      "O primeiro registro não traz este resultado. Outro, de um servidor que não se identificou, traz: veja em “Outros registros”.",
  },

  // Mais de uma assinatura DKIM no mesmo registro.
  assinaturas: {
    total: "{total} assinaturas",
    algumaPassou: "Basta uma assinatura que confira.",
    nenhumaPassou: "Nenhuma das assinaturas passou na verificação.",
    item: "`{dominio}` {trecho}",
    itemSemDominio: "Domínio não informado: {trecho}",
  },

  noTexto: "No texto: {lista}",

  // Os `Authentication-Results` abaixo do primeiro.
  outros: {
    titulo: "Outro registro no texto (1)",
    tituloVarios: "Outros registros no texto ({total})",
    passou: "{metodo} {trecho} (`{cru}`) por `{dominio}`",
    naoPassou: "{metodo} {trecho} (`{cru}`) para `{dominio}`",
    semDominio: "{metodo} {trecho} (`{cru}`)",
    mais: "mais {total}",
    registro:
      "{frase}. Pode ter sido escrito no caminho ou pelo próprio remetente, por isso não entra no resultado acima.",
  },

  // O cartão dos endereços. A relação entre os domínios nunca é dita como suspeita: os nomes não
  // provam nada.
  enderecos: {
    rotulo: {
      from: "Quem diz que enviou",
      replyTo: "Para onde vai a sua resposta",
      returnPath: "Para onde voltam os avisos de erro",
    },
    nomeExibido: "Nome exibido: {nome}",
    remetente: {
      comNome: "O nome “{nome}” é livre: quem envia escreve o que quiser. Olhe o endereço.",
      semNome:
        "O campo traz só o endereço, sem um nome. Ele também é escrito por quem envia: é o DMARC que confere o domínio.",
    },
    // O campo que não traz um endereço só.
    situacao: {
      ausente: {
        from: "O texto colado não traz este campo. Toda mensagem tem um: pode ser que só parte do cabeçalho tenha sido copiada.",
        replyTo:
          "O texto colado não traz este campo. Sem ele, a resposta vai para o endereço do remetente.",
        returnPath:
          "O texto colado não traz este campo. Quem costuma escrevê-lo é o servidor que entrega a mensagem na caixa de entrada.",
      },
      repetido:
        "O campo aparece {total} vezes, e cada programa de e-mail pode usar um. Por isso não foi comparado.",
      varios: "O campo traz {total} endereços. Por isso não foi comparado.",
      vazio: "Está vazio de propósito: é assim que os servidores marcam os avisos automáticos.",
      ilegivel: "Não foi possível ler um endereço neste campo. Por isso não foi comparado.",
    },
    selo: {
      mesmo: "Mesmo domínio",
      subdominio: "Subdomínio",
      diferente: "Domínio diferente",
    },
    relacao: {
      mesmo: "É o mesmo domínio do remetente.",
      subdominio: "`{dominio}` fica dentro de `{remetente}`, o domínio do remetente.",
      subdominioInverso: "`{remetente}`, o domínio do remetente, fica dentro de `{dominio}`.",
      diferente: {
        replyTo:
          "É outro domínio. É comum em newsletters e centrais de atendimento e, sozinho, não prova golpe. Antes de responder, confira esse endereço no site oficial da empresa.",
        returnPath: "É outro domínio. É comum quando a empresa envia por um serviço de e-mail.",
      },
    },
    semComparacao: {
      dominio:
        "O que vem depois do `@` não é um nome de domínio válido. Por isso não foi comparado.",
      remetente:
        "Não foi comparado: falta no `From` um endereço só, com um nome de domínio válido.",
    },
  },

  // O cartão do caminho. A espera e o total vêm com a duração pronta, ex.: "2 min 42 s".
  caminho: {
    nota: "Traço cheio: do servidor que registrou o resultado em diante. Tracejado: etapas anteriores, que podem ter sido escritas por quem enviou. Horários no fuso deste aparelho.",
    notaSemEtapa:
      "Nenhuma etapa traz o nome do servidor que registrou o resultado. Todas podem ter sido escritas por quem enviou. Horários no fuso deste aparelho.",
    notaSemServidor:
      "O texto não traz o nome de um servidor que tenha registrado o resultado. Todas as etapas podem ter sido escritas por quem enviou. Horários no fuso deste aparelho.",
    vazio: "O texto colado não traz o caminho da mensagem (nenhum campo `Received`).",
    semNome: "Servidor não identificado",
    de: "recebeu de `{de}` ({ip})",
    deSemIp: "recebeu de `{de}`",
    deSemNome: "recebeu de {ip}, que não informou o nome",
    deNinguem: "não diz de quem recebeu",
    semHorario: "Sem horário",
    espera: "{duracao} depois",
    esperaDesconhecida: "Espera desconhecida",
    menosDeUmSegundo: "menos de 1 s",
    // Por que a espera é desconhecida.
    motivo: {
      "sem-horario": "Este servidor não registrou o horário.",
      "horario-ilegivel": "Não foi possível ler o horário que este servidor registrou.",
      "anterior-sem-horario": "A etapa anterior está sem horário.",
      relogio:
        "O horário é anterior ao de uma etapa de antes: o relógio de um dos servidores pode estar errado.",
    },
    // Só para leitor de tela: na tela, é o traço que diz.
    tracejada: "Pode ter sido escrita por quem enviou.",
    total: "Espera total:",
    totalDesconhecido: "desconhecida",
    totalSemUma: "{duracao}, sem contar 1 etapa de espera desconhecida",
    totalSemVarias: "{duracao}, sem contar {total} etapas de espera desconhecida",
  },

  avisos: {
    corpo: "O texto tinha o corpo da mensagem. Ele foi ignorado: só o cabeçalho foi lido.",
    linha: "1 linha não foi reconhecida e ficou de fora.",
    linhas: "{total} linhas não foram reconhecidas e ficaram de fora.",
    assinaturas: "Mostrando {maximo} das {total} assinaturas DKIM.",
    outros: "Mostrando {maximo} dos {total} outros registros.",
    enderecos: "Mostrando {maximo} dos {total} endereços do campo `{campo}`.",
    etapas: "Mostrando as {maximo} etapas mais recentes, de {total}.",
  },

  // Uma recusa por motivo. Só a de texto não reconhecido tem título: as outras são o erro do campo.
  recusa: {
    vazio: { texto: "Cole o cabeçalho do e-mail antes de analisar." },
    "grande-demais": {
      texto:
        "O texto tem {tamanho} MB, e o limite é {limite} MB. Nada foi lido. Cole só o cabeçalho, sem o corpo e os anexos: ele é a parte de cima, até a primeira linha em branco.",
    },
    "nao-reconhecido": {
      titulo: "Não reconheci um cabeçalho neste texto",
      texto:
        "Um cabeçalho tem linhas como `Received: from…` e `From: …`. O texto que aparece ao abrir o e-mail não serve. Veja como copiar:",
    },
  },
};
