# <img align="absmiddle" alt="Logotipo do DMARC Fácil: uma chave com um D no anel" src="docs/images/dmarc-facil-dmarc-spf-dkim-checker-title-logo.svg" width="36"> DMARC Fácil

**Português (Brasil)** · [English](README.en.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2024-F7DF1E?logo=javascript&logoColor=black)
![runtime deps](https://img.shields.io/badge/runtime%20deps-0-brightgreen)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/dmarc-facil/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/dmarc-facil/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**O DMARC Fácil é um verificador de DMARC, SPF e DKIM que roda no navegador: você digita o domínio, ele consulta o DNS, explica cada registro em linguagem simples, em português ou em inglês, e diz qual é o próximo passo para o seu e-mail deixar de ser falsificado. Ele também lê o cabeçalho de um e-mail que você recebeu e mostra o que foi registrado sobre o remetente e por onde a mensagem passou.**

**Use agora:** [dmarc-facil.ryanmorais.com.br](https://dmarc-facil.ryanmorais.com.br) para verificar um domínio, ou [a análise de cabeçalho](https://dmarc-facil.ryanmorais.com.br/cabecalho-de-email/) para entender um e-mail que você recebeu. Não precisa instalar nada nem criar conta.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/dmarc-facil-dmarc-spf-dkim-checker-hero.png">
  <img alt="Animação do DMARC Fácil em cinco passos: digitar example.com, clicar em Verificar, a espera das três consultas, os três selos e a escada do DMARC em p=quarantine com o próximo passo em p=reject e o cartão do SPF com o erro do +all" src="docs/images/dmarc-facil-dmarc-spf-dkim-checker-demo.gif">
</picture>

_Uma verificação do começo ao fim na página real, rodando o código deste repositório, com um domínio de exemplo (`example.com`, com registros DNS montados para mostrar cada tipo de alerta)._

Quem pesquisa "verificar DMARC" ou "meu e-mail cai no spam" encontra, quase sempre, ferramentas em inglês que mostram o registro e deixam o resto por conta de quem lê. Aqui cada registro vem explicado, com o estado de cada parte e a escada do DMARC (`p=none`, `p=quarantine`, `p=reject`) mostrando em que degrau o domínio está e o que fazer para subir.

Do outro lado está quem recebe uma mensagem estranha. As pistas ficam no cabeçalho do e-mail, um texto técnico que o programa de e-mail esconde. A análise de cabeçalho o explica: qual servidor anotou cada resultado, se a sua resposta iria para outro domínio e quais etapas do caminho podem ter sido escritas por quem enviou.

O verificador é feito para donos de site, desenvolvedores e agências pequenas, no Brasil ou fora dele; a análise de cabeçalho, para qualquer pessoa que recebeu um e-mail e quer entender de onde ele veio. É JavaScript puro, sem build e sem dependência de runtime, e não tem servidor: a verificação consulta o DNS público direto do seu navegador, e a análise de cabeçalho não abre nenhuma conexão. Segue o tema claro ou escuro do sistema. As duas ferramentas têm dois idiomas: português em [dmarc-facil.ryanmorais.com.br](https://dmarc-facil.ryanmorais.com.br) e inglês em [/en/](https://dmarc-facil.ryanmorais.com.br/en/), com o seletor PT/EN no cabeçalho e no rodapé.

> **Status:** no ar em [dmarc-facil.ryanmorais.com.br](https://dmarc-facil.ryanmorais.com.br). Verifica o DMARC, o SPF e o DKIM de um domínio e lê o cabeçalho de um e-mail, e as duas coisas rodam inteiras no navegador de quem usa.

<details>
<summary>Ver a página inteira do resultado</summary>

![Verificador de DMARC, SPF e DKIM: resultado do DMARC Fácil para example.com, com os três selos no topo, a escada do DMARC (domínio em p=quarantine, próximo passo em p=reject, ressalva de pct=50) e os cartões de DMARC (Atenção, com um aviso), SPF (Problema, com um erro) e DKIM (OK, com uma informação e as chaves de dois seletores)](docs/images/dmarc-facil-dmarc-spf-dkim-checker-full-page.png)

_A página inteira com um domínio de exemplo (`example.com`, com registros montados para mostrar cada tipo de alerta): o DMARC está em `p=quarantine` com `pct=50` (aviso), o SPF termina em `+all` (erro) e o DKIM tem uma chave de 1024 bits do Resend, que o provedor não deixa trocar (informação)._

</details>

## O que ele verifica

- **DMARC:** acha o registro, lê as tags e diz em que degrau da escada o domínio está (`p=none`, `p=quarantine` ou `p=reject`) e o que fazer para subir.
- **SPF:** lê o registro, segue os `include` e o `redirect`, conta as consultas DNS (o limite é 10) e aponta o que está errado.
- **DKIM:** procura a chave em 15 seletores comuns e nos que você digitar, e mede o tamanho da chave.
- **Cada achado** vem com uma frase dizendo o que significa e o que fazer.
- **Cabeçalho de e-mail:** lê o que SPF, DKIM e DMARC registraram numa mensagem recebida, os endereços do remetente e o caminho por onde ela passou. Os detalhes estão em [Analisar o cabeçalho de um e-mail](#analisar-o-cabeçalho-de-um-e-mail).

Como a ferramenta foi construída, uma etapa por vez, está em [`specs/`](specs/).

## Como ler o resultado

Na verificação de um domínio, a página mostra três cartões, um para cada registro (DMARC, SPF e DKIM), e a escada do DMARC. Cada cartão leva um selo com uma palavra, para que a cor não seja a única pista, e os três selos aparecem juntos no topo do resultado:

<img alt="DMARC Fácil: os quatro selos de um cartão, OK, Atenção, Problema e Não verificado, cada um com um ícone, uma palavra e uma cor" src="docs/images/dmarc-facil-dmarc-spf-dkim-checker-badges.png" width="392">

- **OK:** o registro existe e não tem nada a corrigir.
- **Atenção:** o registro funciona, mas pode ficar mais seguro ou mais claro. No DKIM, também aparece quando a chave não foi encontrada nos seletores tentados.
- **Problema:** o registro tem um erro que impede a proteção de funcionar, ou não existe.
- **Não verificado:** a consulta não terminou ou o resolvedor não respondeu.

A **escada** mostra em que degrau o seu DMARC está (`p=none`, `p=quarantine` ou `p=reject`) e marca o seguinte com a etiqueta "Próximo passo". Cada achado vem com uma frase dizendo o que significa e o que fazer, e com uma etiqueta de gravidade:

- **Erro:** impede a proteção de funcionar e deixa o cartão em "Problema".
- **Aviso:** o registro funciona, mas há um próximo passo para deixá-lo mais seguro; deixa o cartão em "Atenção".
- **Informação:** contexto, sem nada a fazer; não muda o selo.

## Analisar o cabeçalho de um e-mail

Recebeu uma mensagem estranha e quer saber se ela veio mesmo de quem diz? Todo e-mail carrega um cabeçalho, um texto técnico que o programa de e-mail esconde. Cole esse texto em [Analisar cabeçalho](https://dmarc-facil.ryanmorais.com.br/cabecalho-de-email/) e leia, em linguagem simples, o que ele conta:

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/dmarc-facil-email-header-analyzer-result.png">
  <img alt="Animação da análise de cabeçalho do DMARC Fácil em cinco passos: o campo vazio, o cabeçalho colado e o botão Analisar, a frase principal com os selos de DMARC (Falhou), SPF e DKIM (Passou), os endereços do remetente com a resposta indo para outro domínio e o caminho da mensagem por três servidores" src="docs/images/dmarc-facil-email-header-analyzer-demo.gif">
</picture>

_Uma análise do começo ao fim na página real, com o exemplo que ela mesma oferece ("Ver um exemplo"): uma mensagem fictícia, com domínios e IPs reservados para documentação._

- **O que foi registrado:** o resultado de SPF, DKIM e DMARC anotado na mensagem, com o domínio de cada um e o nome do servidor que o anotou.
- **Os endereços do remetente:** quem diz que enviou, para onde vai a sua resposta e para onde voltam os avisos de erro, e se os domínios são os mesmos.
- **O caminho da mensagem:** os servidores por onde ela passou, com o horário e a espera de cada etapa, e quais etapas podem ter sido escritas por quem enviou.

A página mostra onde achar o cabeçalho no Gmail e no Outlook. Ela conta o que foi registrado e por quem, e nunca diz que um e-mail é seguro ou que é golpe: quem aplica um golpe também pode passar nas três verificações, com um domínio próprio.

<details>
<summary>Ver a página inteira da análise</summary>

![Página de análise de cabeçalho do DMARC Fácil com o exemplo: o campo com o texto colado, a frase principal, o que foi registrado, os endereços do remetente (a resposta vai para outro domínio) e o caminho da mensagem por três servidores, com 2 min 44 s de espera total](docs/images/dmarc-facil-email-header-analyzer-full-page.png)

_A página inteira com o mesmo exemplo: o SPF e o DKIM passaram por `example.net`, mas o remetente que aparece é `example.com`, e por isso o DMARC falhou._

</details>

## Privacidade e uso

- **O cabeçalho colado não sai do navegador.** Ele traz dados pessoais, e por isso a página que o lê é proibida de abrir qualquer conexão (`connect-src 'none'`, na política de segurança). O texto também não vai para o endereço, para o histórico nem para o armazenamento do navegador.
- **A consulta do domínio sai do seu navegador.** O domínio vai a um resolvedor DNS-over-HTTPS público (Cloudflare ou Google), que enxerga o domínio e o seu endereço IP. Nenhum servidor do projeto recebe o que você digita, e o projeto não guarda log de domínios.
- **Só DNS público.** A ferramenta lê registros que qualquer pessoa pode consultar. Ela não escaneia, não conecta e não envia nada ao servidor do domínio verificado.
- **Sem rastreador.** A página não carrega script, fonte nem imagem de terceiros. Ela é servida pela Cloudflare, que mede o acesso apenas de forma agregada.
- **DKIM:** o seletor é escolha de quem envia o e-mail e o DNS não permite listá-los. Por isso a página procura em seletores comuns e diz "não encontrei nesses seletores", nunca "você não tem DKIM". Você também pode informar o seu seletor.

## DMARC Fácil e outras ferramentas

|                         | DMARC Fácil                                                                        | [MXToolbox](https://mxtoolbox.com/SuperTool.aspx)                                                      | [EasyDMARC](https://easydmarc.com/tools/domain-scanner)                                        |
| ----------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Registros por consulta  | DMARC, SPF e DKIM numa página só                                                   | O relatório Email Health junta DMARC e SPF, sem o DKIM; as ferramentas avulsas são separadas           | O Domain Scanner junta os três; as ferramentas avulsas são separadas                           |
| DKIM                    | Procura em 15 seletores comuns e aceita o seu                                      | Exige que você informe o seletor                                                                       | Campo de seletor e "detectar seletores", por seletores predefinidos e relatórios já vistos     |
| Próximo passo do DMARC  | Escada `none` → `quarantine` → `reject`, com o degrau atual marcado                | Marca `p=none` como falha, sem mostrar os degraus                                                      | Aconselha subir para `reject`, com botão para a plataforma deles                               |
| Para onde vai o domínio | A um resolvedor DNS público (Cloudflare ou Google); nenhum servidor nosso o recebe | Ao servidor do serviço e, na URL da página, a ferramentas de análise e anúncio                         | Ao servidor do serviço                                                                         |
| Cadastro                | Nenhum                                                                             | Não pede                                                                                               | O básico não pede; o relatório completo pede nome e e-mail                                     |
| Cabeçalho de um e-mail  | Você cola o texto, lido no próprio navegador, sem nenhuma conexão                  | Você cola o texto, que vai ao servidor do serviço; confere o SPF de novo e consulta listas de bloqueio | Não recebe texto colado: pede que você envie um e-mail a um endereço deles ou o arquivo `.eml` |

_Comparação conferida nos sites oficiais, com consultas a domínios públicos, em novembro de 2026; a coluna do MXToolbox e a linha do cabeçalho, em dezembro de 2026._

Use o DMARC Fácil para ver o DMARC, o SPF e o DKIM de um domínio de uma vez, saber qual é o próximo passo e não precisar conhecer o seletor do DKIM, ou para entender um cabeçalho sem enviá-lo a ninguém. Para monitorar o domínio de forma contínua, procurar um IP em listas de bloqueio ou diagnosticar DNS e e-mail em geral, use um serviço de monitoramento ou de diagnóstico; o que o DMARC Fácil não faz está em [Escopo e limitações](#escopo-e-limitações).

## Escopo e limitações

O DMARC Fácil é pequeno de propósito: lê o DNS, ou o cabeçalho que você colar, e explica o que encontra. Para cada limite, o que usar no lugar.

- **Ele não testa a entrega.** Não envia e-mail nem verifica se uma mensagem chega à caixa de entrada. _Em vez disso:_ use uma ferramenta de teste de entrega de e-mail.
- **Ele não lê relatórios DMARC.** Os relatórios agregados (RUA) dizem quem envia e-mail em nome do domínio. _Em vez disso:_ o [MailVigil](https://github.com/ryanvmorais/mailvigil) lê esses relatórios na sua máquina.
- **O DKIM depende do seletor.** A página só acha a chave nos seletores comuns e no que você digitar. _Em vez disso:_ veja o seletor no cabeçalho de um e-mail seu (`DKIM-Signature`, campo `s=`) e informe-o na página.
- **Ele mostra o que o resolvedor público devolveu agora.** Uma mudança recente no DNS pode demorar a aparecer por causa do cache. _Em vez disso:_ espere o TTL do registro e verifique de novo.
- **A análise de cabeçalho lê o que já foi registrado.** Ela não confere a assinatura de novo, não consulta o dono de um IP e não lê o corpo nem os anexos. _Em vez disso:_ na dúvida sobre uma mensagem, fale com quem a teria enviado por um canal que você já conhece.

## Desenvolvimento

Pré-requisitos: Node 26 ou mais novo e pnpm 12.

```bash
# Clone o repositório
git clone https://github.com/ryanvmorais/dmarc-facil.git
cd dmarc-facil

# Instale as ferramentas de desenvolvimento
pnpm install

# Ative o hook de pre-commit (uma vez por clone)
git config core.hooksPath .githooks

# Rode os testes
pnpm test
```

O portão de qualidade é o mesmo no hook e no CI:

```bash
# Confira a formatação
pnpm format:check

# Lint
pnpm lint

# Checagem de tipos do JSDoc
pnpm typecheck

# Testes
pnpm test
```

Outros comandos:

```bash
# Corrige a formatação
pnpm format

# Testes com cobertura
pnpm test:coverage

# Confere os links da lista de seletores DKIM (rede)
pnpm links:dkim

# Confere o que está no ar contra public/ (rede)
pnpm hospedagem:conferir
```

O código, os commits e a documentação técnica do repositório são em português; este README tem uma versão em inglês, o [README.en.md](README.en.md). Contribuições são bem-vindas: veja o [CONTRIBUTING.md](CONTRIBUTING.md). A stack está em [docs/stack.md](docs/stack.md); o guia para quem usa o Claude Code, em [CLAUDE.md](CLAUDE.md). Para relatar uma vulnerabilidade, veja o [SECURITY.md](SECURITY.md), nunca uma issue pública.

## Licença

[Apache-2.0](LICENSE).
