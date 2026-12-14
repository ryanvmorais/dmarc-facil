/**
 * @file Apresentação do cabeçalho: a análise e o catálogo viram a frase principal, os selos, os
 * endereços do remetente, o caminho da mensagem e os avisos, prontos para desenhar (RF-05 a RF-08
 * da spec 009).
 *
 * É a camada que decide **o que mostrar**; quem desenha é a página. Não carrega frase: o catálogo
 * do idioma chega como primeiro parâmetro. Todo texto que sai daqui pode ter trechos entre crases
 * (código). O que veio do cabeçalho é dado de terceiros: sai cortado, sem caractere invisível e sem
 * crase, e cada valor entra uma vez só numa frase, para não ser lido como marcador (ADR-12).
 *
 * É puro: sem DOM, sem rede.
 */

// @ts-check

import { cortarTexto, MARCADOR, preencher } from "../preencher.js";
import { LIMITE_CARACTERES } from "./analise.js";
import { escolherResultado, METODOS } from "./autenticacao.js";
import { somarEsperas } from "./caminho.js";
import { CAMPOS_DE_ENDERECO } from "./enderecos.js";

/** @typedef {import("../selo.js").Selo} Selo */
/** @typedef {import("./analise.js").Analise} Analise */
/** @typedef {import("./analise.js").RecusaCabecalho} RecusaCabecalho */
/** @typedef {import("./autenticacao.js").Codigo} Codigo */
/** @typedef {import("./autenticacao.js").Metodo} Metodo */
/** @typedef {import("./autenticacao.js").Registro} Registro */
/** @typedef {import("./autenticacao.js").Resultado} Resultado */
/** @typedef {import("./caminho.js").Etapa} Etapa */
/** @typedef {import("./enderecos.js").CampoDeEndereco} CampoDeEndereco */
/** @typedef {import("./enderecos.js").Relacao} Relacao */
/** @typedef {import("./textos/tipos.js").Textos} Textos */
/**
 * A linha de um método no cartão "O que foi registrado".
 *
 * @typedef {object} LinhaMetodo
 * @property {string} metodo - O nome na tela, ex.: ``"DMARC"``.
 * @property {Selo} selo
 * @property {string | null} valor - O domínio, ou quantas assinaturas há.
 * @property {string} explicacao
 * @property {string[]} assinaturas - Uma por assinatura DKIM, quando há mais de uma.
 * @property {string | null} noTexto - O resultado como está no cabeçalho.
 */
/**
 * A linha de um campo no cartão "Os endereços do remetente".
 *
 * @typedef {object} LinhaEndereco
 * @property {string} rotulo - O que o campo é, ex.: ``"Para onde vai a sua resposta"``.
 * @property {string} campo - O nome dele no texto, ex.: ``"Reply-To"``.
 * @property {string | null} nomeExibido - O nome de exibição, já em frase. Só no `From`.
 * @property {string[]} enderecos - Mais de um só quando o campo traz vários.
 * @property {{ relacao: Relacao, texto: string } | null} selo - A relação com o domínio do
 *   remetente; a página escolhe o ícone pelo código, e a cor é sempre a neutra.
 * @property {string} explicacao
 */
/**
 * Uma etapa no cartão "O caminho da mensagem".
 *
 * @typedef {object} EtapaVisivel
 * @property {string} nome - Quem recebeu.
 * @property {string} de - De quem recebeu.
 * @property {string | null} espera - Desde a etapa anterior; ``null`` na primeira.
 * @property {string} horario
 * @property {string | null} motivo - Por que a espera é desconhecida.
 * @property {boolean} cheia - Traço cheio: do servidor que registrou o resultado em diante.
 * @property {string | null} soLeitor - O que o tracejado diz, para quem usa leitor de tela.
 */
/**
 * O cartão do caminho. Sem nenhuma etapa, a `nota` diz que o texto não o traz.
 *
 * @typedef {object} CaminhoVisivel
 * @property {string} nota
 * @property {EtapaVisivel[]} etapas
 * @property {{ rotulo: string, valor: string } | null} total - Só com mais de uma etapa.
 */
/**
 * O que a página mostra da análise.
 *
 * @typedef {object} CabecalhoVisivel
 * @property {string | null} mensagem - O assunto e a data, para a pessoa reconhecer o e-mail.
 * @property {string} frase
 * @property {string | null} sentido
 * @property {string | null} quemAfirma
 * @property {LinhaMetodo[]} registros - DMARC, SPF e DKIM, nesta ordem.
 * @property {{ titulo: string, itens: string[] } | null} outros
 * @property {LinhaEndereco[]} enderecos - `From`, `Reply-To` e `Return-Path`, nesta ordem.
 * @property {CaminhoVisivel} caminho
 * @property {string[]} avisos
 */

