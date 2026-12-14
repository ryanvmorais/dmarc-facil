---
feature: Cabeçalho — cole o cabeçalho de um e-mail e entenda quem o enviou, sem nada sair do navegador
status: concluído
date: 2026-12-14
related: [006-pagina, 007-hospedagem, 008-ingles]
origin: concepção
---

# 009 — Cabeçalho: tarefas

Sete etapas, um PR cada; a etapa 0 é a da própria spec. Até a etapa 5 quem visita o site vê a página de hoje: os módulos novos vão para o ar sem nenhuma página que os carregue (ADR-16). Cada etapa de leitura (2, 3 e 4) entrega a sua parte inteira: o leitor, a apresentação, os textos nos dois idiomas e os testes.

Cada etapa termina com o portão de qualidade (`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`), com o resultado real registrado na tarefa. Todo teste novo é visto falhando uma vez (`specs/README.md`). Os textos que o desenho de referência não mostra estão no apêndice A.

## Etapa 0 — A spec

Bloqueada por: nenhuma.

- [x] 0.1 `specs/009-cabecalho/requirements.md` e `design.md` aprovados. — ADR-16
- [x] 0.2 `specs/README.md`: linha `009-cabecalho` no roadmap. — RF-01
- [x] 0.3 `specs/009-cabecalho/tasks.md` aprovado. — ADR-16
- [x] 0.4 **Portão de qualidade.** Resultado: `format:check`, `lint` e `typecheck` limpos; 1284 testes, 1284 passam.

## Etapa 1 — Separar o que é comum e abrir folga de peso

Bloqueada por: etapa 0.

Nada muda na tela. É a preparação: sem ela, as abas passariam do limite de peso da página inicial.

- [x] 1.1 **Linha de base antes de mexer:** capturas das quatro páginas de hoje (inicial e 404, nos dois idiomas), a 320, 390, 720, 1024 e 1280 px, claro e escuro; na inicial, também com erro no campo e com um resultado sintético. Ficam fora do repositório. — RNF-07 Resultado: 180 casos (as quatro páginas, com erro no campo, espera, três resultados, falha e domínio inexistente), com a foto e o estilo calculado de cada elemento; duas rodadas seguidas saem iguais.
- [x] 1.2 `public/js/preencher.js`: recebe `partirCodigo` e `cortarTexto`, com as constantes que usam, vindos de `apresentacao.js`; os testes deles saem de `test/apresentacao.test.js` para `test/preencher.test.js`, sem mudar o que esperam. — ADR-2
- [x] 1.3 `public/js/desenho.js`: recebe de `pagina.js` o `pegar`, o `c`, o `trechos`, o `icone`, o `desenharSelo` com os traços dos selos, e o `irAoResultado`; `test/ida-ao-resultado.test.js` e `test/linha-de-selos.test.js` acompanham. — ADR-2
- [x] 1.4 `public/css/verificacao.css`: recebe de `pagina.css` a escada, os seletores DKIM, a linha de selos, o registro cru e o esqueleto de espera. `public/index.html` e `public/en/index.html` carregam as duas folhas; as 404 ficam só com `pagina.css`. — ADR-2, RNF-03
- [x] 1.5 `test/tema-escuro.test.js`, `test/tipografia.test.js` e `test/estados-controles.test.js`: passam a ler todas as folhas de `public/css/`, e falham se uma delas não for lida. — ADR-2
- [x] 1.6 `public/fonts/Sora-800-latin.woff2`: reduzida ao Latin-1 e à pontuação tipográfica, com o espaçamento entre pares e as ligaduras. Novo tamanho, hash e comando em `docs/stack.md`; um teste confere que todo caractere dos títulos das páginas e dos catálogos existe na fonte. — ADR-3
- [x] 1.7 `test/modulos-por-pagina.test.js`: segue os `import` a partir de cada entrada e compara com a lista do que a página pode alcançar. Nesta etapa confere a página inicial. Controle positivo: uma entrada falsa que alcança um módulo fora da lista falha. — ADR-2, RNF-03
- [x] 1.8 Comparar as capturas com a linha de base: zero diferença, fora o contorno das letras da Sora, se houver, descrito no PR. Medir o peso transferido da inicial nos dois idiomas, com o servidor local comprimindo como a hospedagem, e registrar aqui. — RNF-03, RNF-07 Resultado: estilo calculado igual em todos os elementos dos 180 casos, e fotos iguais pixel a pixel, também com a fonte nova (uma foto por rodada variou num ponto, por um nível de cor, e saiu igual ao repetir). Peso no servidor local: inicial de 128.931 para 127.768 bytes, `/en/` de 127.986 para 126.818, 404 de 24.407 para 19.416. No endereço real cada pedido leva cerca de 900 bytes de cabeçalhos HTTP, o triplo do local: a conta para a inicial fica perto dos 151.148 bytes medidos antes da etapa.
- [x] 1.9 `CLAUDE.md` e `docs/stack.md`: o mapa de `public/css/` e `public/js/`. — RNF-01
- [x] 1.10 **Portão de qualidade.** Resultado: `format:check`, `lint` e `typecheck` limpos; 1306 testes, 1306 passam.

