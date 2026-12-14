/**
 * @file Testes da descoberta e do compartilhamento: `canonical`, `hreflang`, `robots.txt`,
 * `security.txt`, `sitemap.xml` (RF-09 da spec 007, ADR-2 e ADR-8; RF-06 da spec 008, ADR-7) e
 * o cartão que a rede social monta (`og:*`, `twitter:card`, imagem e ícone de tela inicial), nos
 * dois idiomas.
 *
 * O endereço público tem uma fonte só, a rota do `wrangler.json`. `public/` é estático e não
 * pode lê-lo, então os arquivos repetem o texto e estes testes fazem a ligação.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * @param {string} caminho - Caminho relativo à raiz do repositório.
 * @returns {Promise<string>} O conteúdo do arquivo.
 */
const ler = (caminho) => readFile(new URL(`../${caminho}`, import.meta.url), "utf8");

/** @returns {Promise<string>} O endereço público, com `https://` e a barra final. */
const enderecoDaRota = async () => {
  const { routes } = JSON.parse(await ler("wrangler.json"));
  return `https://${routes[0].pattern}/`;
};

// As páginas do site, com o que muda de uma para a outra. O endereço de cada uma sai do endereço da
// rota. As duas de uma mesma ferramenta formam um par, e cada par vem com o português na frente.
const PAGINAS = /** @type {const} */ ([
  {
    arquivo: "public/index.html",
    idioma: "pt-BR",
    caminho: "",
    locale: "pt_BR",
    imagem: "social-pt.png",
    docs: "dmarc-facil-dmarc-spf-dkim-checker-social-preview.png",
    par: ["", "en/"],
  },
  {
    arquivo: "public/en/index.html",
    idioma: "en",
    caminho: "en/",
    locale: "en_US",
    imagem: "social-en.png",
    docs: "dmarc-facil-dmarc-spf-dkim-checker-social-preview-en.png",
    par: ["", "en/"],
  },
  {
    arquivo: "public/cabecalho-de-email/index.html",
    idioma: "pt-BR",
    caminho: "cabecalho-de-email/",
    locale: "pt_BR",
    imagem: "social-cabecalho-pt.png",
    docs: "dmarc-facil-email-header-analyzer-social-preview.png",
    par: ["cabecalho-de-email/", "en/email-header/"],
  },
  {
    arquivo: "public/en/email-header/index.html",
    idioma: "en",
    caminho: "en/email-header/",
    locale: "en_US",
    imagem: "social-cabecalho-en.png",
    docs: "dmarc-facil-email-header-analyzer-social-preview-en.png",
    par: ["cabecalho-de-email/", "en/email-header/"],
  },
]);

/**
 * @param {string} html - O HTML de uma página.
 * @returns {Array<[string, string]>} Os `hreflang` e `href` dos `<link rel="alternate">`.
 */
const alternativas = (html) =>
  [...html.matchAll(/<link\s+rel="alternate"\s+hreflang="([^"]*)"\s+href="([^"]*)"/g)].map((m) => [
    m[1] ?? "",
    m[2] ?? "",
  ]);

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("canonical", () => {
  for (const pagina of PAGINAS) {
    it(`${pagina.arquivo} aponta para si mesma, a partir do endereço da rota, sem ?dominio=`, async () => {
      const html = await ler(pagina.arquivo);
      const achados = [...html.matchAll(/<link\s+rel="canonical"\s+href="([^"]*)"/g)];
      assert.equal(achados.length, 1);
      assert.equal(achados[0]?.[1], `${await enderecoDaRota()}${pagina.caminho}`);
    });
  }

  it("as 404 não têm canonical", async () => {
    for (const arquivo of ["public/404.html", "public/en/404.html"]) {
      assert.doesNotMatch(await ler(arquivo), /rel="canonical"/, arquivo);
    }
  });
});

