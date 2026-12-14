/**
 * @file Documento falso para testar `criar` e as páginas sem navegador nem `jsdom`.
 *
 * Implementa só o que `dom.js` e a página da análise de cabeçalho usam, registra o que foi criado e
 * **lança** se alguém atribuir `innerHTML` ou `outerHTML`: um módulo que tentasse interpretar texto
 * como marcação derruba o teste. `montarPagina` monta a árvore a partir do HTML de verdade, para um
 * `id` que mudou num lado só aparecer no teste. Ver o ADR-9 da spec 006 para o que isto prova e o
 * que não prova.
 */

// @ts-check

/** @typedef {{ preventDefault: () => void }} EventoFalso */

export class NoFalso {
  /**
   * @param {string} tag - Tag do elemento, ou `#texto` para nó de texto.
   * @param {string} [namespace=""] - Namespace usado na criação (SVG).
   * @param {string} [conteudo=""] - Texto, quando o nó é de texto.
   */
  constructor(tag, namespace = "", conteudo = "") {
    this.tag = tag;
    this.namespace = namespace;
    this.conteudo = conteudo;
    /** @type {Record<string, string>} */
    this.atributos = {};
    /** @type {NoFalso[]} */
    this.filhos = [];
    /** @type {NoFalso | null} */
    this.pai = null;
    // Só a raiz de `montarPagina` os muda: quem tem o foco e o último nó levado à vista.
    /** @type {NoFalso | null} */
    this.focado = null;
    /** @type {{ no: NoFalso, opcoes: unknown } | null} */
    this.rolado = null;
    // Para o campo de formulário e os links que `pagina.js` liga: o valor digitado e os ouvintes.
    this.value = "";
    /** @type {Record<string, Array<(evento: EventoFalso) => void>>} */
    this.ouvintes = {};
  }

  /** @returns {boolean} Se o nó tem o atributo `hidden`, como a propriedade do navegador. */
  get hidden() {
    return this.hasAttribute("hidden");
  }

  /** @param {boolean} oculto */
  set hidden(oculto) {
    if (oculto) {
      this.setAttribute("hidden", "");
    } else {
      this.removeAttribute("hidden");
    }
  }

  /** @returns {string} */
  get textContent() {
    return this.texto();
  }

  /** @param {string} texto Troca tudo o que há dentro por um nó de texto. */
  set textContent(texto) {
    this.replaceChildren(...(texto === "" ? [] : [new NoFalso("#texto", "", texto)]));
  }

  /** @param {string} nome @returns {string | null} */
  getAttribute(nome) {
    return this.atributos[nome] ?? null;
  }

  /** @param {string} tipo @param {(evento: EventoFalso) => void} ouvinte */
  addEventListener(tipo, ouvinte) {
    this.ouvintes[tipo] = [...(this.ouvintes[tipo] ?? []), ouvinte];
  }

  /**
   * @param {string} tipo O evento a disparar, como o navegador faria ao digitar ou clicar.
   * @returns {boolean} Se alguém chamou `preventDefault`.
   */
  disparar(tipo) {
    let impedido = false;
    const evento = {
      preventDefault: () => {
        impedido = true;
      },
    };
    for (const ouvinte of this.ouvintes[tipo] ?? []) {
      ouvinte(evento);
    }
    return impedido;
  }

  /** @param {string} nome @param {string} valor */
  setAttribute(nome, valor) {
    this.atributos[nome] = valor;
  }

  /** @param {string} nome */
  hasAttribute(nome) {
    return nome in this.atributos;
  }

  /** @param {string} nome */
  removeAttribute(nome) {
    delete this.atributos[nome];
  }

  /** @param {...NoFalso} nos */
  append(...nos) {
    for (const no of nos) {
      no.pai = this;
    }
    this.filhos.push(...nos);
  }

  /** @param {...NoFalso} nos */
  replaceChildren(...nos) {
    this.filhos = [];
    this.append(...nos);
  }

  /** @returns {NoFalso[]} Este nó e os que o contêm, de dentro para fora. */
  ancestrais() {
    return [this, ...(this.pai?.ancestrais() ?? [])];
  }

  /**
   * @param {string} seletor - Uma tag ou uma `.classe`; outro seletor não é entendido, e lança.
   * @returns {NoFalso[]} Os descendentes que casam, em ordem.
   */
  querySelectorAll(seletor) {
    const [, ponto, nome = ""] = /^(\.?)([\w-]+)$/.exec(seletor) ?? [];
    if (nome === "") {
      throw new Error(`Seletor que o documento falso não entende: ${seletor}`);
    }
    return this.todos()
      .slice(1)
      .filter((no) => (ponto === "." ? no.classes().includes(nome) : no.tag === nome));
  }