## Etapa 2 — O que SPF, DKIM e DMARC registraram

Bloqueada por: etapa 1.

Ao fim, um cabeçalho em texto vira a frase principal e os selos, nos dois idiomas, num teste que vai de uma ponta à outra.

- [x] 2.1 `eslint.config.mjs` e `test/lint-dom.test.js`: as proibições do ADR-5 em `public/js/cabecalho/**` e nos quatro módulos comuns, com as listas compostas. O teste alimenta cada proibição nova e cada antiga no mesmo arquivo. — RF-09, RNF-02, ADR-5
- [x] 2.2 `public/js/cabecalho/campos.js` e `test/cabecalho-campos.test.js`: campos desdobrados e repetidos, fins de linha misturados, linhas vazias no começo, corpo ignorado, linha solta ignorada e contada com as continuações dela; e a separação de comentários, aspas e palavras de um valor. — RF-04, ADR-1
- [x] 2.3 `public/js/cabecalho/autenticacao.js` e `test/cabecalho-autenticacao.test.js`: servidor com e sem nome, versão, `none` sozinho, maiúsculas, comentários dentro dos resultados, vários DKIM, SPF por `mailfrom` e por `helo`, resultado desconhecido, método que a página não mostra. — RF-05, ADR-8, ADR-9
- [x] 2.4 `public/js/cabecalho/analise.js` e `test/cabecalho-analise.test.js`: o limite conferido antes da leitura, no valor exato e um acima; vazio; texto que não é cabeçalho; e a reunião dos registros. — RF-02, ADR-6
- [x] 2.5 `public/js/cabecalho/textos/{pt,en,tipos}.js`: selos, frase, sentido, aviso de quem afirma, explicação por método e resultado, outros registros, recusas e avisos. — RF-05, RF-06, RF-11, ADR-13
- [x] 2.6 `public/js/cabecalho/apresentacao.js` e `test/cabecalho-apresentacao.test.js`: a frase e o sentido de cada cenário do desenho de referência, comparados por extenso nos dois idiomas; o selo de cada resultado; os outros registros, com o aviso quando um deles traz o método que falta no primeiro; os tetos do ADR-6. — RF-05, RF-06, ADR-6, ADR-8, ADR-13
- [x] 2.7 `test/paridade-textos.test.js`, `test/textos-injecao.test.js` e `test/ajudas/textos.js`: passam a percorrer uma lista de catálogos, e falham se um catálogo de `public/js/` não estiver nela. A cobertura parte das listas de códigos exportadas pelos módulos, nos dois sentidos. — RF-11
- [x] 2.8 `test/cabecalho-veredito.test.js`: nenhuma palavra de veredito nos dois catálogos fora da lista escrita no teste. Controle positivo: uma frase com "este e-mail é seguro" falha. — RF-06, RF-08, ADR-13
- [x] 2.9 `test/ajudas/cabecalhos.js` e `test/cabecalhos-ficticios.test.js`: os cabeçalhos dos testes nascem de um ajudante só, e todo domínio e IP deles é reservado para documentação. — RF-03
- [x] 2.10 Entrada hostil: `dmarc=pass` num segundo campo não vira selo; marcação e caracteres de direção em cada valor mostrado; 1 MB de campos, de dobras, de comentários aninhados e de aspas abertas, cada um abaixo de um segundo. — RF-10, ADR-6, ADR-8, ADR-12
- [x] 2.11 **Portão de qualidade.** Resultado: `format:check`, `lint` e `typecheck` limpos; 1549 testes, 1549 passam.

