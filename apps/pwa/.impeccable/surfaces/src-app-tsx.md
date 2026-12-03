---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

## Scope

The LegalPuente PWA intake flow (`apps/pwa`). The screens are: picker, intro, consent, safety, instrument sections and questions, identity, contact, evidence, review, secret phrase, receipt, and status check. Visitor mode: Operate.

## Audience, job, constraints

A victim, relative or witness documents a violation on their own phone, alone, often at night, sometimes in danger. Job: finish a full instrument (≈45–50 questions, all skippable) without getting lost or retraumatized, and leave with a case code and secret phrase. Constraints: quick exit always one tap away, no incriminating words on the receipt, works offline, mid-range Android, WCAG 2.2 AA, Spanish first.

## Direction contract

THESIS: The testimony is a coupon book. Each instrument section is one coupon. The wallet always shows how many coupons remain, completed coupons tear off into stubs, and the stub the person keeps is the receipt. This replaces the category default, a white survey page with an anonymous thin progress bar.

OWN-WORLD: Carrier navy shell `#1C2A5A`, with white coupon stock and stub blue-gray `#DDE2F1`. Hairline-ruled fields, dotted perforations with half-circle notches. Carbon purple `#5B3F8C` is used for every figure the system fills in: refs, counts, codes. Signal red `#C8322B` is used only for Salir and the "declined" stamp. Archivo (variable wdth and wght): condensed tracked caps for labels and route codes, tabular numerals, regular width for prose.

STORY: The person sees which form they are on (route code), where they are (coupon D of 9, question 3 of 5), and what remains (tabs). Nothing disappears: a declined answer is stamped, not erased. The person keeps a stub; the organization keeps the record.

FIRST VIEWPORT: Top bar (wordmark, ES/EN, red Salir). An H1 "¿Qué le pasó?" with one line of help. Eight white coupon rows, each with a purple route-code stub (GEN, PER, DES, VBG, CNF, AMB, DSC) on the left behind a vertical perforation. Footer: "Ver el estado de mi caso" and the encrypted-on-device note. The primary action is tapping a coupon.

FORM: challenger `vernacular-ephemera-jet-age-ticket-wallet`, fused with product truth. seed:c39ebff40f94c32a

SIGNATURE: The coupon book on the question screens. Completed sections hang as torn stubs above the current coupon, with per-section counts and a stamp when something was declined. The current section is the white coupon with a perforation under its header. The remaining sections are a row of perforated tabs below it; tapping a tab jumps to that section. The receipt is the torn stub.

## Unresolved

- Navy + white sits near Nicaragua's blue-and-white flag (opposition symbol since 2018). The carbon purple and signal red keep it from reading as the flag. Revisit if partner feedback says it marks the phone owner.
- A disguised icon and name are not chosen.