// ---------------------------------------------------------------------------
// LIMITES E TABELAS
// ---------------------------------------------------------------------------

// Um texto de 1 MB pode trazer dezenas de milhares de registros: lê-se rápido, mas desenhar tudo
// travaria a página (ADR-6). Uma mensagem de verdade tem um ou dois de cada.
export const MAXIMO_OUTROS = 20;
export const MAXIMO_ASSINATURAS = 20;
export const MAXIMO_ENDERECOS = 20;
export const MAXIMO_VALOR = 500;
// Com cem etapas, um servidor já pode concluir que a mensagem anda em círculo (RFC 5321,
// seção 6.3).
export const MAXIMO_ETAPAS = 100;

// A ordem dos cartões da verificação de domínio. Na frase vale a de `METODOS`, porque o DMARC
// depende dos outros dois.
/** @type {readonly Metodo[]} */
const ORDEM_DOS_SELOS = ["dmarc", "spf", "dkim"];

// O nome de cada campo de endereço, como está no cabeçalho.
/** @type {Record<CampoDeEndereco, string>} */
const NOME_DO_CAMPO = { from: "From", replyTo: "Reply-To", returnPath: "Return-Path" };

// O ícone e a cor de cada selo.
/** @type {Record<Codigo | "sem-registro", Selo["estado"]>} */
const ESTADO_DO_SELO = {
  pass: "ok",
  fail: "problema",
  softfail: "atencao",
  policy: "atencao",
  temperror: "atencao",
  permerror: "atencao",
  neutral: "nao-verificado",
  none: "nao-verificado",
  desconhecido: "nao-verificado",
  "sem-registro": "nao-verificado",
};

/**
 * A entrada do catálogo com a palavra de um resultado, no selo e na frase. O `none` do DMARC tem a
 * sua: "não usado" afirmaria que o domínio não tem DMARC, e há servidor que anota `none` em e-mail
 * interno mesmo com o registro publicado.
 *
 * @param {Metodo} metodo - O método.
 * @param {Codigo} codigo - O resultado lido.
 * @returns {Codigo | "nao-encontrado"} A chave em `selo` e em `trecho`.
 */
const palavraDe = (metodo, codigo) =>
  metodo === "dmarc" && codigo === "none" ? "nao-encontrado" : codigo;

// O que não aparece na tela e mudaria um nome sem ninguém ver: formato, separador de linha e o que
// o Unicode manda ignorar. A crase entra porque separa os trechos de código do catálogo.
const INVISIVEL = /[\p{Cf}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}`]/gu;

// No nome e no assunto, texto livre, os invisíveis ficam: há emoji que depende deles. Só saem os
// que mudam a direção ou a linha do texto em volta, além dos que o `cortarTexto` já troca.
const DIRECAO_OU_LINHA = /[\u{61c}\u{200e}\u{200f}\p{Zl}\p{Zp}`]/gu;

// ---------------------------------------------------------------------------
// PEÇAS DE FRASE
// ---------------------------------------------------------------------------

/**
 * @param {string} nome - Um domínio, um nome de servidor ou um resultado, vindo do cabeçalho.
 * @returns {string} O nome cortado, com um marcador visível no lugar do que não se vê.
 */
const mostrarNome = (nome) => cortarTexto(nome.replace(INVISIVEL, MARCADOR), MAXIMO_VALOR).texto;

/**
 * @param {string} texto - O nome de exibição ou o assunto.
 * @returns {string} O texto cortado, sem o que mudaria a leitura do que está em volta.
 */
const mostrarLivre = (texto) =>
  cortarTexto(texto.replace(DIRECAO_OU_LINHA, MARCADOR), MAXIMO_VALOR).texto;

/**
 * @param {Metodo} metodo - O método.
 * @returns {string} O nome na tela.
 */
const nomeDo = (metodo) => metodo.toUpperCase();

/**
 * @param {Metodo} metodo - O método.
 * @param {Resultado} resultado - O resultado.
 * @returns {string} Os dois como estão no cabeçalho, ex.: ``"spf=pass"``.
 */