describe("hreflang", () => {
  it("cada página cita as duas da mesma ferramenta, e o x-default é a portuguesa", async () => {
    const endereco = await enderecoDaRota();

    for (const pagina of PAGINAS) {
      const [pt, en] = pagina.par;
      assert.deepEqual(
        alternativas(await ler(pagina.arquivo)),
        [
          ["pt-BR", `${endereco}${pt}`],
          ["en", `${endereco}${en}`],
          ["x-default", `${endereco}${pt}`],
        ],
        pagina.arquivo,
      );
    }
  });

  it("é recíproco: o que uma página cita para a outra, a outra cita de volta", async () => {
    const endereco = await enderecoDaRota();

    for (const pagina of PAGINAS) {
      const citadas = alternativas(await ler(pagina.arquivo));
      const propria = `${endereco}${pagina.caminho}`;
      assert.ok(
        citadas.some(([idioma, href]) => idioma === pagina.idioma && href === propria),
        `${pagina.arquivo} não aparece na lista que ela mesma cita`,
      );
      for (const [, href] of citadas) {
        const outra = PAGINAS.find((p) => `${endereco}${p.caminho}` === href);
        assert.ok(outra, `${pagina.arquivo} cita ${href}, que não é uma página`);
        assert.deepEqual(alternativas(await ler(outra.arquivo)), citadas, href);
      }
    }
  });

  it("as 404 não têm hreflang", async () => {
    for (const arquivo of ["public/404.html", "public/en/404.html"]) {
      assert.doesNotMatch(await ler(arquivo), /hreflang=/, arquivo);
    }
  });
});

describe("robots.txt", () => {
  it("libera tudo e aponta para o sitemap do endereço da rota, e só", async () => {
    // O arquivo inteiro: um `Disallow: /` a mais tiraria o site da busca com o `Allow` ainda lá.
    assert.equal(
      await ler("public/robots.txt"),
      `User-agent: *\nAllow: /\n\nSitemap: ${await enderecoDaRota()}sitemap.xml\n`,
    );
  });
});

// O `Expires` do security.txt é obrigatório (RFC 9116, 2.5.5) e vence: este prazo deixa o
// portão vermelho um mês antes, com tempo de renovar sem o arquivo passar a valer como vencido.
const AVISO_EXPIRES_DIAS = 30;
// A RFC recomenda `Expires` a menos de um ano; a folga de um dia cobre a renovação no dia exato.
const MAXIMO_EXPIRES_DIAS = 366;
const DIA_MS = 24 * 60 * 60 * 1000;

