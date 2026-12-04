# Organization brain

Search over the public documentary library on Nicaragua, 2018–2026: UN Group of Experts, OHCHR and Human Rights Council, IACHR reports and precautionary measures, Amnesty International, Human Rights Watch, USCIRF, US State Department and Nicaraguan organizations. The library has 352 catalogued references; 324 files, about 11,900 pages, are indexed. Every passage carries its document, page and a link to the public original.

The brain runs on the staff member's own computer (`services/brain`, a Bun server on `127.0.0.1:8100`). The portal searches it from the browser, and a local model writes answers. Search queries built from a case therefore never leave that computer, and no outside AI service sees them. The library itself is public and holds no testimony. The brain also turns passages of the open cases into vectors (`POST /embed`) so the portal can search them by meaning; it embeds and forgets, and stores, logs and caches nothing it is sent.

```mermaid
flowchart LR
  Portal["Staff portal<br/>(browser)"] -->|"POST /search<br/>localhost only"| Brain["services/brain<br/>hybrid search"]
  Portal -.->|"POST /embed: case passages<br/>vectors back, nothing kept"| Brain
  Brain --> Index[("brain.sqlite<br/>library passages, BM25, vectors")]
  Cases["Open cases<br/>decrypted in the tab"] -->|"BM25 + vectors in memory"| Portal
  Portal -->|"passages + question<br/>localhost only"| Gateway["services/oi-kit-gateway<br/>oi-kit provider"]
  Gateway --> Model["Local model server<br/>(oMLX, OpenAI-compatible)"]
```

## What it does in the portal

- **Preguntar (Ask):** a conversation over two sources at once: the organization's open cases and the library. It needs the passkey, because it reads the decrypted cases; the sidebar shows a lock until the portal is unlocked. For each question the portal ranks the answered questions of every open case by words (BM25) and by meaning, fused by rank, at most 3 per case; a case code in the question brings that case. For meaning, each answer is embedded with its question (long narratives in pieces of about 900 characters) by the brain's multilingual-e5 model through `POST /embed`, as soon as Ask opens; the vectors live only in the tab's memory, tied to the decrypted cases, and go when the portal locks. So "¿en qué sitio pasó?" finds "¿Dónde le detuvieron? Vivienda", and a question in English finds Spanish answers. If the brain cannot embed, the cases are searched by words and the answer says so. The portal also searches the library, then sends both, numbered, to the local model with an overview of the open cases, one line each (code, type, received date, status, urgency, groups). The overview lists at most 80 cases, urgent first and then the newest; past that it tells the model how many cases (and how many urgent ones) it leaves out and that any answer about the whole list must say it is incomplete. The model answers only from them, cites every statement with a numbered tab (a case passage) or pill (a library passage), and is told that testimonies are each person's account, not established facts, and to name cases only by their code. Identity sheets are never part of it. The selected answer's sources sit beside the thread: a case passage opens its case; a library passage shows its page, a link to the source and "Show in library". "Where to look" switches cases or library off and holds the library filters. If the library is unreachable, the cases still answer. Follow-up questions keep the last two answers as context. Decrypted case text goes to the brain only to be embedded and is never indexed or written to disk; the conversation lives only in the open tab and is cleared on reload or when the portal locks.
- **Biblioteca (Library):** search with filters by section, organization, language and year, without unlocking. Each result shows the document, page and an excerpt, links to the source (opening the PDF at that page), can be copied as a citation, and offers "Ask about this document". Above the results, the same words can be sent to Ask as a question.
- **Draft case file, part 11:** searches built from the case (type of violation, places, period, institutions) collect up to 10 sources [B1]…, which the drafting model may cite for standards and precedents. The searches leave out the identity sheet, the profile sections, narratives and sensitive questions, but place and institution answers are copied as typed and can identify a person or an address. They go only to the brain on the same computer. Case facts are cited only with question references.

## How search works

Each document is extracted page by page (`pdftotext`; Word files via `textutil`) and cut into passages of about 1,000 characters that never cross a page. Two rankings are fused with reciprocal rank fusion:
- **BM25** over SQLite FTS5 (accents ignored), for exact terms: names of places, institutions, document symbols.
- **Vectors** from `multilingual-e5-small`, so a Spanish question also finds English documents and paraphrases.

Near-duplicate passages are dropped and each document contributes at most 3 passages, so results span sources.

## Setting it up

The catalogue, the files and the index stay on the machine (`services/brain/.data/`, gitignored). The catalogue comes from the library folder (`00_Indice_y_guia/Catalogo_DDHH_Nicaragua_2018_2026.json`); the repository never contains it.

```sh
mkdir -p services/brain/.data
cp "<library folder>/00_Indice_y_guia/Catalogo_DDHH_Nicaragua_2018_2026.json" services/brain/.data/catalog.json
pnpm --filter @legalpuente/brain run fetch --from "/absolute/path/to/library folder"   # copies local files; downloads the rest from public sources; checks every SHA-256
pnpm --filter @legalpuente/brain run index                                # about 13 minutes the first time; rebuilds reuse unchanged vectors
pnpm brain                                                            # serves on 127.0.0.1:8100; restart after re-indexing
```

Without `--from`, files come from their public sources. Eight Human Rights Watch extracts exist only in the library folder.

The portal at `legalpuente-admin.pages.dev` talks to the brain on `localhost`. The first time, Chrome asks whether the site may access devices on the local network; allow it. More origins can be allowed with `BRAIN_ORIGINS` (comma-separated). The brain refuses other origins and non-loopback `Host` headers.

Answers come from a local model, reached through the **oi-kit gateway** (`services/oi-kit-gateway`, `pnpm oi-kit`, `127.0.0.1:8300/v1`, the portal's default address). The gateway is built on goose's Open Intelligence Kit ([oi-kit](https://goose-docs.ai/docs/oi-kit/)): every model call from the portal (Ask, the case-file draft) arrives as an OpenAI chat request, becomes oi-kit provider messages, and streams back from an oi-kit declarative provider for the model server on this computer (`providers/local.json`: oMLX on port 8000 by default; edit it for llama.cpp, LM Studio or Ollama). It needs [uv](https://docs.astral.sh/uv/), which installs oi-kit's Python bindings on first run. Like the brain, it binds `127.0.0.1`, answers only the portal's origins through a loopback `Host`, keeps and logs nothing, and installs no oi-kit request logger; the model server's key comes with each request from the portal. The portal can still point straight at a model server that allows its origin in CORS; see the model settings panel.
