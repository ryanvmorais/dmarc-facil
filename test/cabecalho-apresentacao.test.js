/**
 * @file Testes da apresentação do cabeçalho: do texto colado à frase principal, aos selos, aos
 * endereços, ao caminho e aos avisos, nos dois idiomas (RF-05 a RF-08 da spec 009, ADR-6 a ADR-8 e
 * ADR-10 a ADR-13).
 *
 * Quase todos partem do texto do cabeçalho, e não de uma análise montada à mão: assim o teste pega
 * também o dado lido certo e mostrado no lugar errado. As frases esperadas estão por extenso.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

import { analisarCabecalho, LIMITE_CARACTERES, MOTIVOS } from "../public/js/cabecalho/analise.js";
import { apresentarCabecalho, apresentarRecusa } from "../public/js/cabecalho/apresentacao.js";
import { METODOS, RESULTADOS } from "../public/js/cabecalho/autenticacao.js";
import { autenticado, CENARIOS } from "./ajudas/cabecalhos.js";
import { catalogosCabecalho } from "./ajudas/textos.js";

/** @typedef {import("../public/js/cabecalho/autenticacao.js").Metodo} Metodo */

/** @type {Array<"pt" | "en">} */
const IDIOMAS = ["pt", "en"];

// Fixo, para o horário esperado não depender da máquina que roda o teste.
const FUSO = "America/Sao_Paulo";

/**
 * @param {string} texto - O texto colado.
 * @param {"pt" | "en"} [idioma="pt"] - O idioma da página.
 * @returns {import("../public/js/cabecalho/apresentacao.js").CabecalhoVisivel} O que a página
 *   mostra.
 */
const apresentar = (texto, idioma = "pt") => {
  const analise = analisarCabecalho(texto);
  assert.ok(analise.ok, "o texto foi recusado");
  return apresentarCabecalho(catalogosCabecalho[idioma], analise, { fuso: FUSO });
};

/**
 * @param {ReturnType<typeof apresentar>} visivel - O que a página mostra.
 * @param {string} metodo - O nome na tela.
 * @returns {import("../public/js/cabecalho/apresentacao.js").LinhaMetodo} A linha do método.
 */
const linha = (visivel, metodo) => {
  const achada = visivel.registros.find((registro) => registro.metodo === metodo);
  assert.ok(achada, `sem a linha de ${metodo}`);
  return achada;
};

// ---------------------------------------------------------------------------
// CENÁRIOS DO DESENHO DE REFERÊNCIA
// ---------------------------------------------------------------------------

/**
 * @param {string} metodo - O nome na tela.
 * @param {string} estado - O estado do selo.
 * @param {string} texto - A palavra do selo.
 * @param {string | null} valor - O domínio, ou quantas assinaturas.
 * @param {string} explicacao - O que quer dizer.
 * @param {string | null} noTexto - Como está no cabeçalho.
 * @param {string[]} [assinaturas] - Uma por assinatura.
 * @returns {object} A linha esperada.
 */
const esperada = (metodo, estado, texto, valor, explicacao, noTexto, assinaturas = []) => ({
  metodo,
  selo: { estado, texto },
  valor,
  explicacao,
  assinaturas,
  noTexto,
});

/**
 * @param {string} nome - Quem recebeu.
 * @param {string} de - De quem recebeu.
 * @param {string} horario - O horário, ou a falta dele.
 * @param {string | null} espera - A espera, ou que ela é desconhecida.
 * @param {boolean} cheia - Se o traço é cheio.
 * @param {string | null} [motivo=null] - Por que a espera é desconhecida.
 * @returns {object} A etapa esperada, em português.
 */
const etapa = (nome, de, horario, espera, cheia, motivo = null) => ({
  nome,
  de,
  espera,
  horario,
  motivo,
  cheia,
  soLeitor: cheia ? null : "Pode ter sido escrita por quem enviou.",
});

/**
 * @param {string} rotulo - O que o campo é.
 * @param {string} campo - O nome dele no texto.
 * @returns {(enderecos: string[], selo: object | null, explicacao: string) => object} Monta a linha
 *   esperada do campo, em português.
 */
const linhaDe = (rotulo, campo) => (enderecos, selo, explicacao) => ({
  rotulo,
  campo,
  nomeExibido: null,
  enderecos,
  selo,
  explicacao,
});
const daResposta = linhaDe("Para onde vai a sua resposta", "Reply-To");
const doRetorno = linhaDe("Para onde voltam os avisos de erro", "Return-Path");
const doRemetente = (
  /** @type {string | null} */ nomeExibido,
  /** @type {string} */ endereco,
  /** @type {string} */ explicacao,
) => ({
  ...linhaDe("Quem diz que enviou", "From")([endereco], null, explicacao),
  nomeExibido,
});

const NOTA_DO_TRACO =
  "Traço cheio: do servidor que registrou o resultado em diante. Tracejado: etapas anteriores, que podem ter sido escritas por quem enviou. Horários no fuso deste aparelho.";
const NOTA_SEM_SERVIDOR =
  "O texto não traz o nome de um servidor que tenha registrado o resultado. Todas as etapas podem ter sido escritas por quem enviou. Horários no fuso deste aparelho.";

