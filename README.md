# LegalPuente

A progressive web app for documenting serious human rights violations by the Nicaraguan state. It is built for victims, relatives and witnesses, and runs on their own phones. The app turns the partner organization's professional interview instruments into a calm, one-question-at-a-time flow. It encrypts what identifies the person on the device and hands the organization a structured record that a lawyer can trace, answer by answer, back to the instrument.

It is part of a wider accountability system: an admin backend reviews and approves cases, and AI agents grounded in a public documentary library (≈352 documents, 2018–2026) help lawyers draft case files for international mechanisms.

> **Hackathon status (AI Hack for Freedom IV, Dec 2026):** use fictional cases only. Never enter real testimony, names or evidence until the security review in [docs/security.md](docs/security.md) is done.

## What's in the repo

| Path | What it is | Owner |
|---|---|---|
| `apps/pwa` | The PWA: Vite + React + TypeScript, installable, works offline | PWA team |
| `packages/schema` | The 7 instruments as typed data (ES/EN), the API contract (zod), sealed-box encryption, and flow helpers | Shared; changes need review from both teams |
| `docs/api/openapi.yaml` | The ingestion API the backend implements | Backend team |
| `docs/` | Roadmap, architecture, security model, instrument notes | Everyone |
| `scripts/generate-org-keys.mjs` | Generates the two organization key pairs: testimony (answers, evidence) and identity (consent signatures, identity sheets) | Admin team |

The admin platform, the API service and the "organization brain" (library ingestion, RAG and lawyer agents) will live in `apps/admin`, `services/api` and `services/brain`. Each team picks its stack against the contract. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Quick start

Requires Node ≥ 22 and pnpm 12 (`corepack enable` picks the pinned version).

```sh
pnpm install
pnpm dev            # PWA at http://localhost:5173, also on your LAN
pnpm test           # instrument integrity + crypto tests
pnpm typecheck
pnpm build
```

**Live demo:** https://legalpuente.pages.dev, running in demo mode. Install it from the browser menu with "Add to Home Screen".

**Testing on a phone:** service workers and the microphone need HTTPS, so a LAN IP only gives you a partial test. Use the live demo, or run a tunnel such as `cloudflared tunnel --url http://localhost:5173`. To deploy, run `pnpm --filter @legalpuente/pwa run deploy`, which needs access to the Cloudflare account. Per-PR preview URLs require connecting this repo under Cloudflare Pages → legalpuente → Settings → Builds.

**Demo mode:** with no `VITE_API_URL` set, the PWA runs in demo mode. Submissions stay on the phone: only the case code and a hash of the secret phrase are kept, and the screen says so. Set `VITE_API_URL` (see `apps/pwa/.env.example`) to point at a real API.

## The flow

```mermaid
flowchart LR
  pick["¿Qué le pasó?<br/>8 plain-language choices"] --> intro["Intro + optional PIN<br/>(encrypted draft)"]
  intro --> consent["Consent<br/>(per-instrument)"] --> urgent["Safety check"]
  urgent --> sections["Instrument sections<br/>one question per screen"]
  sections --> identity["Identity sheet<br/>(optional, sealed)"] --> contact["How to hear back"]
  contact --> evidence["Evidence<br/>(metadata stripped, hashed, sealed)"] --> review["Review"]
  review --> finish["Secret phrase → submit"] --> receipt["Case code + phrase"]
  receipt -.-> status["Status check"]
```

## Ground rules

- Fictional data only until the security review is done.
- `packages/schema` is the contract. Never rename a question id or choice value once shipped, because they are stored in submissions. Bump the instrument `version` on any change.
- Never commit `.secrets/` or any private key.
- Spanish is the source language. Every string ships in ES and EN.
- No third-party analytics, trackers or fonts from CDNs.

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
