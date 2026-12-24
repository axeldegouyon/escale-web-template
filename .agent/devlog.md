# Devlog

## 2026-12-24 (review)

**Done**

- `Analytics` interface with adapters for Umami and for any HTTP service, off by default. The customer
  app and the widget use it; the admin app is not measured.
- Forms of the settings show what the server fixes with a variable, and hide the SMTP fields when
  another service sends the emails.
- The shortest password comes from the Core instead of a constant.

**Decisions**

- `ESCALE_ANALYTICS_URL` is the full address that receives the events, so the Content Security Policy
  allows that address only.
- A page is sent as its pattern (`/tickets/:id`): no ID, name, text or token leaves the page.
- A wrong analytics setting writes a warning in the console and never stops the support.

**Verified**

- Lint, types, 21 unit tests, build within its limits, `npm audit`, Semgrep, Trivy, hadolint.
- 51 end-to-end tests on the demo store, in Chromium.
- A real Umami received the views and the events. It ignores the browsers that say they are robots,
  such as the ones of the end-to-end tests.

**Open / next**: see `.agent/to-do.md` of the Core repository. This repository has no commit yet.

## 2026-12-24

**Done**

- Customer app, admin app and chat widget, on `@escale/sdk` only.
- English and French; light, dark and high-contrast modes; theme read from the Core.
- Image with a small web server that writes the configuration from its environment.
- Unit tests, end-to-end tests with accessibility checks, limits on the size of the scripts.
- Pipelines (`ci.yml`, `release.yml`), development guide, site of the documentation.

**Decisions**

- One package with a folder per app: they share most of their code and are released together.
- The SDK comes from `vendor/` until npm has it.
- `marked` parses the Markdown, and React renders it: no HTML is ever written in a page.
- The web server is Caddy built here with only the modules in use. The official image waits for the
  next release of Caddy to fix Go, and had eight high advisories.
- Sessions live in `sessionStorage`: closing the tab signs out.
- The shadow root of the widget is open, so that accessibility tools can check it.
- A visitor who wants a person gets the contact form, since nothing links them to a ticket.
- End-to-end tests use the demo store of the Core, not a fake Core.

**Security review**

| Severity | Finding | State |
|---|---|---|
| High | Advisories in the libraries of the official Caddy image, and in `busybox` | Fixed: own build, and Alpine fixes at build time. Trivy finds nothing high or critical with a fix |
| Medium | The link of a source could be a `javascript:` address | Fixed here and in the Core |
| Low | A link with a valid host token signs in whoever opens it (login CSRF) | Accepted: the token lives a minute, and leaves the address at once |

Semgrep: no finding left; one false positive silenced in `widget/src/bridge.ts`, with its reason.

**Verified**

- Lint, types, 16 unit tests, build within its limits, `npm audit`, supply-chain check.
- 49 end-to-end tests on the demo store, in Chromium: every screen against WCAG 2.2 AA rules, phone
  width, French, dark and high contrast, no violation of the Content Security Policy.

**Open / next**

1. Nothing has run on GitHub: the workflows are only checked by actionlint. The `e2e` job needs the
   Core repository to be readable from this one.
2. Only Chromium was tested, and no screen reader by a person.
3. GitHub settings: Pages from GitHub Actions, and the `release` environment.
4. No licence is chosen.