const ESPERADOS = {
  pt: {
    resultado: {
      mensagem: "Mensagem: “Confirme o endereço de entrega”, de 12/12/2026, 09:14",
      frase: "`mx.example.org` registrou: SPF passou, DKIM passou, DMARC falhou",
      sentido:
        "O SPF e o DKIM passaram por `example.net`, e não pelo domínio que aparece no remetente, `example.com`.",
      quemAfirma:
        "Este resultado só vale se `mx.example.org` for o servidor do seu provedor de e-mail. Quem envia também consegue escrever um registro desses na mensagem.",
      registros: [
        esperada(
          "DMARC",
          "problema",
          "Falhou",
          "`example.com`",
          "Nem o SPF nem o DKIM passaram por um domínio que combine com o do remetente, `example.com`. Acontece com mensagem falsificada, mas também com envio mal configurado ou mensagem reencaminhada.",
          "No texto: `dmarc=fail`",
        ),
        esperada(
          "SPF",
          "ok",
          "Passou",
          "`example.net`",
          "O servidor que entregou a mensagem está autorizado a enviar em nome de `example.net`.",
          "No texto: `spf=pass`",
        ),
        esperada(
          "DKIM",
          "ok",
          "Passou",
          "`example.net`",
          "A assinatura de `example.net` confere: o que ela cobre não mudou no caminho.",
          "No texto: `dkim=pass`",
        ),
      ],
      outros: null,
      enderecos: [
        doRemetente(
          "Nome exibido: Loja Exemplo",
          "avisos@example.com",
          "O nome “Loja Exemplo” é livre: quem envia escreve o que quiser. Olhe o endereço.",
        ),
        daResposta(
          ["atendimento@example.net"],
          { relacao: "diferente", texto: "Domínio diferente" },
          "É outro domínio. É comum em newsletters e centrais de atendimento e, sozinho, não prova golpe. Antes de responder, confira esse endereço no site oficial da empresa.",
        ),
        doRetorno(
          ["retorno@example.net"],
          { relacao: "diferente", texto: "Domínio diferente" },
          "É outro domínio. É comum quando a empresa envia por um serviço de e-mail.",
        ),
      ],
      caminho: {
        nota: NOTA_DO_TRACO,
        etapas: [
          etapa(
            "smtp.example.net",
            "recebeu de `pc-loja.example.net` (192.0.2.44)",
            "12/12/2026, 09:14:05",
            null,
            false,
          ),
          etapa(
            "relay.example.net",
            "recebeu de `smtp.example.net` (198.51.100.23)",
            "12/12/2026, 09:16:47",
            "2 min 42 s depois",
            false,
          ),
          etapa(
            "mx.example.org",
            "recebeu de `relay.example.net` (203.0.113.8)",
            "12/12/2026, 09:16:49",
            "2 s depois",
            true,
          ),
        ],
        total: { rotulo: "Espera total:", valor: "2 min 44 s" },
      },
      avisos: [],
    },
    passou: {
      mensagem:
        "Mensagem: “Programação de dezembro da biblioteca: oficinas, clube de leitura”, de 10/12/2026, 18:02",
      frase: "`mx.example.com` registrou: SPF passou, DKIM passou, DMARC passou",
      sentido:
        "Isso confirma o domínio do remetente, `example.org`, e não que a mensagem seja confiável: qualquer pessoa pode registrar um domínio e passar nas três.",
      quemAfirma:
        "Este resultado só vale se `mx.example.com` for o servidor do seu provedor de e-mail. Quem envia também consegue escrever um registro desses na mensagem.",
      registros: [
        esperada(
          "DMARC",
          "ok",
          "Passou",
          "`example.org`",
          "O SPF ou o DKIM passou por um domínio que combina com o do remetente, `example.org`.",
          "No texto: `dmarc=pass`",
        ),
        esperada(
          "SPF",
          "ok",
          "Passou",
          "`retorno.example.org`",
          "O servidor que entregou a mensagem está autorizado a enviar em nome de `retorno.example.org`.",
          "No texto: `spf=pass`",
        ),
        esperada(
          "DKIM",
          "ok",
          "Passou",
          "2 assinaturas",
          "Basta uma assinatura que confira.",
          "No texto: `dkim=pass` e `dkim=fail`",
          [
            "`example.org` passou",
            "`envios-da-biblioteca-municipal-com-nome-comprido.example.net` falhou",
          ],
        ),
      ],
      outros: {
        titulo: "Outro registro no texto (1)",
        itens: [
          "`relay.example.net` registrou: SPF passou (`spf=pass`) por `example.org`. Pode ter sido escrito no caminho ou pelo próprio remetente, por isso não entra no resultado acima.",
        ],
      },
      enderecos: [
        doRemetente(
          "Nome exibido: Biblioteca Exemplo",
          "novidades@example.org",
          "O nome “Biblioteca Exemplo” é livre: quem envia escreve o que quiser. Olhe o endereço.",
        ),
        daResposta(
          ["contato@example.org"],
          { relacao: "mesmo", texto: "Mesmo domínio" },
          "É o mesmo domínio do remetente.",
        ),
        doRetorno(
          ["lista-dezembro-2026+voce=example.com@retorno.example.org"],
          { relacao: "subdominio", texto: "Subdomínio" },
          "`retorno.example.org` fica dentro de `example.org`, o domínio do remetente.",
        ),
      ],
      caminho: {
        nota: NOTA_DO_TRACO,
        etapas: [
          etapa(
            "smtp.example.org",
            "recebeu de `app.example.org` (192.0.2.10)",
            "10/12/2026, 18:02:11",
            null,
            false,
          ),
          etapa(
            "relay.example.net",
            "recebeu de `smtp.example.org` (192.0.2.25)",
            "Sem horário",
            "Espera desconhecida",
            false,
            "Este servidor não registrou o horário.",
          ),
          etapa(
            "mx.example.com",
            "recebeu de `relay.example.net` (2001:db8:85a3::8a2e:370:7334)",
            "10/12/2026, 18:01:58",
            "Espera desconhecida",
            true,
            "O horário é anterior ao de uma etapa de antes: o relógio de um dos servidores pode estar errado.",
          ),
          etapa(
            "caixa-07.example.com",
            "recebeu de `mx.example.com` (203.0.113.70)",
            "10/12/2026, 18:02:01",
            "3 s depois",
            true,
          ),
        ],
        total: {
          rotulo: "Espera total:",
          valor: "3 s, sem contar 2 etapas de espera desconhecida",
        },
      },
      avisos: [
        "O texto tinha o corpo da mensagem. Ele foi ignorado: só o cabeçalho foi lido.",
        "2 linhas não foram reconhecidas e ficaram de fora.",
      ],
    },
    semRegistro: {
      mensagem: "Mensagem: “Mensagem não entregue”",
      frase: "O texto colado não traz registro de SPF, DKIM nem DMARC",
      sentido:
        "Isso não quer dizer que eles falharam. Pode ser que só parte do cabeçalho tenha sido copiada ou que o provedor não registre o resultado.",
      quemAfirma: null,
      registros: ["DMARC", "SPF", "DKIM"].map((metodo) =>
        esperada(
          metodo,
          "nao-verificado",
          "Sem registro",
          null,
          "Não há registro deste resultado no texto colado.",
          null,
        ),
      ),
      outros: null,
      enderecos: [
        doRemetente(
          "Nome exibido: Mail Delivery",
          "mailer-daemon@example.org",
          "O nome “Mail Delivery” é livre: quem envia escreve o que quiser. Olhe o endereço.",
        ),
        daResposta(
          [],
          null,
          "O texto colado não traz este campo. Sem ele, a resposta vai para o endereço do remetente.",
        ),
        doRetorno(
          ["<>"],
          null,
          "Está vazio de propósito: é assim que os servidores marcam os avisos automáticos.",
        ),
      ],
      caminho: {
        nota: "O texto colado não traz o caminho da mensagem (nenhum campo `Received`).",
        etapas: [],
        total: null,
      },
      avisos: [],
    },
    incomum: {
      mensagem: "Mensagem: “Sua fatura de dezembro”, de 11/12/2026, 07:40",
      frase:
        "Um servidor que não se identificou registrou: SPF com falha leve e DKIM com resultado não reconhecido; DMARC sem registro",
      sentido: "Sem o nome do servidor, não dá para saber quem escreveu este resultado.",
      quemAfirma:
        "Este resultado só vale se foi escrito pelo seu provedor de e-mail, e o registro não traz o nome do servidor para conferir. Quem envia também consegue escrever um registro desses na mensagem.",
      registros: [
        esperada(
          "DMARC",
          "nao-verificado",
          "Sem registro",
          null,
          "Não há registro deste resultado no texto colado. Isso não quer dizer que ele falhou.",
          null,
        ),
        esperada(
          "SPF",
          "atencao",
          "Falha leve",
          "`example.com`",
          "`example.com` diz que esse servidor provavelmente não está autorizado a enviar em nome dele, mas não pede a recusa.",
          "No texto: `spf=softfail`",
        ),
        esperada(
          "DKIM",
          "nao-verificado",
          "Não reconhecido",
          "`example.com`",
          "O servidor escreveu `verified`, que não é um dos resultados previstos no padrão. Não conta como “passou”.",
          "No texto: `dkim=verified`",
        ),
      ],
      outros: null,
      enderecos: [
        doRemetente(
          "Nome exibido: Conta de Luz Exemplo",
          "fatura@example.com",
          "O nome “Conta de Luz Exemplo” é livre: quem envia escreve o que quiser. Olhe o endereço.",
        ),
        daResposta(
          [],
          null,
          "O campo aparece 2 vezes, e cada programa de e-mail pode usar um. Por isso não foi comparado.",
        ),
        doRetorno(
          ["fatura@example.com"],
          { relacao: "mesmo", texto: "Mesmo domínio" },
          "É o mesmo domínio do remetente.",
        ),
      ],
      caminho: {
        nota: NOTA_SEM_SERVIDOR,
        etapas: [
          etapa(
            "mx.example.org",
            "recebeu de 198.51.100.77, que não informou o nome",
            "11/12/2026, 07:40:12",
            null,
            false,
          ),
        ],
        total: null,
      },
      avisos: [],
    },
  },
  en: {
    resultado: {
      frase: "`mx.example.org` recorded: SPF passed, DKIM passed, DMARC failed",
      sentido:
        "SPF and DKIM passed for `example.net`, not for the domain shown as the sender, `example.com`.",
    },
    passou: {
      frase: "`mx.example.com` recorded: SPF passed, DKIM passed, DMARC passed",
      sentido:
        "This confirms the sender's domain, `example.org`, not that the message is trustworthy: anyone can register a domain and pass all three.",
    },
    semRegistro: {
      frase: "The pasted text has no record of SPF, DKIM or DMARC",
      sentido:
        "This does not mean they failed. Maybe only part of the header was copied, or the provider does not record the result.",
    },
    incomum: {
      frase:
        "A server that did not identify itself recorded: SPF with a soft fail and DKIM with an unrecognized result; DMARC not recorded",
      sentido: "Without the server name, there is no way to know who wrote this result.",
    },
  },
};

