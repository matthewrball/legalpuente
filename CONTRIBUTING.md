# Contributing

1. Branch from `main`, open a pull request, and get one review. Changes to `packages/schema` need a reviewer from the PWA team and one from the backend team.
2. Before pushing, run `pnpm typecheck && pnpm test && pnpm build`. CI runs the same.
3. Use fictional data only. Never paste real testimony, names, photos or locations into code, tests, issues, screenshots or AI tools.
4. Every user-facing string needs Spanish and English. Spanish is the source; address the person as "usted".
5. Don't add third-party scripts, analytics, CDN fonts or trackers. The CSP is generated in `apps/pwa/vite.config.ts`, and adding an origin there needs a security review.
6. Secrets: `.secrets/` and `.env*` are gitignored. If you commit a key by mistake, tell the team at once. Rotating it is the fix; deleting the commit is not.

## Layout

- `apps/pwa/src/screens/`: screens. `flow/` covers intro to sections and questions; `end/` covers identity, evidence, review, submit and status.
- `apps/pwa/src/inputs/`: one control per question input kind.
- `apps/pwa/src/styles/app.css`: design tokens and primitives. Read its header before writing CSS.
- `packages/schema/src/instruments/`: instrument data. See `docs/instruments.md` before editing.
- `packages/ots/`: stateless OTS adapter; `packages/server/src/{batch,close,ots}.ts`: manifest construction, signing and persistence; `workers/ots/`: zero-HTTP cron shell. See [the OTS implementation status](docs/evidence-verifiability.md#implementation-status) before changing these boundaries.

## OTS changes

Use the [offline runtime smoke](docs/admin.md#offline-ots-checks-and-handoff), included in root `pnpm test`; it needs no Cloudflare login, production keys or real calendar requests. Preserve exact canonical bytes, ciphertext hashing, signature domain separation, atomic record/nonce registration, and the upgrade-only hourly loop. Describe `attested` / `bitcoin_attestation_present` as claim presence, never a verified timestamp. Keep documentation explicit about deployed-but-disabled versus activated behavior; do not enable secrets or deploy merely to validate a documentation change.