describe("security.txt", () => {
  /**
   * @returns {Promise<Map<string, string[]>>} Os valores de cada campo, sem os comentários.
   */
  const campos = async () => {
    const mapa = new Map();
    for (const linha of (await ler("public/.well-known/security.txt")).split("\n")) {
      const casou = linha.match(/^([A-Za-z-]+): (.+)$/);
      if (casou?.[1] !== undefined && casou[2] !== undefined) {
        mapa.set(casou[1], [...(mapa.get(casou[1]) ?? []), casou[2]]);
      }
    }
    return mapa;
  };

  it("tem Contact https e um Expires só, e o Canonical é o endereço da rota", async () => {
    const lidos = await campos();
    // O contato é o aviso privado de vulnerabilidade do próprio repositório (SECURITY.md).
    assert.deepEqual(lidos.get("Contact"), [
      "https://github.com/ryanvmorais/dmarc-facil/security/advisories/new",
    ]);
    assert.equal(lidos.get("Expires")?.length, 1);
    assert.deepEqual(lidos.get("Canonical"), [`${await enderecoDaRota()}.well-known/security.txt`]);
    assert.deepEqual(lidos.get("Preferred-Languages"), ["pt, en"]);
  });

  it(`o Expires vale por mais ${AVISO_EXPIRES_DIAS} dias e por menos de um ano`, async () => {
    const texto = (await campos()).get("Expires")?.[0] ?? "";
    assert.match(texto, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    const restam = (Date.parse(texto) - Date.now()) / DIA_MS;
    assert.ok(
      restam > AVISO_EXPIRES_DIAS,
      `Expires vence em ${Math.floor(restam)} dias: renove para até um ano à frente.`,
    );
    assert.ok(restam <= MAXIMO_EXPIRES_DIAS, "Expires a mais de um ano (RFC 9116, 2.5.5).");
  });
});

describe("sitemap.xml", () => {
  it("é um sitemap bem formado com exatamente as quatro páginas, sem lastmod", async () => {
    const xml = await ler("public/sitemap.xml");
    const endereco = await enderecoDaRota();
    assert.match(
      xml,
      /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/,
    );
    assert.match(xml, /<\/urlset>\s*$/);
    assert.equal(xml.match(/<url>/g)?.length, 4);
    assert.equal(xml.match(/<\/url>/g)?.length, 4);
    assert.deepEqual(
      [...xml.matchAll(/<url>\s*<loc>([^<]*)<\/loc>/g)].map((m) => m[1]),
      PAGINAS.map((pagina) => `${endereco}${pagina.caminho}`),
    );
    assert.doesNotMatch(xml, /lastmod/);
  });

  it("cada URL lista as versões de idioma que o hreflang da própria página cita", async () => {
    const xml = await ler("public/sitemap.xml");
    const blocos = [...xml.matchAll(/<url>[\s\S]*?<\/url>/g)].map((m) => m[0]);

    assert.equal(blocos.length, PAGINAS.length);
    for (const [i, pagina] of PAGINAS.entries()) {
      const citadas = alternativas(await ler(pagina.arquivo));
      assert.equal(citadas.length, 3, pagina.arquivo);
      assert.deepEqual(
        [
          ...(blocos[i] ?? "").matchAll(
            /<xhtml:link\s+rel="alternate"\s+hreflang="([^"]*)"\s+href="([^"]*)"\s*\/>/g,
          ),
        ].map((m) => [m[1], m[2]]),
        citadas,
        pagina.arquivo,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// COMPARTILHAMENTO
// ---------------------------------------------------------------------------

// O robô da rede social lê só o HTML: a imagem tem de existir, ter o tamanho que os cartões
// pedem e caber no limite de 1 MB do GitHub (a mesma imagem serve aos dois).
const LIMITE_BYTES_IMAGEM = 1024 * 1024;

/**
 * Lê o conteúdo de uma `<meta>` pelo atributo que a identifica.
 *
 * @param {string} html - O HTML da página.
 * @param {"property" | "name"} atributo - Como a `<meta>` se identifica.
 * @param {string} chave - O valor desse atributo, como `og:url`.
 * @returns {string[]} Os `content` de todas as `<meta>` com essa chave (um só, se estiver certo).
 */
const metas = (html, atributo, chave) =>
  [...html.matchAll(new RegExp(`<meta\\s+${atributo}="${chave}"\\s+content="([^"]*)"`, "g"))].map(
    (m) => m[1] ?? "",
  );

/**
 * Confere que um arquivo é um PNG do tamanho dado.
 *
 * @param {string} caminho - Caminho relativo à raiz do repositório.
 * @param {number} largura - Largura esperada, em pixels.
 * @param {number} altura - Altura esperada, em pixels.
 * @returns {Promise<Buffer>} Os bytes do arquivo, para quem quiser conferir mais.
 */
const conferirPng = async (caminho, largura, altura) => {
  const png = await readFile(new URL(`../${caminho}`, import.meta.url));
  // Assinatura do PNG (8 bytes) e, no chunk IHDR, largura e altura em 4 bytes cada.
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${caminho} não é PNG`);
  assert.equal(png.readUInt32BE(16), largura, `${caminho}: largura`);
  assert.equal(png.readUInt32BE(20), altura, `${caminho}: altura`);
  return png;
};

describe("cartão de compartilhamento", () => {
  for (const pagina of PAGINAS) {
    describe(pagina.arquivo, () => {
      it("og:url é o endereço da página, sem ?dominio=, e og:image fica na mesma origem", async () => {
        const html = await ler(pagina.arquivo);
        const endereco = await enderecoDaRota();

        assert.deepEqual(metas(html, "property", "og:url"), [`${endereco}${pagina.caminho}`]);
        assert.deepEqual(metas(html, "property", "og:image"), [`${endereco}${pagina.imagem}`]);
      });

      it("tem tipo, nome do site, título, descrição, idioma e texto alternativo da imagem", async () => {
        const html = await ler(pagina.arquivo);

        assert.deepEqual(metas(html, "property", "og:type"), ["website"]);
        assert.deepEqual(metas(html, "property", "og:locale"), [pagina.locale]);
        assert.deepEqual(metas(html, "name", "twitter:card"), ["summary_large_image"]);
        for (const chave of ["og:site_name", "og:title", "og:description", "og:image:alt"]) {
          const valores = metas(html, "property", chave);
          assert.equal(valores.length, 1, chave);
          assert.notEqual(valores[0], "", chave);
        }
      });

      it("o <title> começa pelo nome do site, e diz em seguida o que a página faz", async () => {
        assert.match(await ler(pagina.arquivo), /<title>DMARC Fácil: \p{Ll}[^<]{20,}<\/title>/u);
      });

      it("og:title e og:description repetem o <title> e a description da página", async () => {
        const html = await ler(pagina.arquivo);
        const titulo = html.match(/<title>([^<]+)<\/title>/)?.[1];

        assert.deepEqual(metas(html, "property", "og:title"), [titulo]);
        assert.deepEqual(
          metas(html, "property", "og:description"),
          metas(html, "name", "description"),
        );
      });

      it("a imagem social é um PNG 1280 x 640, dentro do limite, igual à do repositório", async () => {
        const png = await conferirPng(`public/${pagina.imagem}`, 1280, 640);
        const doRepositorio = await readFile(
          new URL(`../docs/images/${pagina.docs}`, import.meta.url),
        );

        assert.ok(png.length <= LIMITE_BYTES_IMAGEM, `${png.length} bytes passa de 1 MB`);
        assert.ok(png.equals(doRepositorio), `public/${pagina.imagem} difere de docs/images/`);
      });
    });
  }

  it("cada página tem o seu título e a sua descrição, sem repetir os de outra", async () => {
    const paginas = await Promise.all(PAGINAS.map((p) => ler(p.arquivo)));
    const titulos = paginas.map((html) => html.match(/<title>([^<]+)<\/title>/)?.[1]);
    const descricoes = paginas.flatMap((html) => metas(html, "name", "description"));

    assert.equal(new Set(titulos).size, PAGINAS.length);
    assert.equal(descricoes.length, PAGINAS.length);
    assert.equal(new Set(descricoes).size, PAGINAS.length);
  });

  it("as 404 não têm og:* nem twitter:card", async () => {
    for (const arquivo of ["public/404.html", "public/en/404.html"]) {
      const html = await ler(arquivo);

      assert.doesNotMatch(html, /property="og:/, arquivo);
      assert.doesNotMatch(html, /name="twitter:/, arquivo);
    }
  });
});

describe("ícone de tela inicial", () => {
  it("o index aponta para um PNG 180 x 180 que existe", async () => {
    const html = await ler("public/index.html");
    const alvos = [...html.matchAll(/<link\s+rel="apple-touch-icon"\s+href="([^"]*)"/g)];

    assert.equal(alvos.length, 1);
    assert.equal(alvos[0]?.[1], "/apple-touch-icon.png");
    await conferirPng("public/apple-touch-icon.png", 180, 180);
    assert.ok((await stat(new URL("../public/apple-touch-icon.png", import.meta.url))).size > 0);
  });
});