describe("cenários do desenho de referência", () => {
  for (const nome of /** @type {const} */ (["resultado", "passou", "semRegistro", "incomum"])) {
    it(`${nome}, em português: tudo o que a página mostra`, () => {
      assert.deepEqual(apresentar(CENARIOS[nome]), ESPERADOS.pt[nome]);
    });

    it(`${nome}, em inglês: a frase e o sentido`, () => {
      const { frase, sentido } = apresentar(CENARIOS[nome], "en");

      assert.deepEqual({ frase, sentido }, ESPERADOS.en[nome]);
    });

    it(`${nome}: os mesmos selos, etapas e relações nos dois idiomas`, () => {
      const [pt, en] = IDIOMAS.map((idioma) => {
        const { registros, caminho, enderecos } = apresentar(CENARIOS[nome], idioma);
        return [
          registros.map(({ metodo, selo }) => [metodo, selo.estado]),
          caminho.etapas.map((uma) => [uma.nome, uma.cheia, uma.motivo !== null]),
          enderecos.map((uma) => [uma.campo, uma.enderecos, uma.selo?.relacao]),
        ];
      });

      assert.deepEqual(pt, en);
    });
  }
});

// ---------------------------------------------------------------------------
// SELOS E EXPLICAÇÕES
// ---------------------------------------------------------------------------

describe("selo de cada resultado", () => {
  /** @type {Array<[string, string, string, string]>} Resultado, estado, palavra e trecho da frase. */
  const tabela = [
    ["pass", "ok", "Passou", "passou"],
    ["fail", "problema", "Falhou", "falhou"],
    ["softfail", "atencao", "Falha leve", "com falha leve"],
    ["policy", "atencao", "Regra local", "com regra local"],
    ["temperror", "atencao", "Erro", "com erro"],
    ["permerror", "atencao", "Erro", "com erro"],
    ["neutral", "nao-verificado", "Neutro", "neutro"],
    ["none", "nao-verificado", "Não usado", "não usado"],
    ["inventado", "nao-verificado", "Não reconhecido", "com resultado não reconhecido"],
  ];

  for (const [cru, estado, texto, trecho] of tabela) {
    it(`${cru}: ${texto}`, () => {
      const visivel = apresentar(autenticado(`mx.test; spf=${cru}`));

      assert.deepEqual(linha(visivel, "SPF").selo, { estado, texto });
      assert.equal(
        visivel.frase,
        `\`mx.test\` registrou: SPF ${trecho}; DKIM e DMARC sem registro`,
      );
    });
  }
});

describe("`dmarc=none`, que o servidor pode anotar com o registro publicado", () => {
  // O formato de um e-mail interno do Microsoft 365: sem SPF, sem assinatura e com `dmarc=none`.
  const interno =
    "mx.test; dkim=none (message not signed) header.d=none; dmarc=none action=none header.from=de.test";

  /** @type {Array<["pt" | "en", string, string, string, string, string, string]>} */
  const casos = [
    [
      "pt",
      "Não encontrado",
      "`mx.test` registrou: DKIM não usado e DMARC não encontrado; SPF sem registro",
      "O servidor anotou que não encontrou um registro DMARC para `de.test`. Em e-mail interno de empresa, isso pode aparecer mesmo com o registro publicado: confira em “Verificar domínio”.",
      "O servidor anotou que não encontrou um registro DMARC para o domínio do remetente. Em e-mail interno de empresa, isso pode aparecer mesmo com o registro publicado: confira em “Verificar domínio”.",
      "DMARC não encontrado (`dmarc=none`) para `de.test`",
      "index.html",
    ],
    [
      "en",
      "Not found",
      "`mx.test` recorded: DKIM not used and DMARC not found; SPF not recorded",
      "The server noted that it found no DMARC record for `de.test`. In a company's internal email, this can appear even when the record is published: check it in “Check a domain”.",
      "The server noted that it found no DMARC record for the sender's domain. In a company's internal email, this can appear even when the record is published: check it in “Check a domain”.",
      "DMARC not found (`dmarc=none`) for `de.test`",
      "en/index.html",
    ],
  ];

  for (const [idioma, selo, frase, comDominio, semDominio, outro, arquivo] of casos) {
    it(`${idioma}: o selo, a frase e a explicação contam a anotação do servidor`, () => {
      const visivel = apresentar(autenticado(interno), idioma);
      const dmarc = linha(visivel, "DMARC");

      assert.deepEqual(dmarc.selo, { estado: "nao-verificado", texto: selo });
      assert.equal(visivel.frase, frase);
      assert.equal(dmarc.explicacao, comDominio);
      assert.equal(
        linha(apresentar(autenticado("mx.test; dmarc=none"), idioma), "DMARC").explicacao,
        semDominio,
      );
    });

    it(`${idioma}: em outro registro, o trecho é o mesmo`, () => {
      const { outros } = apresentar(autenticado("mx.test; spf=pass", interno), idioma);

      assert.ok(outros?.itens[0]?.includes(outro), outros?.itens[0]);
    });

    it(`${idioma}: a aba citada tem o nome que está na página`, async () => {
      const html = await readFile(new URL(`../public/${arquivo}`, import.meta.url), "utf8");
      const aba = /<nav class="ferramentas"[\s\S]*?aria-current="page">([^<]+)<\/a>/.exec(
        html,
      )?.[1];

      assert.ok(aba, "a página não tem a aba atual");
      assert.ok(comDominio.endsWith(`“${aba}”.`), aba);
    });
  }
});

describe("explicação de cada resultado", () => {
  for (const idioma of IDIOMAS) {
    for (const metodo of METODOS) {
      for (const codigo of [...RESULTADOS[metodo], "inventado"]) {
        it(`${idioma}, ${metodo}=${codigo}: com e sem o domínio, sem marcador sobrando`, () => {
          const propriedade = { spf: "smtp.mailfrom", dkim: "header.d", dmarc: "header.from" };
          const com = `mx.test; ${metodo}=${codigo} ${propriedade[metodo]}=citado.test`;
          const sem = `mx.test; ${metodo}=${codigo}`;
          const entrada =
            catalogosCabecalho[idioma].explicacao[metodo][
              codigo === "inventado" ? "desconhecido" : codigo
            ];
          const explicacoes = [com, sem].map(
            (valor) =>
              linha(apresentar(autenticado(valor), idioma), metodo.toUpperCase()).explicacao,
          );

          // Quem cita o domínio tem outra frase para quando ele falta; quem não cita usa a mesma.
          const citaDominio = entrada?.texto.includes("{dominio}") ?? false;
          assert.equal(explicacoes[0]?.includes("`citado.test`"), citaDominio);
          assert.equal(entrada?.semDominio !== undefined, citaDominio);
          assert.equal(explicacoes[0] === explicacoes[1], !citaDominio);
          for (const explicacao of explicacoes) {
            assert.doesNotMatch(explicacao, /[{}]|``|undefined/);
          }
        });
      }
    }
  }
});

// ---------------------------------------------------------------------------
// FRASE E SENTIDO
// ---------------------------------------------------------------------------

