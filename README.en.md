# <img align="absmiddle" alt="DMARC Fácil logo: a key with a D in its bow" src="docs/images/dmarc-facil-dmarc-spf-dkim-checker-title-logo.svg" width="36"> DMARC Fácil

[Português (Brasil)](README.md) · **English**

![JavaScript](https://img.shields.io/badge/JavaScript-ES2024-F7DF1E?logo=javascript&logoColor=black)
![runtime deps](https://img.shields.io/badge/runtime%20deps-0-brightgreen)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/dmarc-facil/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/dmarc-facil/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**DMARC Fácil is a DMARC, SPF and DKIM checker that runs in your browser: you type a domain, it queries the DNS, explains each record in plain language, in Brazilian Portuguese or in English, and tells you the next step to stop your email from being spoofed. It also reads the header of an email you received and shows what was recorded about the sender and which servers the message went through.**

**Use it now:** [dmarc-facil.ryanmorais.com.br/en/](https://dmarc-facil.ryanmorais.com.br/en/) to check a domain, or [the header analyzer](https://dmarc-facil.ryanmorais.com.br/en/email-header/) to understand an email you received. No install and no account needed.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/dmarc-facil-dmarc-spf-dkim-checker-hero-en.png">
  <img alt="DMARC Fácil animation in five steps: typing example.com, clicking Check, the wait for the three lookups, the three badges and the DMARC ladder at p=quarantine with the next step at p=reject and the SPF card with the +all error" src="docs/images/dmarc-facil-dmarc-spf-dkim-checker-demo-en.gif">
</picture>

_A check from start to finish on the real page, running this repository's code, with an example domain (`example.com`, with DNS records set up to show each kind of alert)._

Most DMARC checkers show the raw record and leave the rest to the reader, and nearly all of them are in English only, which leaves out anyone searching for "verificar DMARC" or "meu e-mail cai no spam". Here each record comes explained in plain language, with the state of each part and the DMARC ladder (`p=none`, `p=quarantine`, `p=reject`) showing which step the domain is on and what to do to move up.

On the other side is whoever receives a strange message. The clues are in the email header, a technical text that the email program hides. The header analyzer explains it: which server noted each result, whether your reply would go to another domain and which steps of the path may have been written by the sender.

The checker is built for site owners, developers and small agencies who work in Portuguese or English, in Brazil or elsewhere; the header analyzer, for anyone who received an email and wants to understand where it came from. It is plain JavaScript, with no build step and no runtime dependency, and has no server: the check queries public DNS straight from your browser, and the header analyzer opens no connection at all. It follows the system's light or dark theme. Both tools come in two languages, Portuguese at [dmarc-facil.ryanmorais.com.br](https://dmarc-facil.ryanmorais.com.br) and English at [/en/](https://dmarc-facil.ryanmorais.com.br/en/), with a PT/EN switch in the header and the footer.

> **Status:** live at [dmarc-facil.ryanmorais.com.br](https://dmarc-facil.ryanmorais.com.br). It checks the DMARC, SPF and DKIM of a domain and reads the header of an email, and both run entirely in the browser of whoever uses them.

<details>
<summary>See the whole result page</summary>

![DMARC, SPF and DKIM checker: DMARC Fácil result for example.com, with the three badges at the top, the DMARC ladder (domain at p=quarantine, next step at p=reject, pct=50 caveat) and the DMARC (Attention, with a warning), SPF (Problem, with an error) and DKIM (OK, with an information note and the keys of two selectors) cards](docs/images/dmarc-facil-dmarc-spf-dkim-checker-full-page-en.png)

_The whole page with an example domain (`example.com`, with records set up to show each kind of alert): DMARC is at `p=quarantine` with `pct=50` (warning), SPF ends in `+all` (error) and DKIM has a 1024-bit key from Resend, which the provider does not let you change (information)._

</details>

## What it checks

- **DMARC:** finds the record, reads the tags and tells you which step of the ladder the domain is on (`p=none`, `p=quarantine` or `p=reject`) and what to do to move up.
- **SPF:** reads the record, follows `include` and `redirect`, counts the DNS lookups (the limit is 10) and points out what is wrong.
- **DKIM:** looks for the key in 15 common selectors and in the ones you type, and measures the key size.
- **Each finding** comes with a sentence saying what it means and what to do.
- **Email header:** reads what SPF, DKIM and DMARC recorded in a message you received, the sender's addresses and the path it took. The details are in [Analyze an email header](#analyze-an-email-header).

How the tool was built, one step at a time, is in [`specs/`](specs/) (in Portuguese).

## How to read the result

When you check a domain, the page shows three cards, one for each record (DMARC, SPF and DKIM), and the DMARC ladder. Each card carries a badge with a word, so that color is not the only clue, and the three badges appear together at the top of the result:

<img alt="DMARC Fácil: the four badges of a card, OK, Attention, Problem and Not checked, each with an icon, a word and a color" src="docs/images/dmarc-facil-dmarc-spf-dkim-checker-badges-en.png" width="381">

- **OK:** the record exists and has nothing to fix.
- **Atenção** (attention): the record works but could be safer or clearer. For DKIM, it also shows up when the key was not found in the selectors tried.
- **Problema** (problem): the record has an error that stops the protection from working, or does not exist.
- **Não verificado** (not checked): the query did not finish or the resolver did not answer.

The **ladder** shows which step your DMARC is on (`p=none`, `p=quarantine` or `p=reject`) and marks the next one with the "Próximo passo" (in English, "Next step") label. Each finding comes with a sentence, in the language of the page, saying what it means and what to do, and with a severity label:

- **Error:** stops the protection from working and puts the card at "Problem".
- **Warning:** the record works, but there is a next step to make it safer; puts the card at "Attention".
- **Information:** context, with nothing to do; does not change the badge.

## Analyze an email header

Got a strange message and want to know whether it really came from who it says? Every email carries a header, a technical text that your email program hides. Paste it into [Analyze a header](https://dmarc-facil.ryanmorais.com.br/en/email-header/) and read, in plain language, what it says:

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/dmarc-facil-email-header-analyzer-result-en.png">
  <img alt="DMARC Fácil header analysis animation in five steps: the empty field, the pasted header and the Analyze button, the main sentence with the DMARC (Failed), SPF and DKIM (Passed) badges, the sender's addresses with the reply going to another domain and the message's path through three servers" src="docs/images/dmarc-facil-email-header-analyzer-demo-en.gif">
</picture>

_An analysis from start to finish on the real page, with the example it offers ("See an example"): a made-up message, with domains and IPs reserved for documentation._

- **What was recorded:** the SPF, DKIM and DMARC results noted in the message, with the domain of each one and the name of the server that noted it.
- **The sender's addresses:** who says they sent it, where your reply goes and where error notices are returned, and whether the domains are the same.
- **The message's path:** the servers it went through, with the time and the wait of each step, and which steps may have been written by the sender.

The page shows where to find the header in Gmail and Outlook. It tells you what was recorded and by whom, and never says that an email is safe or that it is a scam: a scammer can also pass all three checks, with a domain of their own.

<details>
<summary>See the whole analysis page</summary>

![DMARC Fácil header analysis page with the example: the field with the pasted text, the main sentence, what was recorded, the sender's addresses (the reply goes to another domain) and the message's path through three servers, with a total wait of 2 min 44 sec](docs/images/dmarc-facil-email-header-analyzer-full-page-en.png)

_The whole page with the same example: SPF and DKIM passed for `example.net`, but the sender shown is `example.com`, which is why DMARC failed._

</details>

## Privacy and use

- **The header you paste does not leave your browser.** It carries personal data, so the page that reads it is not allowed to open any connection (`connect-src 'none'`, in its security policy). The text does not go to the address, the history or the browser's storage either.
- **The domain query leaves your browser.** The domain goes to a public DNS-over-HTTPS resolver (Cloudflare or Google), which sees the domain and your IP address. No project server receives what you type, and the project keeps no log of domains.
- **Public DNS only.** The tool reads records anyone can query. It does not scan or connect to the server of the domain being checked, and sends nothing to it.
- **No trackers.** The page loads no third-party script, font or image. It is served by Cloudflare, which measures access only in aggregate.
- **DKIM:** the selector is chosen by whoever sends the email, and DNS does not allow listing them. So the page looks at common selectors and says "I did not find it in these selectors", never "you have no DKIM". You can also enter your own selector.

## DMARC Fácil and other tools

|                       | DMARC Fácil                                                                | [MXToolbox](https://mxtoolbox.com/SuperTool.aspx)                                                   | [EasyDMARC](https://easydmarc.com/tools/domain-scanner)                                                 |
| --------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Records per lookup    | DMARC, SPF and DKIM on a single page                                       | The Email Health report combines DMARC and SPF, without DKIM; the standalone tools are separate     | The Domain Scanner combines the three; the standalone tools are separate                                |
| DKIM                  | Looks at 15 common selectors and accepts your own                          | You must enter the selector                                                                         | Selector field and "detect all selectors", from predefined selectors and reports already seen           |
| DMARC next step       | A `none` → `quarantine` → `reject` ladder with the current step marked     | Flags `p=none` as a failure, without showing the steps                                              | Advises moving to `reject`, with a button to their platform                                             |
| Where the domain goes | To a public DNS resolver (Cloudflare or Google); no server of ours gets it | To the service's server and, in the page URL, to analytics and ad tools                             | To the service's server                                                                                 |
| Sign-up               | None                                                                       | Not asked                                                                                           | The basic result needs none; the full report asks for name and email                                    |
| Email header          | You paste the text, read in the browser itself, with no connection at all  | You paste the text, which goes to the service's server; it checks SPF again and looks up blocklists | Takes no pasted text: it asks you to send an email to an address of theirs or to upload the `.eml` file |

_Comparison checked against the official websites, with lookups of public domains, in November 2026; the MXToolbox column and the email header row in December 2026._

Use DMARC Fácil to see the DMARC, SPF and DKIM of a domain at once, learn the next step and not have to know the DKIM selector, or to understand a header without sending it to anyone. To monitor a domain continuously, look up an IP in blocklists or diagnose DNS and email in general, use a monitoring or diagnostic service; what DMARC Fácil does not do is in [Scope and limitations](#scope-and-limitations).

## Scope and limitations

DMARC Fácil is small on purpose: it reads the DNS, or the header you paste, and explains what it finds. For each limit, what to use instead.

- **It does not test delivery.** It does not send email or check whether a message reaches the inbox. _Instead:_ use an email deliverability testing tool.
- **It does not read DMARC reports.** Aggregate (RUA) reports tell you who sends email on behalf of the domain. _Instead:_ [MailVigil](https://github.com/ryanvmorais/mailvigil) reads those reports on your machine.
- **DKIM depends on the selector.** The page only finds the key in common selectors and in the one you type. _Instead:_ find the selector in the header of one of your emails (`DKIM-Signature`, the `s=` field) and enter it on the page.
- **It shows what the public resolver returned right now.** A recent DNS change may take a while to show up because of caching. _Instead:_ wait for the record's TTL and check again.
- **The header analysis reads what was already recorded.** It does not verify the signature again, look up who owns an IP or read the body and attachments. _Instead:_ if a message makes you suspicious, contact the supposed sender through a channel you already know.

## Development

Prerequisites: Node 26 or newer and pnpm 12.

```bash
# Clone the repository
git clone https://github.com/ryanvmorais/dmarc-facil.git
cd dmarc-facil

# Install the development tools
pnpm install

# Enable the pre-commit hook (once per clone)
git config core.hooksPath .githooks

# Run the tests
pnpm test
```

The quality gate is the same in the hook and in CI:

```bash
# Check formatting
pnpm format:check

# Lint
pnpm lint

# Type-check the JSDoc
pnpm typecheck

# Tests
pnpm test
```

Other commands:

```bash
# Fix the formatting
pnpm format

# Tests with coverage
pnpm test:coverage

# Check the links of the DKIM selector list (network)
pnpm links:dkim

# Check what is live against public/ (network)
pnpm hospedagem:conferir
```

The code, the commits and the technical documentation of the repository are in Portuguese; this README is the English version of [README.md](README.md). Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). The stack is in [docs/stack.md](docs/stack.md) (in Portuguese); the guide for Claude Code users, in [CLAUDE.md](CLAUDE.md) (in Portuguese). To report a vulnerability, see [SECURITY.md](SECURITY.md), never a public issue.

## License

[Apache-2.0](LICENSE).