## Etapa 3 — O caminho da mensagem

Bloqueada por: etapa 2.

- [x] 3.1 `public/js/cabecalho/caminho.js` e `test/cabecalho-caminho.test.js`: quem entregou, quem recebeu e o IP, também quando vêm entre parênteses, entre colchetes ou em IPv6; etapa sem `from`. — RF-07
- [x] 3.2 O horário, no mesmo módulo: fusos numéricos e antigos, ano de dois dígitos, comentário depois do fuso, data que não existe no calendário, fuso desconhecido (sem horário) e falta de horário. — RF-07, ADR-10
- [x] 3.3 As esperas: fusos diferentes, relógio errado, etapa sem horário no meio, e a soma que diz quantas ficaram de fora. — RF-07, ADR-10
- [x] 3.4 O trecho do servidor que registrou o resultado: nome igual, subdomínio, sem correspondência, e o `Received` falso com o nome do provedor. — RF-07, RF-10, ADR-7
- [x] 3.5 `public/js/cabecalho/analise.js`, `apresentacao.js` e `textos/`: o cartão do caminho, com as notas, o texto para leitor de tela nas etapas tracejadas, o teto de 100 etapas e o caso sem nenhum `Received`. Os horários, no formato de cada idioma, com o fuso fixado pelo teste. — RF-07, RF-11, ADR-6, ADR-7
- [x] 3.6 Entrada hostil: 1 MB de `Received` curtos e de datas malformadas, abaixo de um segundo. — RF-10
- [x] 3.7 **Portão de qualidade.** Resultado: `format:check`, `lint` e `typecheck` limpos; 1676 testes, 1676 passam.

## Etapa 4 — Os endereços do remetente

Bloqueada por: etapa 2.

- [x] 4.1 `public/js/cabecalho/enderecos.js` e `test/cabecalho-enderecos.test.js`: nome e endereço, com e sem aspas; vazio, ausente, repetido, mais de um endereço e ilegível. — RF-08, ADR-11
- [x] 4.2 Os textos codificados, no mesmo módulo: as duas codificações da RFC 2047, caractere partido entre dois trechos, conjunto de caracteres desconhecido (mostra o original) e nome codificado com `<endereço>` dentro, que não vira endereço. — RF-04, RF-10, ADR-11
- [x] 4.3 A relação entre domínios: `example.com` e `notexample.com`, maiúsculas, domínio com acento nas duas escritas, irmãos, sufixo compartilhado, subdomínio nos dois sentidos e domínio inválido. — RF-08, ADR-11
- [x] 4.4 `public/js/cabecalho/analise.js`, `apresentacao.js` e `textos/`: o cartão dos endereços e a linha com o assunto e a data da mensagem. — RF-04, RF-08, RF-11, ADR-12
- [x] 4.5 **Portão de qualidade.** Resultado: `format:check`, `lint` e `typecheck` limpos; 1828 testes, 1828 passam.

## Etapa 5 — As páginas no ar

Bloqueada por: etapa 3 e etapa 4.

Um PR só: a página, a aba e a política sem conexões chegam juntas (ADR-16).

### 5A — A página