describe("a frase principal", () => {
  /** @type {Array<[string, string, string, string]>} Rótulo, valor, frase em pt e em en. */
  const casos = [
    [
      "um método só",
      "mx.test; dmarc=pass",
      "`mx.test` registrou: DMARC passou; SPF e DKIM sem registro",
      "`mx.test` recorded: DMARC passed; SPF and DKIM not recorded",
    ],
    [
      "nada verificado",
      "mx.test; none",
      "`mx.test` registrou que não fez nenhuma verificação",
      "`mx.test` recorded that it did no checks",
    ],
    [
      "nada verificado, sem nome",
      "none",
      "Um servidor que não se identificou registrou que não fez nenhuma verificação",
      "A server that did not identify itself recorded that it did no checks",
    ],
    [
      "só método que a página não mostra",
      "mx.test; auth=pass",
      "`mx.test` não registrou SPF, DKIM nem DMARC",
      "`mx.test` did not record SPF, DKIM or DMARC",
    ],
    [
      "só método que a página não mostra, sem nome",
      "auth=pass",
      "Um servidor que não se identificou não registrou SPF, DKIM nem DMARC",
      "A server that did not identify itself did not record SPF, DKIM or DMARC",
    ],
  ];

  for (const [rotulo, valor, pt, en] of casos) {
    it(rotulo, () => {
      assert.equal(apresentar(autenticado(valor)).frase, pt);
      assert.equal(apresentar(autenticado(valor), "en").frase, en);
    });
  }
});

describe("o sentido", () => {
  const { sentido: frases } = catalogosCabecalho.pt;
  const FALHOU = "dmarc=fail header.from=de.test";

  /** @type {Array<[string, string, string | null]>} Rótulo, valor e a linha esperada. */
  const casos = [
    ["nada verificado", "mx.test; none", frases.nadaVerificado],
    ["nenhum dos três", "mx.test; auth=pass", frases.semRegistro],
    [
      "os três passaram, sem o domínio",
      "mx.test; spf=pass; dkim=pass; dmarc=pass",
      frases.passaramSemDominio,
    ],
    [
      "os três passaram vence a falta do nome",
      "spf=pass; dkim=pass; dmarc=pass",
      frases.passaramSemDominio,
    ],
    ["só dois passaram", "mx.test; spf=pass; dmarc=pass", null],
    [
      "SPF passou por outro domínio",
      `mx.test; ${FALHOU}; spf=pass smtp.mailfrom=outro.test; dkim=fail header.d=x.test`,
      "O SPF passou por `outro.test`, e não pelo domínio que aparece no remetente, `de.test`.",
    ],
    [
      "DKIM passou por outro domínio",
      `mx.test; ${FALHOU}; spf=fail smtp.mailfrom=x.test; dkim=pass header.d=outro.test`,
      "O DKIM passou por `outro.test`, e não pelo domínio que aparece no remetente, `de.test`.",
    ],
    [
      "cada um por um domínio",
      `mx.test; ${FALHOU}; spf=pass smtp.mailfrom=a.test; dkim=pass header.d=b.test`,
      "O SPF passou por `a.test` e o DKIM por `b.test`, e não pelo domínio que aparece no remetente, `de.test`.",
    ],
    [
      "os dois pelo mesmo, em caixas diferentes",
      `mx.test; ${FALHOU}; spf=pass smtp.mailfrom=A.test; dkim=pass header.d=a.TEST`,
      "O SPF e o DKIM passaram por `A.test`, e não pelo domínio que aparece no remetente, `de.test`.",
    ],
    [
      "outro domínio vence a falta do nome",
      `${FALHOU}; spf=pass smtp.mailfrom=a.test`,
      "O SPF passou por `a.test`, e não pelo domínio que aparece no remetente, `de.test`.",
    ],
    [
      "SPF passou pelo do remetente, em outra caixa",
      `mx.test; ${FALHOU}; spf=pass smtp.mailfrom=DE.test`,
      null,
    ],
    [
      "uma assinatura é do remetente",
      `mx.test; ${FALHOU}; dkim=pass header.d=a.test; dkim=pass header.d=de.test`,
      null,
    ],
    [
      "uma assinatura não diz de quem é",
      `mx.test; ${FALHOU}; dkim=pass header.d=a.test; dkim=pass`,
      null,
    ],
    ["o DMARC não diz o domínio", "mx.test; dmarc=fail; spf=pass smtp.mailfrom=a.test", null],
    [
      "o DMARC não falhou",
      "mx.test; dmarc=none header.from=de.test; spf=pass smtp.mailfrom=a.test",
      null,
    ],
    ["nenhum passou", `mx.test; ${FALHOU}; spf=fail smtp.mailfrom=a.test; dkim=none`, null],
    ["sem nome", "spf=pass smtp.mailfrom=a.test", frases.semNome],
  ];

  for (const [rotulo, valor, sentido] of casos) {
    it(rotulo, () => {
      assert.equal(apresentar(autenticado(valor)).sentido, sentido);
    });
  }
});

// ---------------------------------------------------------------------------
// ASSINATURAS
// ---------------------------------------------------------------------------

describe("mais de uma assinatura DKIM", () => {
  it("nenhuma passou: o selo é o mais cauteloso, e a explicação vale para todas", () => {
    const visivel = apresentar(autenticado("mx.test; dkim=neutral header.d=a.test; dkim=fail"));

    assert.deepEqual(
      linha(visivel, "DKIM"),
      esperada(
        "DKIM",
        "problema",
        "Falhou",
        "2 assinaturas",
        "Nenhuma das assinaturas passou na verificação.",
        "No texto: `dkim=neutral` e `dkim=fail`",
        ["`a.test` neutro", "Domínio não informado: falhou"],
      ),
    );
  });

  it("a que passou vem na frente, e o resultado repetido aparece uma vez", () => {
    const { assinaturas, noTexto } = linha(
      apresentar(
        autenticado(
          "mx.test; dkim=fail header.d=a.test; dkim=pass header.d=b.test; dkim=fail header.d=c.test",
        ),
      ),
      "DKIM",
    );

    assert.deepEqual(assinaturas, ["`b.test` passou", "`a.test` falhou", "`c.test` falhou"]);
    assert.equal(noTexto, "No texto: `dkim=pass` e `dkim=fail`");
  });

  it("`none` não conta como assinatura", () => {
    const visivel = apresentar(autenticado("mx.test; dkim=none; dkim=none"));

    assert.deepEqual(
      linha(visivel, "DKIM"),
      esperada(
        "DKIM",
        "nao-verificado",
        "Não usado",
        null,
        "A mensagem não estava assinada.",
        "No texto: `dkim=none`",
      ),
    );
  });
});

// ---------------------------------------------------------------------------
// OUTROS REGISTROS
// ---------------------------------------------------------------------------

describe("registro que não fecha aspas ou parênteses", () => {
  // Quem envia escolhe a parte local do endereço, e um provedor pode repeti-la num comentário sem
  // escapar o parêntese: o resto do registro, com a falha, sumiria sem explicação.
  const cortado =
    'mx.test; spf=pass (domain of "a("@m.test) smtp.mailfrom=m.test; dmarc=fail header.from=d.test';

  it("o que falta é dito como não lido, e não como sem registro", () => {
    const visivel = apresentar(autenticado(cortado, "x.test; dmarc=pass"));
    const { incompleto } = catalogosCabecalho.pt.ausente;

    assert.equal(visivel.sentido, catalogosCabecalho.pt.sentido.incompleto);
    assert.equal(linha(visivel, "DMARC").explicacao, incompleto);
    assert.equal(linha(visivel, "DKIM").explicacao, incompleto);
    assert.equal(linha(visivel, "SPF").selo.estado, "ok");
  });

  it("vale também quando só sobrou o `none`", () => {
    assert.equal(
      apresentar(autenticado("mx.test; none (a; dmarc=fail")).sentido,
      catalogosCabecalho.pt.sentido.incompleto,
    );
  });

  it("com os três lidos antes do corte, não há o que avisar", () => {
    const { sentido } = apresentar(autenticado("mx.test; spf=none; dkim=none; dmarc=none (a"));

    assert.equal(sentido, null);
  });
});