  /** @param {string} seletor @returns {NoFalso | null} */
  querySelector(seletor) {
    return this.querySelectorAll(seletor)[0] ?? null;
  }

  /** @returns {string[]} As classes do nó. */
  classes() {
    return (this.atributos["class"] ?? "").split(" ").filter((classe) => classe !== "");
  }

  /** Dá o foco ao nó. Como no navegador, o que está oculto ou fora da página não o recebe. */
  focus() {
    const linha = this.ancestrais();
    const raiz = linha.at(-1);
    if (raiz?.tag === "#documento" && !linha.some((no) => no.hidden)) {
      raiz.focado = this;
    }
  }

  /** @param {unknown} opcoes */
  scrollIntoView(opcoes) {
    const raiz = this.ancestrais().at(-1);
    if (raiz !== undefined) {
      raiz.rolado = { no: this, opcoes };
    }
  }

  /** @param {string} _valor */
  set innerHTML(_valor) {
    throw new Error("innerHTML atribuído: texto virou marcação.");
  }

  /** @param {string} _valor */
  set outerHTML(_valor) {
    throw new Error("outerHTML atribuído: texto virou marcação.");
  }

  /** @returns {NoFalso[]} Este nó e todos os descendentes, em ordem. */
  todos() {
    return [this, ...this.filhos.flatMap((filho) => filho.todos())];
  }

  /** @returns {string} Todo o texto abaixo deste nó. */
  texto() {
    return this.todos()
      .filter((no) => no.tag === "#texto")
      .map((no) => no.conteudo)
      .join("");
  }
}

/** @returns {Document} Um documento falso (o tipo é forçado: ele implementa só o necessário). */
export const criarDocumentoFalso = () => {
  const documento = {
    createElement: (/** @type {string} */ tag) => new NoFalso(tag),
    createElementNS: (/** @type {string} */ namespace, /** @type {string} */ tag) =>
      new NoFalso(tag, namespace),
    createTextNode: (/** @type {string} */ texto) => new NoFalso("#texto", "", texto),
  };
  return /** @type {any} */ (documento);
};

// ---------------------------------------------------------------------------
// PÁGINA
// ---------------------------------------------------------------------------

// As tags sem fechamento que as páginas usam.
const SEM_FECHAMENTO = new Set(["meta", "link", "input", "br", "img"]);

/**
 * Monta a árvore de uma página a partir do HTML dela. Serve ao HTML do projeto, que o Prettier
 * escreve bem formado; tag fora de ordem lança.
 *
 * @param {string} html - O HTML da página.
 * @returns {{ raiz: NoFalso, documento: Document, pegar: (id: string) => NoFalso }} A raiz, o
 *   `document` para pôr no lugar do global e o atalho que acha um nó pelo `id`.
 */
export const montarPagina = (html) => {
  const raiz = new NoFalso("#documento");
  const abertos = [raiz];
  // Sem os comentários, que podem citar tags.
  const semComentarios = html
    .split("<!--")
    .map((parte, i) => (i === 0 ? parte : parte.slice(parte.indexOf("-->") + 3)))
    .join("");
  const pedacos = semComentarios.matchAll(
    /<!doctype[^>]*>|<\/([a-z][\w-]*)\s*>|<([a-z][\w-]*)((?:[^>"]|"[^"]*")*)>|[^<]+/gi,
  );
  for (const [tudo, fecha, abre, atributos = ""] of pedacos) {
    const dentro = /** @type {NoFalso} */ (abertos.at(-1));
    if (fecha !== undefined) {
      if (dentro.tag !== fecha) {
        throw new Error(`</${fecha}> fecha <${dentro.tag}>`);
      }
      abertos.pop();
    } else if (abre !== undefined) {
      const no = new NoFalso(abre);
      for (const [, nome = "", valor = ""] of atributos.matchAll(/([^\s=/"]+)(?:="([^"]*)")?/g)) {
        no.setAttribute(nome, valor);
      }
      dentro.append(no);
      if (!SEM_FECHAMENTO.has(abre) && !atributos.trimEnd().endsWith("/")) {
        abertos.push(no);
      }
    } else if (!tudo.startsWith("<!")) {
      dentro.append(new NoFalso("#texto", "", tudo));
    }
  }
  if (abertos.length !== 1) {
    throw new Error(`<${abertos.at(-1)?.tag}> não fecha`);
  }
  const achar = (/** @type {string} */ id) =>
    raiz.todos().find((no) => no.getAttribute("id") === id) ?? null;
  return {
    raiz,
    documento: /** @type {any} */ ({ ...criarDocumentoFalso(), getElementById: achar }),
    pegar: (id) => {
      const no = achar(id);
      if (no === null) {
        throw new Error(`A página não tem #${id}.`);
      }
      return no;
    },
  };
};