- [x] 5.1 Completar o desenho de referência com o que ele ainda não mostra: os selos "Não usado", "Neutro", "Regra local" e "Erro", o aviso de resultado em outro registro e o do teto de etapas (apêndice A). — RF-05, ADR-6, ADR-8 Resultado: os quatro selos, os dois avisos, a versão em inglês e o desenho da imagem de compartilhamento, aprovados antes do código.
- [x] 5.2 `public/cabecalho-de-email/index.html` e `public/en/email-header/index.html`: abas, formulário (campo sem `name`), aviso de privacidade, aviso sem JavaScript e os passos do Gmail e do Outlook, com os nomes dos menus conferidos na ajuda oficial nos dois idiomas. — RF-01, RF-02, RF-11
- [x] 5.3 `public/css/cabecalho.css` e, em `public/css/pagina.css`, as abas. — RF-01, RNF-04
- [x] 5.4 `public/js/cabecalho/pagina.js`, `entrada-pt.js`, `entrada-en.js` e `test/cabecalho-pagina.test.js`: analisar, recusar, apagar o resultado anterior, levar o foco ao título ou ao campo, e começar com o campo vazio. `test/ajudas/documento-falso.js` ganha o que faltar. — RF-02, RF-09, ADR-14
- [x] 5.5 O exemplo, no catálogo e em `pagina.js`: guardar e devolver o texto do visitante; os dois exemplos com os mesmos dados lidos. — RF-03, ADR-15
- [x] 5.6 Marcação, `javascript:` e caracteres de direção em cada campo, desenhados no documento falso: só texto, nenhum link. — RF-10, ADR-12
- [x] 5.7 Cada tela igual ao desenho de referência, a 390 e 1280 px, nos dois temas, elemento por elemento: vazio, resultado com DMARC falhando, exemplo guardado, tudo passou, sem registro, servidor sem nome, campo vazio, não reconhecido, grande demais, sem JavaScript e os estados da 5.1. — RF-02, RNF-04 Resultado: 152 de 152 telas iguais (as telas pedidas mais as da 5.1, a 390, 720, 1024 e 1280 px, nos dois temas). A única diferença aceita é a quebra da última linha em parágrafos com texto isolado (ajuste 37 do `design.md`).
- [x] 5.8 Sem rolagem horizontal a 320, 360 e 430 px, nem rótulo quebrado entre 720 e 1300 px; axe sem violação nas quatro páginas, nos dois temas; alto contraste. — RNF-04 Resultado: nenhuma rolagem lateral em 192 telas, de 320 a 1280 px; rótulos em uma linha e sem sobreposição de 320 a 1300 px, com alvo de 44 px ou mais; axe sem violação em 40 telas; no alto contraste emulado, só a aba atual fica sublinhada.

### 5B — As abas, a política e a descoberta

- [x] 5.9 `public/index.html` e `public/en/index.html`: as abas. Fora delas, zero diferença contra a linha de base da 1.1. — RF-01, RNF-07 Resultado: 180 casos, zero diferença de pixel e de estilo calculado fora das abas.
- [x] 5.10 `public/_headers`, as `<meta>` das páginas e `test/cabecalhos.test.js`: a política de cada endereço, com a remoção da herdada; a inicial sem origem nova. — RF-09, RNF-02, ADR-4
- [x] 5.11 `test/modulos-por-pagina.test.js`: as duas entradas novas. — RF-09, RNF-03, ADR-2
- [x] 5.12 `test/pagina-estatica.test.js`: o esqueleto das páginas novas, as abas sem parâmetro e o `aria-current`; o seletor de idioma leva à mesma ferramenta. — RF-01, RF-11
- [x] 5.13 `canonical`, `hreflang`, `og:*`, `public/sitemap.xml` e `test/descoberta.test.js`: quatro endereços. — RF-12
- [x] 5.14 As imagens de compartilhamento: o desenho escolhido antes de gerar; as fontes em `docs/images/`, as imagens em `public/` e `test/imagem-social.test.js`. — RF-12