describe("os outros registros", () => {
  const CAUDA =
    " Pode ter sido escrito no caminho ou pelo próprio remetente, por isso não entra no resultado acima.";

  it("um `dmarc=pass` no segundo registro não vira selo: a explicação aponta para ele", () => {
    const visivel = apresentar(
      autenticado("mx.test; spf=fail", "mx.test; dmarc=pass header.from=example.com"),
    );

    assert.deepEqual(
      linha(visivel, "DMARC"),
      esperada(
        "DMARC",
        "nao-verificado",
        "Sem registro",
        null,
        "O primeiro registro não traz este resultado. Outro, escrito por `mx.test`, traz: veja em “Outros registros”.",
        null,
      ),
    );
    assert.equal(visivel.frase, "`mx.test` registrou: SPF falhou; DKIM e DMARC sem registro");
    assert.deepEqual(visivel.outros?.itens, [
      `\`mx.test\` registrou: DMARC passou (\`dmarc=pass\`) por \`example.com\`.${CAUDA}`,
    ]);
  });

  it("o primeiro sem nenhum dos três: o sentido aponta para o outro", () => {
    const sentido = (/** @type {string[]} */ ...valores) =>
      apresentar(autenticado("bimi.test; bimi=skipped", ...valores)).sentido;
    const { emOutro, semRegistro } = catalogosCabecalho.pt.sentido;

    assert.equal(sentido("um.test; auth=pass", "dois.test; dmarc=pass"), emOutro);
    assert.equal(sentido("um.test; auth=pass"), semRegistro);
  });

  it("o outro que não se identificou também é apontado", () => {
    const visivel = apresentar(autenticado("mx.test; none", "dkim=pass"));

    assert.equal(
      linha(visivel, "DKIM").explicacao,
      "O primeiro registro não traz este resultado. Outro, de um servidor que não se identificou, traz: veja em “Outros registros”.",
    );
    assert.equal(
      linha(visivel, "SPF").explicacao,
      "Não há registro deste resultado no texto colado.",
    );
  });

  it("cada um com quem o escreveu e todos os resultados, com e sem domínio", () => {
    const { outros } = apresentar(
      autenticado(
        "mx.test; spf=pass",
        "um.test; dkim=pass header.d=a.test; dkim=fail header.d=b.test; spf=softfail",
        "dois.test; none",
        "auth=pass",
      ),
    );

    assert.deepEqual(outros, {
      titulo: "Outros registros no texto (3)",
      itens: [
        `\`um.test\` registrou: SPF com falha leve (\`spf=softfail\`), DKIM passou (\`dkim=pass\`) por \`a.test\` e DKIM falhou (\`dkim=fail\`) para \`b.test\`.${CAUDA}`,
        `\`dois.test\` registrou que não fez nenhuma verificação.${CAUDA}`,
        `Um servidor que não se identificou não registrou SPF, DKIM nem DMARC.${CAUDA}`,
      ],
    });
  });
});

// ---------------------------------------------------------------------------
// CAMINHO DA MENSAGEM
// ---------------------------------------------------------------------------

describe("a linha da mensagem", () => {
  const mensagemDe = (/** @type {string} */ campos, /** @type {"pt" | "en"} */ idioma = "pt") =>
    // O espaço antes de AM e PM muda com a versão do Intl.
    apresentar(`From: x\n${campos}`, idioma).mensagem?.replace(/\s/g, " ");
  const DATA = "Date: Sat, 12 Dec 2026 12:14:03 +0000";

  it("com o assunto e a data, só um deles ou nenhum", () => {
    assert.equal(mensagemDe(`Subject: oi\n${DATA}`), "Mensagem: “oi”, de 12/12/2026, 09:14");
    assert.equal(mensagemDe("Subject: oi"), "Mensagem: “oi”");
    assert.equal(mensagemDe(DATA), "Mensagem de 12/12/2026, 09:14");
    assert.equal(apresentar("From: x").mensagem, null);
  });

  it("em inglês, com a data sem dúvida entre dia e mês", () => {
    assert.equal(
      mensagemDe(`Subject: oi\n${DATA}`, "en"),
      "Message: “oi”, dated Dec 12, 2026, 9:14 AM",
    );
    assert.equal(mensagemDe("Subject: oi", "en"), "Message: “oi”");
    assert.equal(mensagemDe(DATA, "en"), "Message dated Dec 12, 2026, 9:14 AM");
  });
});

describe("os endereços do remetente", () => {
  /**
   * @param {string} texto - Os campos.
   * @param {"pt" | "en"} [idioma="pt"] - O idioma da página.
   * @returns {import("../public/js/cabecalho/apresentacao.js").LinhaEndereco[]} As três linhas.
   */
  const linhasDe = (texto, idioma = "pt") => apresentar(texto, idioma).enderecos;

  it("em inglês, o cartão inteiro", () => {
    assert.deepEqual(linhasDe(CENARIOS.passou, "en"), [
      {
        rotulo: "Who says they sent it",
        campo: "From",
        nomeExibido: "Display name: Biblioteca Exemplo",
        enderecos: ["novidades@example.org"],
        selo: null,
        explicacao:
          "The name “Biblioteca Exemplo” is free text: the sender can write anything. Look at the address.",
      },
      {
        rotulo: "Where your reply goes",
        campo: "Reply-To",
        nomeExibido: null,
        enderecos: ["contato@example.org"],
        selo: { relacao: "mesmo", texto: "Same domain" },
        explicacao: "It is the same domain as the sender's.",
      },
      {
        rotulo: "Where error notices are returned",
        campo: "Return-Path",
        nomeExibido: null,
        enderecos: ["lista-dezembro-2026+voce=example.com@retorno.example.org"],
        selo: { relacao: "subdominio", texto: "Subdomain" },
        explicacao: "`retorno.example.org` is inside `example.org`, the sender's domain.",
      },
    ]);
    assert.deepEqual(
      linhasDe(CENARIOS.resultado, "en").map(({ explicacao }) => explicacao),
      [
        "The name “Loja Exemplo” is free text: the sender can write anything. Look at the address.",
        "It is another domain. This is common with newsletters and support desks and, on its own, does not prove a scam. Before you reply, check this address on the company's official website.",
        "It is another domain. This is common when the company sends through an email service.",
      ],
    );
  });

  it("remetente sem nome", () => {
    assert.deepEqual(
      linhasDe("From: a@example.com")[0],
      doRemetente(
        null,
        "a@example.com",
        "O campo traz só o endereço, sem um nome. Ele também é escrito por quem envia: é o DMARC que confere o domínio.",
      ),
    );
  });

  it("os três campos ausentes, cada um com a sua explicação", () => {
    assert.deepEqual(
      linhasDe("Received: by a.test").map(({ enderecos, selo, explicacao }) => [
        enderecos,
        selo,
        explicacao,
      ]),
      [
        [
          [],
          null,
          "O texto colado não traz este campo. Toda mensagem tem um: pode ser que só parte do cabeçalho tenha sido copiada.",
        ],
        [
          [],
          null,
          "O texto colado não traz este campo. Sem ele, a resposta vai para o endereço do remetente.",
        ],
        [
          [],
          null,
          "O texto colado não traz este campo. Quem costuma escrevê-lo é o servidor que entrega a mensagem na caixa de entrada.",
        ],
      ],
    );
  });

  it("vários endereços e nenhum que se leia", () => {
    const [from, replyTo, returnPath] = linhasDe(
      "From: a@example.com\nReply-To: a@example.com, b@example.net\nReturn-Path: x",
    );

    assert.equal(from?.enderecos.length, 1);
    assert.deepEqual(
      replyTo,
      daResposta(
        ["a@example.com", "b@example.net"],
        null,
        "O campo traz 2 endereços. Por isso não foi comparado.",
      ),
    );
    assert.deepEqual(
      returnPath,
      doRetorno(
        [],
        null,
        "Não foi possível ler um endereço neste campo. Por isso não foi comparado.",
      ),
    );
  });

  it("subdomínio: a frase diz qual fica dentro de qual, com os nomes como foram comparados", () => {
    const [, replyTo, returnPath] = linhasDe(
      "From: a@News.Example.com\nReply-To: a@example.com\nReturn-Path: <a@x.news.example.com>",
    );

    assert.deepEqual(replyTo?.selo, { relacao: "subdominio", texto: "Subdomínio" });
    assert.equal(
      replyTo?.explicacao,
      "`news.example.com`, o domínio do remetente, fica dentro de `example.com`.",
    );
    assert.deepEqual(returnPath?.selo, { relacao: "subdominio", texto: "Subdomínio" });
    assert.equal(
      returnPath?.explicacao,
      "`x.news.example.com` fica dentro de `news.example.com`, o domínio do remetente.",
    );
  });

  it("sem comparação: por causa do próprio domínio ou por causa do remetente", () => {
    const DO_DOMINIO =
      "O que vem depois do `@` não é um nome de domínio válido. Por isso não foi comparado.";
    const DO_REMETENTE =
      "Não foi comparado: falta no `From` um endereço só, com um nome de domínio válido.";
    const explicacoes = (/** @type {string} */ from) =>
      linhasDe(`${from}Reply-To: a@example.com\nReturn-Path: <a@[192.0.2.1]>`)
        .slice(1)
        .map(({ selo, explicacao }) => [selo, explicacao]);

    assert.deepEqual(explicacoes("From: a@example.com\n")[1], [null, DO_DOMINIO]);
    for (const from of [
      "",
      "From: x\n",
      "From: a@example.com, b@example.com\n",
      "From: a@[192.0.2.1]\n",
    ]) {
      assert.deepEqual(explicacoes(from), [
        [null, DO_REMETENTE],
        [null, DO_DOMINIO],
      ]);
    }
  });
});