const noCabecalho = (metodo, { cru }) => `${metodo}=${mostrarNome(cru)}`;

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {string[]} itens - Os itens.
 * @returns {string} Os itens numa frase: "a, b e c".
 */
const juntar = ({ lista }, itens) =>
  itens.length < 2
    ? itens.join("")
    : itens.slice(0, -1).join(lista.virgula) + lista.final + itens.at(-1);

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {number} numero - Uma contagem.
 * @returns {string} O número no formato do idioma.
 */
const contar = ({ idioma }, numero) => new Intl.NumberFormat(idioma).format(numero);

/**
 * Escolhe entre a frase com o nome do servidor e a frase de quem não se identificou.
 *
 * @param {string | null} servidor - O nome, se o registro o traz.
 * @param {string} comNome - A frase com `{servidor}`.
 * @param {string} semNome - A outra.
 * @returns {string} A frase pronta.
 */
const conformeServidor = (servidor, comNome, semNome) =>
  servidor === null ? semNome : preencher(comNome, { servidor: mostrarNome(servidor) });

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {"short" | "medium"} detalhe - Se a hora vai sem ou com os segundos.
 * @param {string | undefined} fuso - O fuso; sem ele, vale o do aparelho.
 * @returns {Intl.DateTimeFormat} O formato da data e da hora no idioma.
 */
const formatoDeHorario = ({ idioma, formatoDaData }, detalhe, fuso) =>
  new Intl.DateTimeFormat(idioma, {
    dateStyle: /** @type {"short" | "medium"} */ (formatoDaData),
    timeStyle: detalhe,
    timeZone: fuso,
  });

// ---------------------------------------------------------------------------
// FRASE PRINCIPAL
// ---------------------------------------------------------------------------

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Analise} analise - A análise.
 * @param {string | undefined} fuso - O fuso da data; sem ele, vale o do aparelho.
 * @returns {string | null} O assunto e a data da mensagem, ou ``null`` se o texto não os traz.
 */
const montarMensagem = (textos, { assunto, instante }, fuso) => {
  const { mensagem } = textos;
  const data = instante === null ? null : formatoDeHorario(textos, "short", fuso).format(instante);
  if (assunto === null) {
    return data === null ? null : preencher(mensagem.soData, { data });
  }
  const valores = { assunto: mostrarLivre(assunto) };
  return data === null
    ? preencher(mensagem.soAssunto, valores)
    : preencher(mensagem.completa, { ...valores, data });
};

/**
 * @param {Registro} registro - Um registro.
 * @returns {Metodo[]} Os métodos que ele não traz.
 */
const metodosQueFaltam = ({ metodos }) => METODOS.filter((metodo) => metodos[metodo].length === 0);

/**
 * A frase de um registro que não traz nenhum dos três métodos.
 *
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Registro} registro - O registro.
 * @returns {string} A frase.
 */
const fraseSemMetodo = ({ frase }, { servidor, nadaVerificado }) =>
  nadaVerificado
    ? conformeServidor(servidor, frase.nadaVerificado, frase.nadaVerificadoSemNome)
    : conformeServidor(servidor, frase.nenhumDosTres, frase.nenhumDosTresSemNome);

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {string | null} servidor - Quem registrou.
 * @param {string} lista - O que registrou, já em frase.
 * @returns {string} "`mx.example.org` registrou: ...".
 */
const fraseRegistrou = ({ frase }, servidor, lista) =>
  servidor === null
    ? preencher(frase.registrouSemNome, { lista })
    : preencher(frase.registrou, { servidor: mostrarNome(servidor), lista });

/**
 * A frase principal: o que o primeiro registro conta, na ordem SPF, DKIM, DMARC, com os que faltam
 * no fim (ADR-13).
 *
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Registro | undefined} registro - O primeiro registro, se há um.
 * @returns {string} A frase.
 */
const montarFrase = (textos, registro) => {
  if (registro === undefined) {
    return textos.frase.nenhumRegistro;
  }
  const faltam = metodosQueFaltam(registro);
  if (faltam.length === METODOS.length) {
    return fraseSemMetodo(textos, registro);
  }

  const trechos = METODOS.flatMap((metodo) => {
    const resultado = escolherResultado(metodo, registro.metodos[metodo]);
    return resultado === null
      ? []
      : [`${nomeDo(metodo)} ${textos.trecho[palavraDe(metodo, resultado.codigo)]}`];
  });
  // Os três juntos vão só com vírgula: com "e" antes do último, o DMARC pareceria uma conclusão.
  const lista = faltam.length === 0 ? trechos.join(textos.lista.virgula) : juntar(textos, trechos);
  const resto =
    faltam.length === 0
      ? ""
      : preencher(textos.frase.faltam, { metodos: juntar(textos, faltam.map(nomeDo)) });
  return fraseRegistrou(textos, registro.servidor, lista + resto);
};