### 5C — A conferência

- [x] 5.15 `scripts/conferir-hospedagem.mjs`, `test/conferir-hospedagem.test.js`, `test/ajudas/site-falso.js` e `fetch-falso.js`: as regras do `_headers` resolvidas por endereço, com a remoção, e as duas páginas novas. — RF-12, ADR-4
- [x] 5.16 `.github/lighthouse/producao-{mobile,desktop}.json`, o comentário de `.github/workflows/lighthouse.yml` e `test/lighthouse-producao.test.js`: quatro endereços. Registrar aqui o peso e as notas de cada página. — RNF-03 Resultado: nota 100 em desempenho, acessibilidade, boas práticas e SEO nas seis páginas de `public/`, em celular e em desktop. O Lighthouse CI parava na quinta página da pasta; o `maxAutodiscoverUrls: 0` tirou o teto, com teste. Peso no servidor local com compressão: inicial de 127.766 para 128.404 bytes, `/en/` de 126.816 para 127.467, `/cabecalho-de-email/` com 82.643 e `/en/email-header/` com 82.672. Os quatro endereços no ar são medidos na 6.1.
- [x] 5.17 No navegador, com a política da hospedagem: nenhum pedido de rede ao analisar, trocar, recusar e abrir o exemplo; endereço, histórico e armazenamento sem nada; campo vazio ao recarregar, no Chrome e no Firefox. — RF-09 Resultado: nenhum pedido, endereço, histórico e armazenamento sem mudança no Chrome; nenhum pedido e armazenamento vazio também no Firefox 161; campo vazio ao recarregar nos dois. Controle: um `fetch` feito na página é barrado pela política.
- [x] 5.18 NVDA nos dois idiomas: abas, erro, chegada do resultado, selos, etapas tracejadas e navegação por títulos. — RNF-04, ADR-14 Resultado: seis roteiros em cada idioma, com o NVDA 2026.3.2 no Chrome. Tudo é lido na ordem da tela, o erro é ouvido com o foco de volta ao campo e o resultado começa pela frase principal. Um defeito achado e corrigido: a espera e o horário saíam grudados (ajuste 41 do `design.md`).
- [x] 5.19 Revisão humana de todos os textos novos, nos dois idiomas. — RNF-06 Resultado: revisados em 2026-12-14, nos dois idiomas.
- [x] 5.20 `CLAUDE.md` e `docs/stack.md`: o mapa, a proibição de rede e a política por página. — RNF-01
- [x] 5.21 **Portão de qualidade**, com `package.json` e `pnpm-lock.yaml` sem dependência nova desde a etapa 0. — RNF-05 Resultado: `format:check`, `lint` e `typecheck` limpos; 1942 testes, 1942 passam; os dois arquivos sem mudança desde a etapa 0.

## Etapa 6 — Conferir no ar e documentar

Bloqueada por: etapa 5.

- [x] 6.1 O deploy: `pnpm hospedagem:conferir` e o Lighthouse dos quatro endereços, com os números registrados aqui. — RF-12, RNF-03 Resultado (2026-12-14): as 16 conferências passam. No Lighthouse, 100 nas quatro notas em todas as 24 medições (quatro endereços, celular e desktop, três vezes cada). Peso máximo, em bytes, com o limite de 153.600: 151.666 na inicial, 151.316 em `/en/`, 97.724 em `/cabecalho-de-email/` e 97.711 em `/en/email-header/`.
- [x] 6.2 No endereço real: a política recebida pelas duas páginas novas, o redirecionamento sem a barra e a 404 sob cada uma. — RF-09, RF-12, ADR-4 Resultado: as duas páginas e a 404 sob cada uma recebem uma política só, com `connect-src 'none'`; sem a barra, 307 para o endereço com ela.
- [x] 6.3 `README.md` e `README.en.md`: a ferramenta nova, com captura feita do exemplo. As capturas e as animações da página inicial ganham as abas. — RF-11 Resultado: uma seção por README, com uma animação do exemplo, a captura parada para quem prefere menos movimento e a página inteira num bloco recolhido.
- [x] 6.4 Conferir cada RF e RNF contra o que está no ar e registrar os desvios no `design.md`. `status: concluído` nos três arquivos e em `specs/README.md`. — RF-01 a RF-12 Resultado: um desvio, o ajuste 44. No endereço real, nos dois idiomas e a 320 px: nenhum pedido de rede ao analisar, trocar, recusar e abrir o exemplo (um `fetch` de controle é barrado); endereço, histórico e armazenamento sem mudança; parâmetros do endereço ignorados; marcação hostil mostrada como texto; sem rolagem horizontal. As abas funcionam sem JavaScript, e as páginas iniciais não baixam nada da ferramenta nova.
- [x] 6.5 **Portão de qualidade.** Resultado: `format:check`, `lint` e `typecheck` limpos; 1974 testes, 1974 passam.

