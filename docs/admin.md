# Staff portal and API

Submissions arrive sealed. The server stores them as received and cannot read them. Staff open them in the portal, in their own browser, with the organization's private keys.

| Piece | Where | Hosting |
|---|---|---|
| Ingestion API (`/v1/*`) | `packages/server/src/public.ts`, mounted by `apps/pwa/functions/v1/[[path]].ts` | Same Cloudflare Pages project as the PWA (`legalpuente`), so the app talks only to its own origin |
| Admin API (`/api/*`) | `packages/server/src/admin.ts`, mounted by `apps/admin/functions/api/[[path]].ts` | Pages project `legalpuente-admin`, behind Cloudflare Access |
| Staff portal | `apps/admin` | Same project as the admin API |
| Case store | D1 database `legalpuente` (`packages/server/migrations`) | Shared by both projects |
| Evidence blobs | R2 bucket `legalpuente-evidence` | Shared by both projects |

```mermaid
flowchart LR
  Phone["PWA on the phone<br/>seals testimony + evidence"] -->|"POST /v1/submissions<br/>POST /v1/evidence"| Pub["Public API<br/>legalpuente.pages.dev"]
  Pub --> D1[("D1: sealed boxes,<br/>status, messages, audit")]
  Pub --> R2[("R2: sealed evidence")]
  Staff["Staff browser<br/>keys in memory only"] -->|"Cloudflare Access"| Adm["Admin API<br/>legalpuente-admin.pages.dev"]
  Adm --> D1
  Adm --> R2
  Staff -.->|"optional, drafting"| LLM["Model on the staff<br/>member's own computer"]
```

## What the server can and cannot see

- **Sees:** case code, when it arrived, status, staff messages to the person, upload sizes, the push endpoint, a hash of the status phrase, the audit log (who did what, when).
- **Cannot see:** answers, urgency, violation type, consent answers, signature, identity sheet, evidence, staff notes, staff answers, groups. Staff work is sealed in the browser to the testimony key before it is saved.
- **Never stores:** IP addresses. Status checks are rate limited per case code (10 wrong phrases per hour locks that code for the hour).

## Keys

- The portal asks for the **testimony key** file (`.private.jwk.json`) at the start of each session. It lives only in the tab's memory: closing the tab, pressing *Bloquear*, or 15 minutes without input erases it and every decrypted case.
- The **identity key** is loaded separately, only to reveal a signer's name, the identity sheet or contact handles. Each reveal is written to the audit log with the staff member's email.
- The keys in `.secrets/` today were generated on a developer laptop. Before any real testimony, the key holders generate new keys on their own machines (`pnpm keys:generate --force`), keep the identity key with as few people as possible, and the PWA is rebuilt with the new public keys. Until then the PWA shows a test-phase notice (`VITE_TEST_PHASE=1` in `apps/pwa/.env.production`).

## Cloudflare account and access

Everything runs in the project lead's personal Cloudflare account, not an organization's. Deploying or changing settings needs a Cloudflare login with access to that account.

- **R2:** bucket `legalpuente-evidence`, bound as `EVIDENCE` in both `wrangler.toml` files.
- **D1:** database `legalpuente`; its id is in both `wrangler.toml` files. Apply new migrations with `cd apps/pwa && npx wrangler@4 d1 migrations apply legalpuente --remote`.
- **Cloudflare Access:** application *LegalPuente staff portal* covers `legalpuente-admin.pages.dev` and `*.legalpuente-admin.pages.dev` (preview deployments). Sessions last 12 hours. Login: a one-time code by email, or Google. The team domain and the application's AUD tag are `[vars]` in `apps/admin/wrangler.toml`; neither is secret. The admin API verifies the Access token on every request and refuses everything if they are missing.
- **Adding or removing staff:** Zero Trust → Access controls → Policies → *LegalPuente staff* → Include → Emails. Changes take a minute or two to apply.

## Deploy

```sh
pnpm --filter @legalpuente/pwa run deploy     # PWA + public API
pnpm --filter @legalpuente/admin run deploy   # staff portal + admin API
```

Run these logged in to the account above (`npx wrangler@4 login`, or `CLOUDFLARE_ACCOUNT_ID` set when the login sees several accounts).

## Local development

```sh
cp apps/admin/.dev.vars.example apps/admin/.dev.vars          # DEV_ADMIN_EMAIL, honored only on localhost
(cd apps/pwa && npx wrangler@4 d1 migrations apply legalpuente --local --persist-to ../../.wrangler/state)
pnpm --filter @legalpuente/admin api    # admin API + built portal on :8789, local D1 in .wrangler/state
pnpm --filter @legalpuente/admin dev    # portal with hot reload on :5174, proxies /api to :8789
```

Fictional cases for the portal: `pnpm --filter @legalpuente/server seed -- --api <PWA origin>` seals and submits them with the public keys in `apps/pwa/src/org-keys.json`, and writes the case codes and status phrases to `.secrets/seeded-cases.json`.

## Drafting with a local model

The draft case file is built from the answers in the browser. The optional *Redacción asistida* panel sends that draft to an OpenAI-compatible server on the staff member's own computer (`localhost` only; the page's CSP blocks anything else), so testimony never reaches a third-party AI service. The local server must allow the portal's origin in its CORS settings.