// ---------------------------------------------------------------------------
// SENTIDO
// ---------------------------------------------------------------------------

/**
 * @param {Metodo} metodo - SPF ou DKIM.
 * @param {Registro} registro - O registro.
 * @param {string} doRemetente - O domínio do remetente, em minúsculas.
 * @returns {string | null} Por qual outro domínio o método passou. É ``null`` se ele não passou, se
 *   passou também pelo do remetente ou se algum dos que passaram não diz o domínio.
 */
const outroDominioDe = (metodo, { metodos }, doRemetente) => {
  const escolhido = escolherResultado(metodo, metodos[metodo]);
  const candidatos = metodo === "dkim" ? metodos.dkim : escolhido === null ? [] : [escolhido];
  const dominios = candidatos
    .filter(({ codigo }) => codigo === "pass")
    .map(({ dominio }) => dominio);
  const servem = dominios.every(
    (dominio) => dominio !== null && dominio.toLowerCase() !== doRemetente,
  );
  return servem ? (dominios[0] ?? null) : null;
};

/**
 * O DMARC falhou, mas o SPF ou o DKIM passou por outro domínio: é o que mais confunde quem lê.
 *
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Registro} registro - O registro.
 * @returns {string | null} A linha, ou ``null`` se não é o caso.
 */
const sentidoDoOutroDominio = ({ sentido }, registro) => {
  const dmarc = escolherResultado("dmarc", registro.metodos.dmarc);
  if (dmarc?.codigo !== "fail" || dmarc.dominio === null) {
    return null;
  }
  const doRemetente = dmarc.dominio.toLowerCase();
  const dominio = mostrarNome(dmarc.dominio);
  const spf = outroDominioDe("spf", registro, doRemetente);
  const dkim = outroDominioDe("dkim", registro, doRemetente);

  if (spf !== null && dkim !== null) {
    return spf.toLowerCase() === dkim.toLowerCase()
      ? preencher(sentido.outroDominioDosDois, { outro: mostrarNome(spf), dominio })
      : preencher(sentido.outrosDominios, {
          spf: mostrarNome(spf),
          dkim: mostrarNome(dkim),
          dominio,
        });
  }
  const outro = spf ?? dkim;
  return outro === null
    ? null
    : preencher(sentido.outroDominio, {
        metodo: spf === null ? "DKIM" : "SPF",
        outro: mostrarNome(outro),
        dominio,
      });
};

/**
 * A linha abaixo da frase: no máximo uma, a da primeira condição que valer (ADR-13).
 *
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Registro | undefined} registro - O primeiro registro, se há um.
 * @param {Registro[]} outros - Os outros que a página mostra.
 * @returns {string | null} A linha, ou ``null`` se não há o que acrescentar.
 */
const montarSentido = (textos, registro, outros) => {
  const { sentido } = textos;
  if (registro === undefined) {
    return sentido.semRegistro;
  }
  const faltam = metodosQueFaltam(registro).length;
  if (registro.incompleto && faltam > 0) {
    return sentido.incompleto;
  }
  if (registro.nadaVerificado) {
    return sentido.nadaVerificado;
  }
  if (faltam === METODOS.length) {
    return outros.some((outro) => metodosQueFaltam(outro).length < METODOS.length)
      ? sentido.emOutro
      : sentido.semRegistro;
  }
  const escolhidos = METODOS.map((metodo) => escolherResultado(metodo, registro.metodos[metodo]));
  if (escolhidos.every((resultado) => resultado?.codigo === "pass")) {
    const dominio = escolherResultado("dmarc", registro.metodos.dmarc)?.dominio ?? null;
    return dominio === null
      ? sentido.passaramSemDominio
      : preencher(sentido.passaram, { dominio: mostrarNome(dominio) });
  }
  return (
    sentidoDoOutroDominio(textos, registro) ?? (registro.servidor === null ? sentido.semNome : null)
  );
};

// ---------------------------------------------------------------------------
// LINHAS DOS MÉTODOS
// ---------------------------------------------------------------------------

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Metodo} metodo - O método.
 * @param {Resultado} resultado - O resultado dele.
 * @returns {string} O que o resultado quer dizer.
 */