## Apêndice A — Textos que o desenho de referência não mostra

Em português; o inglês nasce deles. `{dominio}`, `{servidor}` e `{total}` são trocados na hora.

**Explicação por método e resultado:**

| Resultado   | SPF                                                                                                                      | DKIM                                                                                                                                             | DMARC                                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fail`      | `{dominio}` diz que esse servidor não está autorizado a enviar em nome dele. Acontece também com mensagem reencaminhada. | A assinatura de `{dominio}` não confere. A mensagem pode ter mudado no caminho, como em listas de discussão, ou a assinatura pode não ser de lá. | (no desenho)                                                                                                                                                                             |
| `none`      | O servidor não encontrou um registro SPF para `{dominio}`.                                                               | A mensagem não estava assinada.                                                                                                                  | O servidor anotou que não encontrou um registro DMARC para `{dominio}`. Em e-mail interno de empresa, isso pode aparecer mesmo com o registro publicado: confira em “Verificar domínio”. |
| `neutral`   | `{dominio}` não afirma se esse servidor pode enviar em nome dele.                                                        | Havia uma assinatura, mas o servidor não a aprovou nem a reprovou.                                                                               | (não existe no DMARC: não reconhecido)                                                                                                                                                   |
| `policy`    | Uma regra do próprio servidor mudou o resultado do SPF.                                                                  | A mensagem estava assinada, mas o servidor não aceitou algo na assinatura.                                                                       | (não existe no DMARC: não reconhecido)                                                                                                                                                   |
| `temperror` | O servidor teve um erro passageiro e não concluiu a verificação.                                                         | (o mesmo)                                                                                                                                        | (o mesmo)                                                                                                                                                                                |
| `permerror` | O registro SPF de `{dominio}` tem um erro que impede a verificação.                                                      | Um erro na assinatura ou na chave impediu a verificação.                                                                                         | Um erro, como um registro DMARC malformado, impediu a verificação.                                                                                                                       |

**Frase e sentido:**

- Só `none` depois do nome do servidor: "`{servidor}` registrou que não fez nenhuma verificação". Sentido: "Isso não quer dizer que SPF, DKIM ou DMARC falharam."

**Avisos:**

- Método ausente no primeiro registro e presente em outro: "O primeiro registro não traz este resultado. Outro, escrito por `{servidor}`, traz: veja em “Outros registros”."
- Mais de 100 etapas: "Mostrando as 100 etapas mais recentes, de {total}."
- Nenhuma etapa com o nome do servidor que registrou: "Nenhuma etapa traz o nome do servidor que registrou o resultado. Todas podem ter sido escritas por quem enviou. Horários no fuso deste aparelho."
- Etapa depois de uma sem horário: "A etapa anterior está sem horário."
- Etapa tracejada, só para leitor de tela: "Pode ter sido escrita por quem enviou."

**Escritos na etapa 2, para casos que faltavam:**

- O primeiro registro não traz nenhum dos três métodos: "`{servidor}` não registrou SPF, DKIM nem DMARC". Sem nome: "Um servidor que não se identificou não registrou SPF, DKIM nem DMARC". Sentido: o mesmo de quando não há registro.
- DMARC falhou, e só um dos outros passou por outro domínio: "O SPF passou por `{outro}`, e não pelo domínio que aparece no remetente, `{dominio}`." Cada um por um domínio: "O SPF passou por `{spf}` e o DKIM por `{dkim}`, e não pelo domínio que aparece no remetente, `{dominio}`."
- O primeiro registro não traz nenhum dos três, e outro traz. Sentido: "O primeiro registro não traz nenhum dos três, mas outro traz: veja em “Outros registros”."
- Registro com aspas ou parênteses que não fecham, e método que falta nele. Sentido: "Este registro tem aspas ou parênteses que não fecham, e o que vem depois deles não foi lido." Explicação: "Não foi possível saber: o registro tem aspas ou parênteses que não fecham, e o resto dele não foi lido."
- Resultado sem o domínio: a frase do método diz "o domínio usado no envio" (SPF) ou "o domínio do remetente" (DMARC).
- Várias assinaturas e nenhuma passou: "Nenhuma das assinaturas passou na verificação." Assinatura sem domínio: "Domínio não informado: falhou".
- Outro registro com resultado que não passou: "DKIM falhou (`dkim=fail`) para `{dominio}`", porque "por" daria a ideia de causa.
- Tetos: "Mostrando 20 dos {total} outros registros." e "Mostrando 20 das {total} assinaturas DKIM."
- Uma linha só fora da leitura: "1 linha não foi reconhecida e ficou de fora."

**Escritos na etapa 3, para casos que faltavam:**

- Nenhum servidor identificado registrou o resultado: "O texto não traz o nome de um servidor que tenha registrado o resultado. Todas as etapas podem ter sido escritas por quem enviou. Horários no fuso deste aparelho."
- Horário que não se lê: "Não foi possível ler o horário que este servidor registrou."
- De quem recebeu, sem o IP: "recebeu de {servidor}". Sem o nome nem o IP: "não diz de quem recebeu". Quem recebeu não aparece: "Servidor não identificado".
- Espera de menos de um segundo: "menos de 1 s depois". Nenhuma espera conhecida: "Espera total: desconhecida". Uma etapa só de fora: "sem contar 1 etapa de espera desconhecida".

**Endereços:**

- Mais de um endereço no campo: "O campo traz {total} endereços. Por isso não foi comparado."
- Ilegível: "Não foi possível ler um endereço neste campo. Por isso não foi comparado."

**Escritos na etapa 4, para casos que faltavam:**

- Remetente sem nome: "O campo traz só o endereço, sem um nome. Ele também é escrito por quem envia: é o DMARC que confere o domínio."
- `From` ausente: "O texto colado não traz este campo. Toda mensagem tem um: pode ser que só parte do cabeçalho tenha sido copiada."
- `Return-Path` ausente: "O texto colado não traz este campo. Quem costuma escrevê-lo é o servidor que entrega a mensagem na caixa de entrada."
- Subdomínio no outro sentido: "`{remetente}`, o domínio do remetente, fica dentro de `{dominio}`."
- Domínio que não se compara: "O que vem depois do `@` não é um nome de domínio válido. Por isso não foi comparado."
- Remetente que não serve de comparação: "Não foi comparado: falta no `From` um endereço só, com um nome de domínio válido."
- Mais de 20 endereços num campo: "Mostrando 20 dos {total} endereços do campo `{campo}`."
- Linha da mensagem sem o assunto: "Mensagem de {data}".

**Escrito na etapa 5, para um caso que faltava:**

- Registro que não traz o nome do servidor, no aviso de quem afirma: "Este resultado só vale se foi escrito pelo seu provedor de e-mail, e o registro não traz o nome do servidor para conferir. Quem envia também consegue escrever um registro desses na mensagem."
