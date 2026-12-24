# Developing the Web template

Three static apps, built with React and Vite, that talk to the Escale Core through `@escale/sdk` only:

| Folder      | App                                                                 | Address    |
| ----------- | ------------------------------------------------------------------- | ---------- |
| `customer/` | Chat, then tickets                                                  | `/`        |
| `admin/`    | Admin agent, inbox, approvals and review screens                    | `/admin/`  |
| `widget/`   | Chat widget: a script for the host pages, and the page of its frame | `/widget/` |
| `shared/`   | Chat, action card, tickets, theme, translations                     |            |
| `server/`   | Web server of the image: Caddy with only what the `Caddyfile` uses  |            |

## Run from the sources

You need Node.js (the version of `.node-version`) and a Core: see the [quick start](https://github.com/axeldegouyon/escale/blob/main/docs/guides/quick-start.md).

```sh
npm ci
ESCALE_CORE_URL=http://localhost:8080 npm run dev
```

The apps are then at <http://localhost:8081>. The Core accepts this address by default (`ESCALE_INITIAL_WEB_URL`).

`@escale/sdk` comes from `vendor/` until npm has it. After a change in the Core, run `npm run build:sdk` then `npm pack --workspace @escale/sdk` there, copy the archive to `vendor/`, and run `npm install` here.

## Configuration

The image reads its configuration when it starts, so one image serves every environment:

| Variable                      | Use                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ESCALE_CORE_URL`             | Address of the Core, as the browser sees it. Required                                                                                                   |
| `ESCALE_SIGN_IN_URL`          | Page of the host app that signs a customer in: see [Host integration](https://github.com/axeldegouyon/escale/blob/main/docs/guides/host-integration.md) |
| `ESCALE_WIDGET_ORIGINS`       | Sites that may show the widget, separated by spaces                                                                                                     |
| `ESCALE_CAPTCHA_ORIGINS`      | Origins of the CAPTCHA provider, separated by spaces, when one is turned on                                                                             |
| `ESCALE_ANALYTICS_DRIVER`     | `none` (default), `umami` or `http`                                                                                                                     |
| `ESCALE_ANALYTICS_URL`        | Address that receives the views and the events, such as `https://umami.example.com/api/send`                                                            |
| `ESCALE_ANALYTICS_WEBSITE_ID` | Name of this site there                                                                                                                                 |

| CAPTCHA   | `ESCALE_CAPTCHA_ORIGINS`                         |
| --------- | ------------------------------------------------ |
| Turnstile | `https://challenges.cloudflare.com`              |
| hCaptcha  | `https://js.hcaptcha.com https://*.hcaptcha.com` |
| reCAPTCHA | `https://www.google.com https://www.gstatic.com` |

## Analytics

The customer app and the widget can report their page views and a few events. Nothing is measured by default, and the admin app never is.

The requests go straight to the address above: no script of a third party runs, and no cookie is set. A page is sent as its pattern, `/tickets/:id`, and nothing says who the person is or what they wrote. The system that receives them sees the IP address, as any server does: say so in your privacy notice if it keeps it.

| Event                   | When                                   | Data              |
| ----------------------- | -------------------------------------- | ----------------- |
| `chat_started`          | The first message of a conversation    |                   |
| `answer_rated`          | An answer is rated                     | `helpful`: yes/no |
| `action_confirmed`      | The customer confirms an action        |                   |
| `handed_over`           | The conversation becomes a ticket      |                   |
| `conversation_resolved` | The customer says whether it is solved | `solved`: yes/no  |
| `ticket_created`        | A ticket is written without the agent  |                   |
| `contact_sent`          | A visitor leaves a message             |                   |

With `umami`, the pages of the widget start with `/widget`. With `http`, your address gets a `POST` for each of them, and has to allow the origin of the apps (CORS):

```json
{
  "app": "widget",
  "page": "/tickets/:id",
  "event": "answer_rated",
  "data": { "helpful": true },
  "language": "en-GB",
  "websiteId": ""
}
```

`event` is `null` for a page view. For a system that expects something else, add a line to `DRIVERS` in `shared/src/analytics/drivers.ts`. The screens only know the `Analytics` interface.

## Checks

The pipeline runs the same commands.

| Command                                            | What it does                                              |
| -------------------------------------------------- | --------------------------------------------------------- |
| `npm run lint`                                     | Format, code rules and types                              |
| `npm test`                                         | Unit tests                                                |
| `npm run build`                                    | The apps in `dist/`, with a limit on their size           |
| `npm run test:e2e`                                 | End-to-end tests                                          |
| `npm run audit`                                    | Known vulnerabilities, and the supply-chain settings      |
| `npm run build:image`                              | The image                                                 |
| `npm run scan:code`, `scan:pipeline`, `scan:image` | Semgrep; actionlint and hadolint; Trivy                   |
| `npm run docs`                                     | Site of the documentation in `site/`; a broken link fails |

## End-to-end tests

They drive a real browser against the demo store of the Core and its scripted model, and check the accessibility of each screen (WCAG 2.2 AA). They change data, so start from a new store each time. With the two repositories next to each other:

```sh
npx playwright install chromium
cd ../escale
export COMPOSE_FILE=compose.yaml:examples/compose.yaml DEMO_ADMIN_PASSWORD='demo password 2026'
docker compose down -v
docker compose up -d --build --wait
docker compose run --rm setup "$(docker compose exec core node src/cli.ts setup-link)"
cd ../escale-web-template
npm run test:e2e
```

`E2E_WEB_URL`, `E2E_STORE_URL` and `E2E_ADMIN_PASSWORD` point them somewhere else.

## Change the look

Colours, font, logo and mode are settings of the instance: **Settings → Look** in the admin app. Nothing to build.

For more, change the CSS. `shared/src/styles.css` holds the variables that every screen uses. Keep the focus visible, and check the dark and high-contrast modes.

## Translate

A text is written in English where it is used: `t('Your tickets')`. `shared/locales/<language>.json` holds the texts of the customer app and the widget, `admin/locales/<language>.json` the others. A test fails when a text is missing, unused, or has lost one of its `{marks}`.

To add a language, add the two files. The Core also has to know it: add its emails and messages next to the French ones in `core/server/src/app`.

## Safety rules

- Text from the Core, a customer or a model is never put in the page as HTML. `shared/src/markdown.tsx` turns Markdown into React elements, and only keeps web and email links.
- The Content Security Policy of the `Caddyfile` allows no inline script or style: import a stylesheet instead.
- The widget only answers the page that opened it, and only once it knows its origin.
