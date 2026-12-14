# Specs

O DMARC Fácil é construído com spec-driven development. Cada funcionalidade é desenhada como uma spec em `specs/NNN-nome/` antes de ser implementada, conduzida por um fluxo de quatro fases com aprovação humana entre elas. As specs são Markdown puro e continuam legíveis sem nenhuma ferramenta.

## Convenções

- **Numeração:** `NNN` sequencial, três dígitos (`001`, `002`, …), na ordem em que as specs são abertas. O nome é curto e em português (`001-fundacao`).
- **Arquivos:** cada spec tem `requirements.md` (o quê e por quê), `design.md` (como) e `tasks.md` (a quebra executável). Os três levam o mesmo frontmatter: `feature`, `status`, `date`, `related`, `origin`.
- **Fases e portões:** `requirements → design → tasks → implementação`. Cada fase termina com aprovação humana explícita antes de a próxima começar.
- **Status válidos:** `rascunho` → `aprovado` → `em andamento` → `concluído`. `origin: conception` para spec escrita antes da implementação; `reverse-engineering` só para documentar algo já terminado.
- **Critério de aceite:** Given / When / Then, um item por cenário.
- **Rastreabilidade:** requisitos são `RF-NN` (funcional) e `RNF-NN` (não funcional). Cada tarefa e cada decisão de design cita o requisito que atende.
- **Idioma:** as specs são em português, como o código.

## Como uma spec é testada

1. **A lógica tem teste unitário.** Validação, parsing e classificação são testados chamando a função com entradas montadas, nunca pela página inteira.
2. **Registro DNS em teste é sempre sintético**, montado no próprio teste. Nunca um registro de domínio real.
3. **Entrada hostil é testada, não presumida:** cada defesa (domínio malformado, registro TXT com marcação) tem pelo menos um teste que alimenta o ataque e espera a recusa.
4. **Todo teste novo ou mudado é visto falhando uma vez.** Antes do commit, sabote a linha que ele guarda (inverta a condição, troque o valor, tire a guarda), confira que ele fica vermelho e desfaça a sabotagem; o PR diz o que foi sabotado e o resultado. Teste de "não acontece" leva um controle positivo: a mesma asserção, numa entrada em que a coisa existe, falha.
5. **O portão de qualidade é a última tarefa de cada etapa**, com o resultado real registrado.

## Fluxo

```text
requirements → design → tasks → implementação
```

Nenhuma fase começa sem a aprovação explícita da anterior.

| Fase           | O que acontece                                                                          |
| -------------- | --------------------------------------------------------------------------------------- |
| Requisitos     | Abre `specs/NNN-nome/` com o `requirements.md` em `rascunho`                            |
| Design         | Escreve o `design.md` depois de os requisitos serem aprovados                           |
| Tarefas        | Escreve o `tasks.md` depois de o design ser aprovado                                    |
| Implementação  | Executa as tarefas uma a uma e registra o resultado de cada portão de qualidade         |
| Acompanhamento | O `status` do frontmatter e a tabela do roadmap abaixo dizem em que fase cada spec está |

## Roadmap

A entrega é o marco da construção (`v0.x`), na tabela abaixo. O site não tem versão numerada: cada merge na `main` com o CI verde publica a página.

| Spec                                    | Escopo                                                                                                                                                                                                                        | Entrega | Status       |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------ |
| [`001-fundacao`](001-fundacao/)         | esqueleto sem build, validação do domínio digitado, portão de qualidade local, CI, cadeia de suprimentos, logo                                                                                                                | `v0.1`  | concluído    |
| [`002-consulta-doh`](002-consulta-doh/) | consulta de registros TXT por DNS-over-HTTPS, com fallback entre resolvedores, leitura defensiva da resposta e validação do nome                                                                                              | `v0.2`  | concluído    |
| [`003-parser-dmarc`](003-parser-dmarc/) | escolha do registro DMARC entre os TXT, leitura das tags, política, destinos de relatório, estágio e achados com código estável                                                                                               | `v0.3`  | concluído    |
| [`004-parser-spf`](004-parser-spf/)     | leitura do registro SPF, gramática de cada termo, caminhada pelos include e redirect com a contagem das consultas DNS e achados com código estável                                                                            | `v0.4`  | concluído    |
| [`005-dkim`](005-dkim/)                 | busca da chave DKIM em seletores comuns e digitados com concorrência limitada, leitura do registro, tamanho da chave e achados com código estável                                                                             | `v0.5`  | concluído    |
| [`006-pagina`](006-pagina/)             | formulário, escada do DMARC, cartões de DMARC, SPF e DKIM com selo, catálogo de textos dos achados, privacidade na tela, página 404 e Lighthouse CI                                                                           | `v0.6`  | concluído    |
| [`007-hospedagem`](007-hospedagem/)     | Workers Static Assets em `dmarc-facil.ryanmorais.com.br`, cabeçalhos de segurança, 404 com status 404, deploy pelo GitHub Actions, conferência do que está no ar, `canonical`, `robots.txt` e `sitemap.xml`                   | `v0.7`  | concluído    |
| [`008-ingles`](008-ingles/)             | catálogo de textos por idioma, páginas em `/en/` (inicial e 404), seletor de idioma com o `?dominio=`, `hreflang` e sitemap, imagem social em inglês, conferência de `/en/` no ar                                             | `v0.8`  | concluído    |
| [`009-cabecalho`](009-cabecalho/)       | página `/cabecalho-de-email/` e `/en/email-header/`: leitura local do cabeçalho de um e-mail, com o que SPF, DKIM e DMARC registraram, o caminho dos servidores e os endereços do remetente, e abas entre as duas ferramentas | —       | em andamento |

## Spec-ouro

Use `001-fundacao/` como padrão de formato até existir uma spec mais completa.