describe("o caminho da mensagem", () => {
  /**
   * @param {"pt" | "en"} idioma - O idioma da página.
   * @param {...string} valores - Os `Received`, da primeira etapa à última.
   * @returns {import("../public/js/cabecalho/apresentacao.js").CaminhoVisivel} O cartão.
   */
  const caminhoDe = (idioma, ...valores) =>
    apresentar(
      valores
        .map((valor) => `Received: ${valor}`)
        .reverse()
        .join("\n"),
      idioma,
    ).caminho;

  it("em inglês, com a data por extenso e sem dúvida entre dia e mês", () => {
    const { caminho } = apresentar(CENARIOS.passou, "en");

    assert.deepEqual(
      caminho.etapas.map(({ de, espera, horario, motivo, soLeitor }) => [
        de,
        espera,
        // O espaço antes de AM e PM muda com a versão do Intl.
        horario.replace(/\s/g, " "),
        motivo,
        soLeitor,
      ]),
      [
        [
          "received from `app.example.org` (192.0.2.10)",
          null,
          "Dec 10, 2026, 6:02:11 PM",
          null,
          "May have been written by the sender.",
        ],
        [
          "received from `smtp.example.org` (192.0.2.25)",
          "Unknown wait",
          "No time",
          "This server did not record the time.",
          "May have been written by the sender.",
        ],
        [
          "received from `relay.example.net` (2001:db8:85a3::8a2e:370:7334)",
          "Unknown wait",
          "Dec 10, 2026, 6:01:58 PM",
          "The time is earlier than that of a previous step: the clock of one of the servers may be wrong.",
          null,
        ],
        [
          "received from `mx.example.com` (203.0.113.70)",
          "3 sec later",
          "Dec 10, 2026, 6:02:01 PM",
          null,
          null,
        ],
      ],
    );
    assert.equal(
      caminho.nota,
      "Solid line: from the server that recorded the result onward. Dashed: earlier steps, which may have been written by the sender. Times are in this device's time zone.",
    );
    assert.deepEqual(caminho.total, {
      rotulo: "Total wait:",
      valor: "3 sec, not counting 2 steps with an unknown wait",
    });
  });

  it("sem o fuso, vale o do aparelho", () => {
    const analise = analisarCabecalho("Received: by b.test; 12 Dec 2026 12:00:00 +0000");
    assert.ok(analise.ok);
    const anterior = process.env.TZ;
    try {
      const horarios = ["UTC", "Asia/Tokyo"].map((fuso) => {
        process.env.TZ = fuso;
        return apresentarCabecalho(catalogosCabecalho.pt, analise).caminho.etapas[0]?.horario;
      });

      assert.deepEqual(horarios, ["12/12/2026, 12:00:00", "12/12/2026, 21:00:00"]);
    } finally {
      if (anterior === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = anterior;
      }
    }
  });

  it("de quem recebeu: com e sem nome, com e sem IP", () => {
    const casos = [
      ["from a.test (192.0.2.1) by b.test", "recebeu de `a.test` (192.0.2.1)"],
      ["from a.test by b.test", "recebeu de `a.test`"],
      ["from [192.0.2.1] by b.test", "recebeu de 192.0.2.1, que não informou o nome"],
      ["by b.test", "não diz de quem recebeu"],
    ];
    assert.deepEqual(
      caminhoDe("pt", ...casos.map(([valor = ""]) => valor)).etapas.map(({ de }) => de),
      casos.map(([, frase]) => frase),
    );
  });

  it("quem recebeu não se identificou", () => {
    assert.equal(caminhoDe("pt", "from a.test").etapas[0]?.nome, "Servidor não identificado");
  });

  it("a nota de quando nenhuma etapa é do servidor que registrou o resultado", () => {
    const nota = (/** @type {string} */ registro) =>
      apresentar(`${registro}Received: by b.test`).caminho.nota;

    assert.equal(
      nota("Authentication-Results: mx.test; spf=pass\n"),
      "Nenhuma etapa traz o nome do servidor que registrou o resultado. Todas podem ter sido escritas por quem enviou. Horários no fuso deste aparelho.",
    );
    // Sem o nome do servidor e sem registro nenhum.
    assert.equal(nota("Authentication-Results: spf=pass\n"), NOTA_SEM_SERVIDOR);
    assert.equal(nota(""), NOTA_SEM_SERVIDOR);
  });

  it("a etapa depois de uma sem horário, e a de horário ilegível", () => {
    const { etapas, total } = caminhoDe(
      "pt",
      "by a.test; 12 Dec 2026 12:00:00 +0000",
      "by b.test; ontem",
      "by c.test; 12 Dec 2026 12:00:05 +0000",
    );

    assert.deepEqual(
      etapas.map(({ espera, horario, motivo }) => [espera, horario, motivo]),
      [
        [null, "12/12/2026, 09:00:00", null],
        [
          "Espera desconhecida",
          "Sem horário",
          "Não foi possível ler o horário que este servidor registrou.",
        ],
        ["Espera desconhecida", "12/12/2026, 09:00:05", "A etapa anterior está sem horário."],
      ],
    );
    assert.equal(total?.valor, "desconhecida");
  });

  it("o total com uma etapa de fora", () => {
    const valores = [
      "by a.test; 12 Dec 2026 12:00:00 +0000",
      "by b.test; 12 Dec 2026 12:00:05 +0000",
      "by c.test",
    ];

    assert.equal(
      caminhoDe("pt", ...valores).total?.valor,
      "5 s, sem contar 1 etapa de espera desconhecida",
    );
    assert.equal(
      caminhoDe("en", ...valores).total?.valor,
      "5 sec, not counting 1 step with an unknown wait",
    );
  });

  // Rótulo, o segundo horário (o primeiro é 10/12, às 12:00:00) e a espera em cada idioma.
  for (const [rotulo, segundo, pt, en] of [
    ["no mesmo segundo", "10 Dec 2026 12:00:00", "menos de 1 s", "less than 1 sec"],
    ["só segundos", "10 Dec 2026 12:00:59", "59 s", "59 sec"],
    ["minuto exato", "10 Dec 2026 12:01:00", "1 min", "1 min"],
    ["minutos e segundos", "10 Dec 2026 12:59:59", "59 min 59 s", "59 min 59 sec"],
    ["hora, sem os segundos", "10 Dec 2026 13:02:03", "1 h 2 min", "1 hr 2 min"],
    ["hora sem minutos", "10 Dec 2026 13:00:03", "1 h", "1 hr"],
    ["um dia", "11 Dec 2026 12:00:00", "1 dia", "1 day"],
    ["dias e horas", "12 Dec 2026 15:30:00", "2 dias 3 h", "2 days 3 hr"],
  ]) {
    it(`duração: ${rotulo}`, () => {
      const valores = ["by a.test; 10 Dec 2026 12:00:00 +0000", `by b.test; ${segundo} +0000`];

      assert.equal(caminhoDe("pt", ...valores).etapas[1]?.espera, `${pt} depois`);
      assert.equal(caminhoDe("pt", ...valores).total?.valor, pt);
      assert.equal(caminhoDe("en", ...valores).etapas[1]?.espera, `${en} later`);
    });
  }

  it("100 etapas: as mais recentes, com o aviso e o total de todas", () => {
    const com = (/** @type {number} */ quantas) =>
      apresentar(
        Array.from(
          { length: quantas },
          (_, i) =>
            `Received: by s${quantas - i}.test; ${new Date(Date.UTC(2026, 11, 12, 0, 0, quantas - i)).toUTCString()}`,
        ).join("\n"),
      );

    assert.equal(com(100).caminho.etapas.length, 100);
    assert.equal(com(100).caminho.etapas[0]?.nome, "s1.test");
    assert.deepEqual(com(100).avisos, []);

    const { caminho, avisos } = com(1501);
    assert.equal(caminho.etapas.length, 100);
    assert.equal(caminho.etapas[0]?.nome, "s1402.test");
    assert.equal(caminho.etapas.at(-1)?.nome, "s1501.test");
    assert.equal(caminho.total?.valor, "25 min");
    assert.deepEqual(avisos, ["Mostrando as 100 etapas mais recentes, de 1.501."]);
    assert.deepEqual(com(101).avisos, ["Mostrando as 100 etapas mais recentes, de 101."]);
  });
});

