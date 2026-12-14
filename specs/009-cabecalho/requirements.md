---
feature: Cabeçalho — cole o cabeçalho de um e-mail e entenda quem o enviou, sem nada sair do navegador
status: em andamento
date: 2026-12-13
related: [006-pagina, 007-hospedagem, 008-ingles]
origin: concepção
---

# 009 — Cabeçalho

## Contexto e problema

Issue de acompanhamento: [#98](https://github.com/ryanvmorais/dmarc-facil/issues/98).

O DMARC Fácil responde a uma pergunta de quem cuida de um domínio: "alguém pode enviar e-mail em nome dele?". Quem **recebe** um e-mail estranho tem outra pergunta, "esta mensagem veio mesmo de quem diz?", e a resposta está no cabeçalho da mensagem: o que o servidor de quem recebeu registrou sobre SPF, DKIM e DMARC, por quais servidores ela passou e para onde vão as respostas. O cabeçalho é texto técnico, longo e em inglês, e quem mais precisa dele é quem menos sabe lê-lo.

Ele também é dado pessoal: traz endereços de quem enviou e de quem recebeu, o assunto, nomes de servidores e, às vezes, o IP de uma pessoa. Por isso a leitura acontece toda no navegador, numa página que **não consegue** abrir conexão com ninguém.

Três fatos dos padrões moldam esta spec:

- **O `Authentication-Results` pode ser forjado.** Quem envia pode escrever um com o nome do servidor de quem recebe; cabe a esse servidor apagar o falso (RFC 8601, seções 5 e 7.1). A página não tem como saber se ele apagou, então mostra **quem afirma** cada resultado, e não só o resultado.
- **A ordem dos campos é indício, não prova.** Cada servidor acrescenta os seus campos no topo, mas alguns reordenam o que já havia (RFC 8601, seção 7.3).
- **Saber se dois domínios são da mesma organização exige DNS.** A RFC 9989, que define o DMARC desde maio de 2026, descobre o domínio da organização por consultas (seção 4.10). Sem consulta, a página só afirma o que os nomes mostram.

Decisões de projeto (2026-12-13), que esta spec registra e não reabre:

- A ferramenta tem **endereço próprio**, `/cabecalho-de-email/` e `/en/email-header/`, com cara de aba: links comuns entre as duas ferramentas, sem troca de conteúdo por script. A política de segurança vale por página, e só uma página separada pode proibir toda conexão: a da verificação de domínio precisa dos dois resolvedores DoH.
- As abas se chamam "Verificar domínio" e "Analisar cabeçalho"; em inglês, "Check a domain" e "Analyze a header".
- A frase principal conta o que foi registrado. Não há veredito de "seguro" nem de "golpe", porque quem aplica um golpe pode passar nas três verificações com um domínio próprio.
- O cabeçalho colado nunca vai para o endereço da página. Por isso trocar de idioma começa do campo vazio.

Regras do projeto que pesam aqui (`CLAUDE.md`): dado de terceiros entra na página só com `textContent`; módulo puro não carrega frase; o idioma é o endereço; o endereço público tem uma fonte só; sem log e sem rastreador; sem build e sem dependência de runtime.

## Objetivos

- **Entender um e-mail recebido** sem conhecer o formato: o que SPF, DKIM e DMARC registraram, quem registrou, por onde a mensagem passou e se os endereços do remetente combinam.
- **Privacidade que qualquer pessoa confere**: a página é proibida pela própria política de segurança de abrir conexões, e o código é aberto.
- **Não afirmar o que não se sabe**: cada resultado diz quem o afirmou, e cada sinal diz o que ele não prova.
- **As duas ferramentas juntas**, uma a um clique da outra, sem que a página inicial fique mais pesada por causa da nova.
- **Português e inglês equivalentes**, desde o primeiro dia.

## Não-objetivos

- **Consultar qualquer coisa fora do navegador**: dono ou lugar de um IP, listas de bloqueio, DNS do remetente.
- **Conferir a assinatura DKIM ou refazer o SPF**: exigiriam o corpo da mensagem e o DNS. A página lê o que já foi registrado.
- **Detectar domínio parecido** (letra trocada, caractere semelhante).
- **Interpretar notas de filtro de spam** e campos próprios de cada provedor (`X-…`).
- **Abrir arquivo** (`.eml`, `.msg`) ou ler o corpo e os anexos.
- **Copiar, baixar ou compartilhar o resultado.**
- **Levar o domínio do remetente para a verificação de domínio**: iria no endereço e chegaria à hospedagem.
- **Interpretar o ARC** (RFC 8617, experimental). Um campo ARC não muda os selos nem a frase principal.
- **Dar veredito** ou nota de risco.

## Personas

- Como **pessoa que recebeu um e-mail suspeito**, quero colar o cabeçalho e entender, em português, o que foi verificado e o que chama atenção, sem achar que "passou" quer dizer "pode confiar".
- Como **quem cuida do e-mail de um domínio**, quero ver qual verificação falhou, para qual domínio, e onde a mensagem demorou.
- Como **pessoa preocupada com privacidade**, quero saber, antes de colar, que o texto não sai do meu computador, e poder conferir isso.
- Como **quem ainda não tem um cabeçalho em mãos**, quero ver um exemplo pronto.
- Como **leitor de tela**, quero saber quando o resultado chegou e percorrê-lo por títulos.
- Como **dev que lê o repositório**, quero ver como se lê um cabeçalho de forma defensiva, com testes de entrada hostil.

## Requisitos funcionais

### RF-01 — Duas ferramentas, dois endereços

- **Given** a página inicial ou a de cabeçalho, em qualquer idioma
  **When** o visitante a abre
  **Then** vê as duas abas, com a da página atual marcada por `aria-current="page"`, e a outra é um link comum para a outra ferramenta no mesmo idioma.
- **Given** o JavaScript desligado
  **When** o visitante usa as abas
  **Then** elas funcionam, e a página de cabeçalho explica que a leitura precisa de JavaScript porque acontece no navegador.
- **Given** um domínio digitado na página inicial, ou um cabeçalho colado na outra
  **When** o visitante troca de aba
  **Then** o link não leva nada do que foi digitado.

### RF-02 — Colar e analisar

- **Given** a página de cabeçalho
  **When** é aberta
  **Then** traz um campo de várias linhas com rótulo visível, o botão de analisar, o botão de exemplo, a instrução de onde achar o cabeçalho no Gmail e no Outlook, e, junto do botão, o aviso de que o texto não sai do navegador.
- **Given** um cabeçalho no campo
  **When** o visitante aciona o botão
  **Then** o resultado aparece na mesma página, a tela vai até ele e a chegada é anunciada ao leitor de tela.
- **Given** o campo vazio ou só com espaços
  **When** o visitante aciona o botão
  **Then** vê o erro ligado ao campo, e nenhum resultado é desenhado.
- **Given** um texto que não é cabeçalho (uma frase, só o corpo da mensagem)
  **When** é analisado
  **Then** a página diz que não reconheceu um cabeçalho e mostra de novo como copiá-lo, sem selos.
- **Given** um texto acima do limite de tamanho fixado no design
  **When** é analisado
  **Then** é recusado com uma mensagem que diz o limite, antes de qualquer leitura; o texto nunca é cortado em silêncio.
- **Given** um resultado na tela
  **When** outro cabeçalho é analisado ou uma recusa acontece
  **Then** o resultado anterior sai: nunca ficam à vista dados de duas mensagens.

### RF-03 — Exemplo

- **Given** o campo vazio
  **When** o visitante aciona "Ver um exemplo"
  **Then** o campo recebe um cabeçalho fictício, identificado como exemplo, e o resultado dele aparece.
- **Given** um texto do visitante no campo
  **When** ele aciona o exemplo
  **Then** o texto dele não é perdido sem que ele tenha como voltar atrás.
- **Given** o cabeçalho de exemplo
  **When** é lido
  **Then** só tem domínios e IPs reservados para documentação (`example.com`, `192.0.2.0/24` e equivalentes).

### RF-04 — Ler o cabeçalho

- **Given** um campo dobrado em várias linhas (RFC 5322, seção 2.2.3)
  **When** é lido
  **Then** as linhas viram um valor só.
- **Given** um campo repetido (`Received`, `Authentication-Results`)
  **When** é lido
  **Then** todas as ocorrências são guardadas, na ordem em que aparecem.
- **Given** a mensagem inteira colada, com o corpo
  **When** é lida
  **Then** só o que vem antes da primeira linha vazia depois dos campos é usado, e a página diz que o corpo foi ignorado.
- **Given** linhas vazias antes do primeiro campo, ou fins de linha `CRLF`, `LF` ou misturados
  **When** o texto é lido
  **Then** o resultado é o mesmo do texto sem essas diferenças.
- **Given** a tela "Mostrar original" do Gmail copiada inteira, com o resumo acima do cabeçalho
  **When** é lida
  **Then** o resumo é pulado, o resultado é o do cabeçalho, e as linhas puladas contam como não reconhecidas.
- **Given** uma linha que não é campo nem continuação
  **When** é encontrada no meio do cabeçalho
  **Then** é ignorada e contada, a leitura continua, e a página avisa que houve linhas não reconhecidas.
- **Given** nomes e assuntos codificados (RFC 2047)
  **When** são mostrados
  **Then** aparecem decodificados; se a decodificação falha, aparece o texto original.

### RF-05 — O que SPF, DKIM e DMARC registraram

- **Given** um `Authentication-Results`
  **When** o resultado é mostrado
  **Then** há um selo para cada um dos três, com o resultado registrado, o domínio a que ele se refere, o nome do servidor que o afirmou e a explicação em linguagem simples do que aquilo quer dizer.
- **Given** mais de um `Authentication-Results`
  **When** o resultado é mostrado
  **Then** os selos vêm do primeiro de cima, e os outros aparecem à parte, cada um com o servidor que o escreveu e o aviso de que podem ter sido escritos no caminho ou pelo próprio remetente.
- **Given** qualquer resultado de autenticação na tela
  **When** é lido
  **Then** a página diz que mesmo o primeiro só vale se o nome do servidor for o do provedor de quem recebeu a mensagem.
- **Given** um `Authentication-Results` sem o nome do servidor
  **When** é mostrado
  **Then** a página diz que o servidor não se identificou, e os resultados continuam legíveis.
- **Given** mais de uma assinatura DKIM no mesmo campo
  **When** é mostrado
  **Then** todas são listadas com o seu domínio, e o selo é "passou" se ao menos uma passou.
- **Given** um método ausente do campo, ou nenhum `Authentication-Results`
  **When** é mostrado
  **Then** a página diz que não há registro daquele resultado no texto colado, nunca que ele falhou.
- **Given** um resultado fora dos previstos na RFC 8601
  **When** é mostrado
  **Then** aparece como veio, marcado como não reconhecido, e não conta como "passou".

### RF-06 — A frase principal

- **Given** um cabeçalho lido
  **When** o resultado aparece
  **Then** começa por uma frase que conta o que foi registrado e por quem, no modelo "`mx.example.org` registrou: SPF passou, DKIM passou, DMARC falhou".
- **Given** os três resultados como "passou"
  **When** a frase aparece
  **Then** vem junto de que isso confirma o domínio do remetente, e não que a mensagem seja confiável.
- **Given** qualquer combinação de resultados e sinais, nos dois idiomas
  **When** a página os descreve
  **Then** nunca afirma que o e-mail é seguro, legítimo, falso ou golpe.

### RF-07 — O caminho da mensagem

- **Given** os campos `Received`
  **When** o caminho é mostrado
  **Then** aparece do primeiro servidor ao último, com o nome de quem entregou, o de quem recebeu, o horário e a espera desde a etapa anterior, e a espera total.
- **Given** horários em fusos diferentes
  **When** a espera é calculada
  **Then** o fuso de cada um é considerado.
- **Given** uma etapa com horário anterior ao da etapa de antes
  **When** a espera é mostrada
  **Then** a página explica que o relógio de um dos servidores pode estar errado, e não mostra tempo negativo nem soma essa etapa como espera.
- **Given** um `Received` sem horário, ou com horário ilegível
  **When** o caminho é mostrado
  **Then** a etapa aparece, com a espera como desconhecida, e nenhuma espera é inventada.
- **Given** o caminho na tela
  **When** é lido
  **Then** a página diz que as etapas anteriores ao provedor de quem recebeu podem ter sido escritas por quem enviou.
- **Given** nenhum `Received`
  **When** o resultado é mostrado
  **Then** a página diz que o texto colado não traz o caminho.

### RF-08 — Os endereços do remetente

- **Given** `From`, `Return-Path` e `Reply-To`
  **When** são mostrados
  **Then** cada um aparece com a explicação do que é, e, no `From`, o nome de exibição fica separado do endereço, com o aviso de que o nome é livre: quem envia escreve o que quiser.
- **Given** o domínio do `Return-Path` ou do `Reply-To` e o do `From`
  **When** são comparados, sem diferenciar maiúsculas
  **Then** a relação é "mesmo domínio", "subdomínio" (um termina no outro, num ponto) ou "diferente", e nunca "suspeito".
- **Given** um domínio "diferente"
  **When** é mostrado
  **Then** a explicação diz que é comum em newsletters e centrais de atendimento, o que conferir, e que isso sozinho não prova golpe.
- **Given** dois domínios que só compartilham o final (`a.example.com` e `b.example.com`, ou `exemplo.com.br` e `outro.com.br`)
  **When** são comparados
  **Then** são "diferentes", e a página não afirma que são da mesma organização.
- **Given** um `Return-Path` vazio (`<>`), usado em avisos automáticos
  **When** é mostrado
  **Then** é explicado como tal, sem comparação.
- **Given** um dos campos ausente, repetido ou sem endereço legível
  **When** é mostrado
  **Then** a página diz isso, e não compara.

### RF-09 — Nada sai do navegador

- **Given** a página de cabeçalho nos dois idiomas
  **When** é servida
  **Then** a política de segurança que o navegador aplica tem `connect-src 'none'`, sem nenhuma origem externa.
- **Given** um cabeçalho colado, analisado, trocado ou apagado
  **When** a rede é observada
  **Then** nenhum pedido parte da página por causa disso.
- **Given** qualquer uso da página
  **When** o endereço, o histórico e o armazenamento do navegador são lidos
  **Then** não há neles nada do cabeçalho, e a página não grava `localStorage`, `sessionStorage`, `IndexedDB` nem cookie.
- **Given** um cabeçalho no campo
  **When** o visitante recarrega a página ou troca de idioma
  **Then** encontra o campo vazio.
- **Given** um endereço com parâmetros (`?dominio=`, `?cabecalho=`) montado por qualquer pessoa
  **When** a página de cabeçalho é aberta com ele
  **Then** nada é preenchido.

### RF-10 — Conteúdo hostil

- **Given** um cabeçalho com marcação, `<script>`, `javascript:` ou atributos de evento em qualquer campo
  **When** é mostrado
  **Then** aparece como texto puro.
- **Given** um domínio, endereço ou IP vindo do cabeçalho
  **When** é mostrado
  **Then** não vira link.
- **Given** caracteres de controle ou de direção de texto num nome, assunto ou domínio
  **When** são mostrados
  **Then** não alteram a ordem nem escondem o texto ao redor.
- **Given** um texto montado para ser lento de ler (milhares de campos, dobras, comentários aninhados ou aspas abertas), dentro do limite de tamanho
  **When** é analisado
  **Then** a leitura termina sem travar a página.

### RF-11 — Português e inglês

- **Given** a página de cabeçalho em português e em inglês
  **When** são comparadas
  **Then** têm a mesma estrutura, e o mesmo cabeçalho dá os mesmos selos, etapas e relações entre domínios: só o texto muda.
- **Given** o seletor de idioma
  **When** é usado na página de cabeçalho
  **Then** leva à página de cabeçalho do outro idioma, sem nada do que foi colado.
- **Given** os textos da ferramenta nova
  **When** o CI roda
  **Then** a paridade entre os idiomas e a cobertura de cada código emitido são conferidas, como nos catálogos que já existem.

### RF-12 — Descoberta, hospedagem e conferência

- **Given** as duas páginas novas
  **When** o `<head>` é lido
  **Then** cada uma tem `canonical`, `hreflang` recíproco, `og:*`, título e descrição próprios, derivados da rota do `wrangler.json`, e o `sitemap.xml` lista as quatro páginas.
- **Given** o deploy feito
  **When** a conferência do que está no ar roda
  **Then** confere também as duas páginas novas: conteúdo, cabeçalhos e a política sem conexões.

## Requisitos não-funcionais

### RNF-01 — Qualidade

o portão (`format:check`, `lint`, `typecheck`, `test`) fica verde; a leitura do cabeçalho mora em módulos puros, sem DOM, rede nem frase.

### RNF-02 — Segurança

a regra de lint de `public/**` e o `criar` de `dom.js` continuam sem exceção; a política da página inicial não ganha origem nova, e a da página de cabeçalho não tem nenhuma.

### RNF-03 — Desempenho

as quatro páginas e as 404 ficam abaixo de 150 KB transferidos, com acessibilidade 1 e as outras notas do Lighthouse ≥ 0,95, como hoje. A página inicial não baixa módulo, texto nem folha de estilo que só a ferramenta nova usa, e vice-versa.

### RNF-04 — Acessibilidade

tudo operável por teclado; selo e relação entre domínios nunca dependem só da cor; conferida com o NVDA nos dois idiomas e a 320 px de largura, sem rolagem horizontal da página.

### RNF-05 — Sem dependência nova

zero pacote de runtime e zero passo de build. Uma biblioteca de leitura de cabeçalho serve de referência, não entra no repositório.

### RNF-06 — Texto

claro para quem nunca viu um cabeçalho, com o termo técnico ao lado da explicação, e revisado por uma pessoa nos dois idiomas antes do merge.

### RNF-07 — A página atual não muda

fora as abas, a verificação de domínio mostra e faz o mesmo de antes, nos dois idiomas.

## Perguntas em aberto

Nenhuma.

## Perguntas resolvidas

1. **Comparar domínios sem lista de sufixos públicos?** Sim: mesmo domínio, subdomínio ou diferente (RF-08). A resposta exata depende de DNS, e a lista completa pesaria na página e envelheceria.
2. **Qual `Authentication-Results` vale?** O primeiro de cima alimenta os selos, porque os servidores acrescentam no topo; todos aparecem, com quem os escreveu (RF-05).
3. **Dar um veredito?** Não: a frase principal conta o que foi registrado (RF-06).
4. **Levar o domínio do `From` à verificação de domínio?** Não: ele iria no endereço e chegaria à hospedagem (RF-09).
5. **Exemplo pronto?** Sim, fictício (RF-03).
6. **Copiar ou baixar o resultado?** Não: ele traz endereços de pessoas (não-objetivos).

## Testes

1. **A leitura tem teste unitário** por módulo, com cabeçalhos montados no próprio teste: dobras, repetição, corpo colado, fins de linha, linha solta, RFC 2047 (RF-04).
2. **Cada afirmação de resultado é testada**: vários `Authentication-Results`, servidor não identificado, duas assinaturas DKIM, método ausente e valor desconhecido (RF-05).
3. **O tempo é testado** com fusos diferentes, relógio errado e horário ausente (RF-07).
4. **A comparação de domínios é testada** com os pares que enganam: `example.com` e `notexample.com`, maiúsculas, irmãos sob o mesmo pai e sufixo compartilhado (RF-08).
5. **Entrada hostil é testada, não presumida**: marcação em cada campo mostrado, caracteres de direção, texto no limite de tamanho e acima dele, e entradas montadas para serem lentas (RF-02, RF-10).
6. **A promessa de privacidade é testada**: a política sem conexões nas duas páginas, e nenhum uso de rede, armazenamento ou endereço no código que elas carregam, com controle positivo (RF-09).
7. **As frases proibidas são testadas** nos dois idiomas: nenhuma afirma que a mensagem é "segura", "legítima", "falsa" ou "golpe"; a negação ("isso sozinho não prova golpe") é permitida (RF-06, RF-08).
8. **Nenhum cabeçalho real entra no repositório**: exemplo e testes usam só domínios e IPs de documentação (RF-03).
9. **O portão de qualidade é a última tarefa de cada etapa**, com o resultado real registrado.