const explicar = ({ explicacao }, metodo, { codigo, cru, dominio }) => {
  const { texto, semDominio } = /** @type {import("./textos/tipos.js").Explicacao} */ (
    explicacao[metodo][codigo]
  );
  return dominio === null
    ? preencher(semDominio ?? texto, { cru: mostrarNome(cru) })
    : preencher(texto, { cru: mostrarNome(cru), dominio: mostrarNome(dominio) });
};

/**
 * A linha de um método que o primeiro registro não traz. Se outro o traz, a explicação aponta para
 * lá, mas o selo continua "Sem registro" (ADR-8).
 *
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Metodo} metodo - O método.
 * @param {Registro | undefined} primeiro - O primeiro registro, se há um.
 * @param {Registro[]} outros - Os outros que a página mostra.
 * @returns {LinhaMetodo} A linha.
 */
const linhaAusente = ({ ausente, selo }, metodo, primeiro, outros) => {
  const montarExplicacao = () => {
    if (primeiro?.incompleto) {
      return ausente.incompleto;
    }
    const outro = outros.find(({ metodos }) => metodos[metodo].length > 0);
    if (outro !== undefined) {
      return conformeServidor(outro.servidor, ausente.emOutro, ausente.emOutroSemNome);
    }
    // Com os três ausentes, o sentido já diz que isso não é falha.
    return primeiro === undefined || metodosQueFaltam(primeiro).length === METODOS.length
      ? ausente.semNenhum
      : ausente.comOutros;
  };
  return {
    metodo: nomeDo(metodo),
    selo: { estado: ESTADO_DO_SELO["sem-registro"], texto: selo["sem-registro"] },
    valor: null,
    explicacao: montarExplicacao(),
    assinaturas: [],
    noTexto: null,
  };
};

/**
 * As assinaturas DKIM de um registro, com as que passaram na frente: se a lista for cortada, a que
 * explica o selo continua nela. `none` não é assinatura.
 *
 * @param {Registro | undefined} registro - O registro.
 * @returns {Resultado[]} As assinaturas.
 */
const assinaturasDe = (registro) => {
  const todas = (registro?.metodos.dkim ?? []).filter(({ codigo }) => codigo !== "none");
  return [
    ...todas.filter(({ codigo }) => codigo === "pass"),
    ...todas.filter(({ codigo }) => codigo !== "pass"),
  ];
};

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Metodo} metodo - O método.
 * @param {Registro | undefined} primeiro - O primeiro registro, se há um.
 * @param {Registro[]} outros - Os outros que a página mostra.
 * @returns {LinhaMetodo} A linha do método.
 */
const montarLinha = (textos, metodo, primeiro, outros) => {
  const todos = primeiro?.metodos[metodo] ?? [];
  const escolhido = escolherResultado(metodo, todos);
  if (escolhido === null) {
    return linhaAusente(textos, metodo, primeiro, outros);
  }

  const { assinaturas: frases, noTexto, selo, trecho } = textos;
  const assinaturas = metodo === "dkim" ? assinaturasDe(primeiro) : [];
  const varias = assinaturas.length > 1;
  const mostradas = varias ? assinaturas.slice(0, MAXIMO_ASSINATURAS) : todos;
  const crus = new Set(
    mostradas.slice(0, MAXIMO_ASSINATURAS).map((lido) => `\`${noCabecalho(metodo, lido)}\``),
  );
  return {
    metodo: nomeDo(metodo),
    selo: {
      estado: ESTADO_DO_SELO[escolhido.codigo],
      texto: selo[palavraDe(metodo, escolhido.codigo)],
    },
    valor: varias
      ? preencher(frases.total, { total: contar(textos, assinaturas.length) })
      : escolhido.dominio === null
        ? null
        : `\`${mostrarNome(escolhido.dominio)}\``,
    explicacao: varias
      ? escolhido.codigo === "pass"
        ? frases.algumaPassou
        : frases.nenhumaPassou
      : explicar(textos, metodo, escolhido),
    assinaturas: varias
      ? mostradas.map(({ codigo, dominio }) =>
          dominio === null
            ? preencher(frases.itemSemDominio, { trecho: trecho[codigo] })
            : preencher(frases.item, { dominio: mostrarNome(dominio), trecho: trecho[codigo] }),
        )
      : [],
    noTexto: preencher(noTexto, { lista: juntar(textos, [...crus]) }),
  };
};