// ---------------------------------------------------------------------------
// LIMITES E TEXTO DE TERCEIROS
// ---------------------------------------------------------------------------

describe("tetos do que é mostrado", () => {
  /**
   * @param {number} quantos - Quantos itens.
   * @param {(indice: number) => string} item - O texto de cada um.
   * @returns {string[]} Os itens.
   */
  const varios = (quantos, item) =>
    Array.from({ length: quantos }, (_, indice) => item(indice + 1));

  it("20 outros registros: no teto não há aviso, um acima avisa", () => {
    const com = (/** @type {number} */ quantos) =>
      apresentar(
        autenticado("mx.test; spf=pass", ...varios(quantos, (n) => `s${n}.test; spf=pass`)),
      );

    assert.equal(com(20).outros?.itens.length, 20);
    assert.deepEqual(com(20).avisos, []);
    assert.equal(com(21).outros?.itens.length, 20);
    assert.equal(com(21).outros?.titulo, "Outros registros no texto (21)");
    assert.deepEqual(com(21).avisos, ["Mostrando 20 dos 21 outros registros."]);
  });

  it("um registro acima do teto não é apontado: a página não o mostra", () => {
    const visivel = apresentar(
      autenticado(
        "mx.test; spf=pass",
        ...varios(20, () => "x.test; spf=pass"),
        "y.test; dmarc=pass",
      ),
    );

    assert.equal(
      linha(visivel, "DMARC").explicacao,
      "Não há registro deste resultado no texto colado. Isso não quer dizer que ele falhou.",
    );
  });

  it("20 assinaturas: a que passou continua na lista, mesmo sendo a última do texto", () => {
    const com = (/** @type {number} */ quantas) =>
      apresentar(
        autenticado(
          `mx.test; ${varios(quantas, (n) => `dkim=${n === quantas ? "pass" : "fail"} header.d=d${n}.test`).join("; ")}`,
        ),
      );

    assert.equal(linha(com(20), "DKIM").assinaturas.length, 20);
    assert.deepEqual(com(20).avisos, []);
    assert.equal(linha(com(21), "DKIM").assinaturas.length, 20);
    assert.equal(linha(com(21), "DKIM").assinaturas[0], "`d21.test` passou");
    assert.equal(linha(com(21), "DKIM").valor, "21 assinaturas");
    assert.deepEqual(com(21).avisos, ["Mostrando 20 das 21 assinaturas DKIM."]);
  });

  it("20 resultados num dos outros registros, e o resto contado", () => {
    const item = (/** @type {number} */ quantos) =>
      apresentar(
        autenticado("mx.test; spf=pass", `x.test; ${varios(quantos, () => "dkim=fail").join(";")}`),
      ).outros?.itens[0] ?? "";

    assert.equal(item(20).match(/`dkim=fail`/g)?.length, 20);
    assert.doesNotMatch(item(20), /mais/);
    assert.equal(item(1520).match(/`dkim=fail`/g)?.length, 20);
    assert.match(item(1520), / e mais 1\.500\. Pode ter/);
  });

  it("20 endereços num campo: no teto não há aviso, um acima avisa", () => {
    const com = (/** @type {number} */ total, /** @type {"pt" | "en"} */ idioma = "pt") => {
      const lista = Array.from({ length: total }, (_, i) => `a${i}@example.com`).join(", ");
      const { enderecos, avisos } = apresentar(`From: x\nReply-To: ${lista}`, idioma);
      return [enderecos[1]?.enderecos.length, enderecos[1]?.enderecos.at(-1), avisos];
    };

    assert.deepEqual(com(20), [20, "a19@example.com", []]);
    assert.deepEqual(com(1234), [
      20,
      "a19@example.com",
      ["Mostrando 20 dos 1.234 endereços do campo `Reply-To`."],
    ]);
    assert.deepEqual(com(21, "en")[2], ["Showing 20 of 21 addresses in the `Reply-To` field."]);
  });

  it("500 caracteres por valor", () => {
    const servidor = (/** @type {number} */ tamanho) =>
      apresentar(autenticado(`${"a".repeat(tamanho)}; none`)).frase.split("`")[1];

    assert.equal(servidor(500), "a".repeat(500));
    assert.equal(servidor(501), `${"a".repeat(500)}…`);
  });

  it("linhas ignoradas: uma, e milhares no formato do idioma", () => {
    const com = (/** @type {number} */ quantas, /** @type {"pt" | "en"} */ idioma) =>
      apresentar(`From: x${"\nsolta".repeat(quantas)}`, idioma).avisos;

    assert.deepEqual(com(1, "pt"), ["1 linha não foi reconhecida e ficou de fora."]);
    assert.deepEqual(com(1234, "pt"), ["1.234 linhas não foram reconhecidas e ficaram de fora."]);
    assert.deepEqual(com(1234, "en"), ["1,234 lines were not recognized and were left out."]);
  });
});

