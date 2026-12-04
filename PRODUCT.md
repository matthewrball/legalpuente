# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + React + TypeScript progressive web app (`apps/pwa`), installable and offline-capable, deployed as static files to Cloudflare Pages. Shared typed instruments and API contract in `packages/schema`. Backend and admin stack: chosen by the backend team against the contract in `docs/api/openapi.yaml`.

## Users

Primary: a Nicaraguan victim of a serious human rights violation, or a relative or witness, documenting it themselves on their own phone. They are either inside Nicaragua under state surveillance or in exile (Costa Rica, United States, Spain). Typically a mid-range Android phone, sometimes shared with family, on unreliable or metered data. Spanish-speaking with varied literacy, often recounting trauma, sometimes in a hurry or in an unsafe place.

Secondary: staff of the documenting organization, who review submissions, complete staff-only fields, approve cases for reports, and send status updates back to the submitter.

## Product Purpose

LegalPuente lets a person document a human rights violation committed by the Nicaraguan state with the same rigor as a trained interviewer's instrument, without needing an interviewer present. Each submission becomes a structured, source-traceable record the organization can review, corroborate, link to the public documentary library, and turn into lawyer-reviewable case files for international accountability mechanisms (IACHR, UN bodies, universal jurisdiction).

Success: a person completes a full instrument safely and without being retraumatized; the organization receives a record a lawyer can trace back, question by question, to the instrument; the person can later check what happened to their case.

## Positioning

The questions are the partner organization's own documentation instruments, built on the OHCHR monitoring manual, the events methodology and the Istanbul Protocol. They are encoded with full fidelity, including [J] legal, [F] health and [S] sensitive tags and instrument numbering, rather than reduced to a generic complaint form. The app is victim-operated, and safety is built in: encrypted drafts, an identity sheet encrypted on the device, metadata stripping and a quick exit.

## Operating Context

- Entry: the person picks what happened in plain language. That choice selects one of 9 instruments (general, detention and torture, persecution, forced displacement, gender-based violence, confiscation, environmental rights, DESCA, religious freedom).
- Flow: informed consent (per-instrument forwarding options) → instrument sections one question at a time → optional reserved identity sheet → evidence upload → review → submit → private code, shown once.
- After sending: nothing can be read back from the app. The receipt shows two codes, each labelled by who it is for: the **private code** ("Su código privado · Solo para usted"; `confirmationNumber` in the API), which lets the person add information to their case (append-only: never see, change or delete what was sent), and the **case reference** ("Referencia del caso · Para el equipo", LP-XXXX-XXXX), which they give when they write to the team. Staff see only the reference; nobody on the team can see the private code, so nobody can be asked for it. To ask about the case they write to the team; email, Signal, WhatsApp and SMS handles travel sealed in the identity sheet.
- Organization side: review, approval, staff-only fields, report generation, and agentic legal research over the public library (≈352 catalogued documents, 2018–2026).
- Live since December 4, 2026 (first presented at AI Hack for Freedom IV, San Francisco); real cases reach the partner organization, the library holds public documents only.

## Capabilities and Constraints

- Every Part III question is shown and every question is skippable. "Don't know", "don't remember" and "prefer not to answer" are always valid.
- Staff-only fields (interview logistics, interviewer observations, routing) never appear in the PWA.
- Spanish primary, English secondary. Miskito, Mayangna and Creole are later.
- Private dictation: speech-to-text runs on the device; audio never leaves the phone.
- Everything the person tells us is encrypted on the phone before it leaves: testimony and evidence to the organization's testimony key, the typed consent signature and identity sheet to a separate identity key. The server cannot read submissions.
- Consent is signed by typing a full name before the first question.
- Undecided: disguised home-screen name and icon (the secure default says yes; needs sign-off because it changes the brand on the phone).

## Brand Commitments

- Name: LegalPuente.
- Its own identity. It is not visually or verbally associated with any partner or political organization. Nothing on screen should mark a phone's owner as an opposition member.
- Independent, nonpartisan, victim-centered voice. Not propaganda.

## Evidence on Hand

- 7 instruments (PDF) and 1 generic complaint form (docx) from the partner organization. Encoded in `packages/schema/src/instruments/`.
- Public documentary library catalogue (JSON, 352 records) and SHA-256 manifest. Not committed: access is coordinated with the library owner.
- No real testimonies, victims, quotes, statistics, or endorsements exist in this repo. Do not fabricate any. Demo content is fictional and labeled as such.

## Product Principles

1. Do no harm first. Any feature that could expose the person, their family or their community loses to safety.
2. The person stays in control. They can pause, skip, decline, go back, leave instantly, and see what they are sharing and with whom.
3. Fidelity to the instrument. Wording can be plainer, but legal substance, numbering and tags survive, so a lawyer can trace every answer.
4. Calm and plain. Patient pacing, no legal jargon without an explanation, no alarm or urgency theater.
5. Works on the worst phone on the worst connection: offline drafts, small payloads, fast first load.
6. When a decision trades safety against convenience or capability, choose safety (team decision, December 2026).

## Accessibility & Inclusion

WCAG 2.2 AA. Large touch targets and legible type on small Android screens. Works at 200% text size. Full keyboard and screen-reader support. Plain-language Spanish for varied literacy, with voice input. Trauma-informed copy that asks permission before sensitive sections.