// ---------------------------------------------------------------------------
// ENDEREÇOS DO REMETENTE
// ---------------------------------------------------------------------------

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {CampoDeEndereco} campo - Um dos três campos.
 * @param {Analise["enderecos"]} enderecos - Os três.
 * @returns {string} O que o campo diz, ou por que não foi comparado.
 */
const explicarEndereco = (textos, campo, enderecos) => {
  const { remetente, situacao, relacao: porRelacao, semComparacao } = textos.enderecos;
  const { situacao: codigo, vezes, nome, enderecos: lidos, dominio, relacao } = enderecos[campo];
  if (codigo === "ausente") {
    return situacao.ausente[campo];
  }
  if (codigo !== "um") {
    const total = codigo === "repetido" ? vezes : lidos.length;
    return preencher(situacao[codigo], { total: contar(textos, total) });
  }
  if (campo === "from") {
    return nome === null
      ? remetente.semNome
      : preencher(remetente.comNome, { nome: mostrarLivre(nome) });
  }

  const doRemetente = enderecos.from.dominio;
  if (dominio === null) {
    return semComparacao.dominio;
  }
  if (doRemetente === null || relacao === null) {
    return semComparacao.remetente;
  }
  if (relacao === "subdominio") {
    // O mais comprido é o que fica dentro do outro.
    const frase =
      dominio.length > doRemetente.length ? porRelacao.subdominio : porRelacao.subdominioInverso;
    return preencher(frase, { dominio, remetente: doRemetente });
  }
  return relacao === "mesmo" ? porRelacao.mesmo : porRelacao.diferente[campo];
};

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {CampoDeEndereco} campo - Um dos três campos.
 * @param {Analise["enderecos"]} enderecos - Os três.
 * @returns {LinhaEndereco} A linha do campo.
 */
const montarEndereco = (textos, campo, enderecos) => {
  const { rotulo, nomeExibido, selo } = textos.enderecos;
  const { situacao, nome, enderecos: lidos, relacao } = enderecos[campo];
  return {
    rotulo: rotulo[campo],
    campo: NOME_DO_CAMPO[campo],
    nomeExibido: nome === null ? null : preencher(nomeExibido, { nome: mostrarLivre(nome) }),
    enderecos: situacao === "vazio" ? ["<>"] : lidos.slice(0, MAXIMO_ENDERECOS).map(mostrarNome),
    selo: relacao === null ? null : { relacao, texto: selo[relacao] },
    explicacao: explicarEndereco(textos, campo, enderecos),
  };
};

// ---------------------------------------------------------------------------
// CAMINHO DA MENSAGEM
// ---------------------------------------------------------------------------

// Da maior para a menor, em segundos.
const UNIDADES = /** @type {const} */ ([
  ["day", 86_400],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
]);

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {number} milissegundos - Uma espera.
 * @returns {string} A duração na maior unidade que couber e na seguinte: "2 min 42 s", "1 dia 3 h".
 */
const mostrarDuracao = ({ idioma, caminho }, milissegundos) => {
  let resto = Math.floor(milissegundos / 1000);
  const maior = UNIDADES.findIndex(([, tamanho]) => resto >= tamanho);
  if (maior === -1) {
    return caminho.menosDeUmSegundo;
  }
  /** @type {string[]} */
  const pedacos = [];
  for (const [unit, tamanho] of UNIDADES.slice(maior, maior + 2)) {
    const quantas = Math.floor(resto / tamanho);
    resto %= tamanho;
    if (quantas > 0) {
      const formato = new Intl.NumberFormat(idioma, { style: "unit", unit, unitDisplay: "short" });
      pedacos.push(formato.format(quantas));
    }
  }
  return pedacos.join(" ");
};

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Etapa} etapa - Uma etapa.
 * @returns {string} De quem o servidor recebeu a mensagem.
 */
const descreverOrigem = ({ caminho }, { de, ip }) => {
  if (de === null) {
    return ip === null ? caminho.deNinguem : preencher(caminho.deSemNome, { ip });
  }
  return ip === null
    ? preencher(caminho.deSemIp, { de: mostrarNome(de) })
    : preencher(caminho.de, { de: mostrarNome(de), ip });
};

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Analise} analise - A análise.
 * @returns {string} O que o traço cheio e o tracejado querem dizer, ou por que é tudo tracejado.
 */