describe("texto de terceiros", () => {
  // O mesmo nome hostil em cada lugar em que um valor do cabeçalho aparece.
  /**
   * @param {string} nome - O nome, entre aspas no cabeçalho.
   * @returns {string} Tudo o que a página mostraria, num texto só.
   */
  const tudo = (nome) => {
    const visivel = apresentar(
      autenticado(
        `"${nome}"; dmarc="${nome}" header.from="${nome}"; spf=pass smtp.mailfrom="${nome}"; dkim=pass header.d="${nome}"; dkim=fail header.d="${nome}"`,
        `"${nome}"; spf="${nome}" smtp.mailfrom="${nome}"`,
      ),
    );
    return JSON.stringify(visivel);
  };

  it("a marcação sai como texto, por inteiro", () => {
    const marcacao = "<script>alert(1)</script>.test";
    const vistas = tudo(marcacao).split(marcacao).length - 1;

    // O servidor na frase e em quem afirma (2); o DMARC no valor, na explicação e em "no texto"
    // (3); o SPF no valor e na explicação (2); as duas assinaturas (2); e, no outro registro, o
    // servidor, o resultado e o domínio (3).
    assert.equal(vistas, 12);
  });

  it("caractere de direção, invisível, separador de linha e crase viram o marcador visível", () => {
    for (const codigo of [
      0x202e, 0x2066, 0x200b, 0x200e, 0xad, 0xfeff, 0x2028, 0x2029, 0x3164, 0x60, 0x07,
    ]) {
      const caractere = String.fromCodePoint(codigo);
      const rotulo = codigo.toString(16);
      const texto = tudo(`a${caractere}b.test`);

      assert.ok(texto.includes("a�b.test"), rotulo);
      assert.ok(!texto.includes(`a${caractere}b`), rotulo);
    }
  });

  it("o que parece marcador do catálogo não é trocado", () => {
    const marcador = "{dominio}.{lista}.test";

    // A página tem de ser a mesma de um nome comum, só com o nome trocado. Contar não basta: a
    // troca some com o nome num lugar e o repete noutro.
    assert.equal(tudo(marcador), tudo("comum.test").replaceAll("comum.test", marcador));
  });

  it("os nomes das etapas: marcação, caractere invisível, marcador e tamanho", () => {
    const direcao = String.fromCodePoint(0x202e);
    const invisivel = String.fromCodePoint(0x200b);
    for (const [nome, esperado] of [
      ["<b>a</b>.test", "<b>a</b>.test"],
      [`a${direcao}b\`.test`, "a�b�.test"],
      [`a${invisivel}b.test`, "a�b.test"],
      ["{ip}.{de}.test", "{ip}.{de}.test"],
      ["a".repeat(501), `${"a".repeat(500)}…`],
    ]) {
      const [primeira] = apresentar(`Received: from ${nome} (192.0.2.1) by ${nome}`).caminho.etapas;

      assert.equal(primeira?.nome, esperado);
      assert.equal(primeira?.de, `recebeu de \`${esperado}\` (192.0.2.1)`);
    }
  });
});

describe("texto de terceiros nos endereços e no assunto", () => {
  const letra = (/** @type {number} */ codigo) => String.fromCodePoint(codigo);

  /**
   * @param {string} livre - O que vai no nome e no assunto.
   * @param {string} [conta="a"] - O que vem antes do `@`.
   * @returns {[string, string, string, string]} O nome exibido, a explicação, o endereço e a linha
   *   da mensagem.
   */
  const ver = (livre, conta = "a") => {
    const visivel = apresentar(`From: "${livre}" <${conta}@example.com>\nSubject: ${livre}`);
    const [from] = visivel.enderecos;
    assert.ok(from);
    return [
      from.nomeExibido ?? "",
      from.explicacao,
      from.enderecos[0] ?? "",
      visivel.mensagem ?? "",
    ];
  };
  const esperado = (/** @type {string} */ livre, conta = "a") => [
    `Nome exibido: ${livre}`,
    `O nome “${livre}” é livre: quem envia escreve o que quiser. Olhe o endereço.`,
    `${conta}@example.com`,
    `Mensagem: “${livre}”`,
  ];

  it("a marcação e o que parece marcador do catálogo saem como texto", () => {
    for (const hostil of ["<script>alert(1)</script>", "{nome} {assunto} {data}"]) {
      assert.deepEqual(ver(hostil), esperado(hostil));
    }
  });

  it("controle, direção, separador de linha e crase viram o marcador, também codificados", () => {
    for (const codigo of [
      0x00, 0x0a, 0x1b, 0x60, 0x61c, 0x200e, 0x200f, 0x2028, 0x2029, 0x202a, 0x202e, 0x2066, 0x2069,
    ]) {
      const hexa = Array.from(
        new TextEncoder().encode(letra(codigo)),
        (byte) => `=${byte.toString(16).padStart(2, "0")}`,
      ).join("");

      assert.deepEqual(ver(`=?utf-8?q?a${hexa}b?=`), esperado("a�b"), codigo.toString(16));
    }
  });

  it("no nome e no assunto, o invisível de que um emoji depende fica; no endereço, não", () => {
    const familia = [0x1f469, 0x200d, 0x1f4bb].map(letra).join("");

    assert.deepEqual(ver(familia, `a${letra(0x200b)}b`), esperado(familia, "a�b"));
  });

  it("500 caracteres no nome, no assunto e no endereço", () => {
    const [no, acima] = [500, 501].map((tamanho) => "b".repeat(tamanho));
    const cortado = `${"b".repeat(500)}…`;

    assert.deepEqual(ver(no ?? ""), esperado(no ?? ""));
    assert.deepEqual(ver(acima ?? ""), esperado(cortado));
    // Com o `@example.com`, 500 e 501.
    assert.equal(ver("x", "b".repeat(488))[2], `${"b".repeat(488)}@example.com`);
    assert.equal(
      ver("x", "b".repeat(489))[2],
      `${`${"b".repeat(489)}@example.com`.slice(0, 500)}…`,
    );
  });
});

// ---------------------------------------------------------------------------
// RECUSAS
// ---------------------------------------------------------------------------

describe("apresentarRecusa", () => {
  it("campo vazio e texto que não é cabeçalho", () => {
    const { pt } = catalogosCabecalho;

    assert.deepEqual(apresentarRecusa(pt, { ok: false, motivo: "vazio" }), {
      titulo: null,
      texto: "Cole o cabeçalho do e-mail antes de analisar.",
    });
    assert.deepEqual(apresentarRecusa(pt, { ok: false, motivo: "nao-reconhecido" }), {
      titulo: "Não reconheci um cabeçalho neste texto",
      texto:
        "Um cabeçalho tem linhas como `Received: from…` e `From: …`. O texto que aparece ao abrir o e-mail não serve. Veja como copiar:",
    });
  });

  it("texto grande demais: o tamanho vai para cima, no formato do idioma", () => {
    const comeco = (/** @type {"pt" | "en"} */ idioma, /** @type {number} */ valor) =>
      apresentarRecusa(catalogosCabecalho[idioma], {
        ok: false,
        motivo: "grande-demais",
        valor,
      }).texto.split(". ")[0];

    assert.equal(comeco("pt", 3.31 * LIMITE_CARACTERES), "O texto tem 3,4 MB, e o limite é 1 MB");
    assert.equal(
      comeco("en", 3.31 * LIMITE_CARACTERES),
      "The text has 3.4 MB, and the limit is 1 MB",
    );
    assert.equal(comeco("pt", LIMITE_CARACTERES + 1), "O texto tem 1,1 MB, e o limite é 1 MB");
  });

  it("todo motivo tem frase, sem marcador sobrando", () => {
    for (const idioma of IDIOMAS) {
      for (const motivo of MOTIVOS) {
        const { texto } = apresentarRecusa(catalogosCabecalho[idioma], {
          ok: false,
          motivo,
          valor: 1,
        });

        assert.doesNotMatch(texto, /[{}]/, `${idioma}, ${motivo}`);
      }
    }
  });
});