const notaDoCaminho = ({ caminho }, { etapas, registros }) => {
  if (etapas.some(({ desdeORegistro }) => desdeORegistro)) {
    return caminho.nota;
  }
  return registros[0]?.servidor ? caminho.notaSemEtapa : caminho.notaSemServidor;
};

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Etapa[]} etapas - Todas as etapas, e não só as mostradas.
 * @returns {CaminhoVisivel["total"]} A espera total, com quantas etapas ficaram fora da conta.
 */
const montarTotal = (textos, etapas) => {
  const { total: rotulo, totalDesconhecido, totalSemUma, totalSemVarias } = textos.caminho;
  if (etapas.length < 2) {
    return null;
  }
  const { soma, deFora } = somarEsperas(etapas);
  if (soma === null) {
    return { rotulo, valor: totalDesconhecido };
  }
  const duracao = mostrarDuracao(textos, soma);
  if (deFora === 0) {
    return { rotulo, valor: duracao };
  }
  const valores = { duracao, total: contar(textos, deFora) };
  return { rotulo, valor: preencher(deFora === 1 ? totalSemUma : totalSemVarias, valores) };
};

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Etapa} etapa - Uma etapa.
 * @param {Intl.DateTimeFormat} formato - O formato dos horários.
 * @returns {EtapaVisivel} O que a página mostra dela.
 */
const montarEtapa = (textos, etapa, formato) => {
  const { caminho } = textos;
  const { por, instante, espera, semEspera, desdeORegistro } = etapa;
  const motivo = semEspera === null || semEspera === "primeira" ? null : caminho.motivo[semEspera];
  return {
    nome: por === null ? caminho.semNome : mostrarNome(por),
    de: descreverOrigem(textos, etapa),
    espera:
      espera !== null
        ? preencher(caminho.espera, { duracao: mostrarDuracao(textos, espera) })
        : motivo !== null
          ? caminho.esperaDesconhecida
          : null,
    horario: instante === null ? caminho.semHorario : formato.format(instante),
    motivo,
    cheia: desdeORegistro,
    soLeitor: desdeORegistro ? null : caminho.tracejada,
  };
};

/**
 * O cartão do caminho, do primeiro servidor ao último. Acima do teto ficam as etapas mais recentes,
 * as mais perto de quem recebeu.
 *
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Analise} analise - A análise.
 * @param {string | undefined} fuso - O fuso dos horários; sem ele, vale o do aparelho.
 * @returns {CaminhoVisivel} O cartão.
 */
const montarCaminho = (textos, analise, fuso) => {
  const { etapas } = analise;
  if (etapas.length === 0) {
    return { nota: textos.caminho.vazio, etapas: [], total: null };
  }
  const formato = formatoDeHorario(textos, "medium", fuso);
  return {
    nota: notaDoCaminho(textos, analise),
    etapas: etapas.slice(-MAXIMO_ETAPAS).map((etapa) => montarEtapa(textos, etapa, formato)),
    total: montarTotal(textos, etapas),
  };
};

// ---------------------------------------------------------------------------
// OUTROS REGISTROS E AVISOS
// ---------------------------------------------------------------------------

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Registro} registro - Um registro que não é o primeiro.
 * @returns {string} O que ele conta, quem o escreveu e por que não entra no resultado.
 */
const descreverOutro = (textos, registro) => {
  const { outros, trecho } = textos;
  const lidos = METODOS.flatMap((metodo) =>
    registro.metodos[metodo].map((resultado) => ({ metodo, resultado })),
  );
  if (lidos.length === 0) {
    return preencher(outros.registro, { frase: fraseSemMetodo(textos, registro) });
  }

  const itens = lidos.slice(0, MAXIMO_ASSINATURAS).map(({ metodo, resultado }) => {
    const { codigo, dominio } = resultado;
    const valores = {
      metodo: nomeDo(metodo),
      trecho: trecho[palavraDe(metodo, codigo)],
      cru: noCabecalho(metodo, resultado),
    };
    return dominio === null
      ? preencher(outros.semDominio, valores)
      : preencher(codigo === "pass" ? outros.passou : outros.naoPassou, {
          ...valores,
          dominio: mostrarNome(dominio),
        });
  });
  if (lidos.length > MAXIMO_ASSINATURAS) {
    itens.push(
      preencher(outros.mais, { total: contar(textos, lidos.length - MAXIMO_ASSINATURAS) }),
    );
  }
  return preencher(outros.registro, {
    frase: fraseRegistrou(textos, registro.servidor, juntar(textos, itens)),
  });
};

/**
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Analise} analise - A análise.
 * @returns {string[]} O que ficou de fora da leitura ou da tela.
 */
const montarAvisos = (textos, analise) => {
  const { avisos } = textos;
  const { registros, etapas, enderecos, linhasIgnoradas, corpoIgnorado } = analise;
  const outros = registros.length - 1;
  const assinaturas = assinaturasDe(registros[0]).length;
  return [
    ...(corpoIgnorado ? [avisos.corpo] : []),
    ...(linhasIgnoradas === 1 ? [avisos.linha] : []),
    ...(linhasIgnoradas > 1
      ? [preencher(avisos.linhas, { total: contar(textos, linhasIgnoradas) })]
      : []),
    ...(assinaturas > MAXIMO_ASSINATURAS
      ? [
          preencher(avisos.assinaturas, {
            maximo: MAXIMO_ASSINATURAS,
            total: contar(textos, assinaturas),
          }),
        ]
      : []),
    ...(outros > MAXIMO_OUTROS
      ? [preencher(avisos.outros, { maximo: MAXIMO_OUTROS, total: contar(textos, outros) })]
      : []),
    ...CAMPOS_DE_ENDERECO.filter(
      (campo) => enderecos[campo].enderecos.length > MAXIMO_ENDERECOS,
    ).map((campo) =>
      preencher(avisos.enderecos, {
        maximo: MAXIMO_ENDERECOS,
        total: contar(textos, enderecos[campo].enderecos.length),
        campo: NOME_DO_CAMPO[campo],
      }),
    ),
    ...(etapas.length > MAXIMO_ETAPAS
      ? [
          preencher(avisos.etapas, {
            maximo: MAXIMO_ETAPAS,
            total: contar(textos, etapas.length),
          }),
        ]
      : []),
  ];
};

// ---------------------------------------------------------------------------
// O QUE A PÁGINA MOSTRA
// ---------------------------------------------------------------------------

/**
 * Transforma a análise no que a página mostra.
 *
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {Analise} analise - O que `analisarCabecalho` devolveu.
 * @param {{ fuso?: string }} [opcoes={}] - O fuso dos horários, ex.: ``"UTC"``. Existe para os
 *   testes: a página não o passa, e vale o do aparelho.
 * @returns {CabecalhoVisivel} Textos e selos, prontos para desenhar.
 */
export const apresentarCabecalho = (textos, analise, { fuso } = {}) => {
  const [primeiro, ...demais] = analise.registros;
  const outros = demais.slice(0, MAXIMO_OUTROS);
  return {
    mensagem: montarMensagem(textos, analise, fuso),
    frase: montarFrase(textos, primeiro),
    sentido: montarSentido(textos, primeiro, outros),
    quemAfirma:
      primeiro === undefined
        ? null
        : conformeServidor(primeiro.servidor, textos.quemAfirma.comNome, textos.quemAfirma.semNome),
    registros: ORDEM_DOS_SELOS.map((metodo) => montarLinha(textos, metodo, primeiro, outros)),
    outros:
      outros.length === 0
        ? null
        : {
            titulo:
              demais.length === 1
                ? textos.outros.titulo
                : preencher(textos.outros.tituloVarios, { total: contar(textos, demais.length) }),
            itens: outros.map((registro) => descreverOutro(textos, registro)),
          },
    enderecos: CAMPOS_DE_ENDERECO.map((campo) => montarEndereco(textos, campo, analise.enderecos)),
    caminho: montarCaminho(textos, analise, fuso),
    avisos: montarAvisos(textos, analise),
  };
};

/**
 * O texto de uma recusa.
 *
 * @param {Textos} textos - O catálogo do idioma da página.
 * @param {RecusaCabecalho} recusa - O motivo e, no texto grande demais, quantos caracteres ele tem.
 * @returns {{ titulo: string | null, texto: string }} A frase; o título só existe quando a recusa
 *   ocupa o lugar do resultado.
 */
export const apresentarRecusa = (textos, { motivo, valor = 0 }) => {
  /** @type {{ titulo?: string, texto: string }} */
  const recusa = textos.recusa[motivo];
  const emMega = (/** @type {number} */ caracteres) =>
    // Para cima: um texto pouco maior que o limite não pode aparecer como "1 MB".
    contar(textos, Math.ceil((caracteres / LIMITE_CARACTERES) * 10) / 10);
  return {
    titulo: recusa.titulo ?? null,
    texto: preencher(recusa.texto, { tamanho: emMega(valor), limite: emMega(LIMITE_CARACTERES) }),
  };
};
