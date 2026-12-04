# Organization brain

Search over the public documentary library on Nicaragua, 2018–2026: UN Group of Experts, OHCHR and Human Rights Council, IACHR reports and precautionary measures, Amnesty International, Human Rights Watch, USCIRF, US State Department and Nicaraguan organizations. The library has 352 catalogued references; 324 files, about 11,900 pages, are indexed. Every passage carries its document, page and a link to the public original.

The brain runs on the staff member's own computer (`services/brain`, a Bun server on `127.0.0.1:8100`). The portal searches it from the browser, and a local model writes answers. Search queries built from a case therefore never leave that computer, and no outside AI service sees them. The library itself is public and holds no testimony.

```mermaid
flowchart LR
  Portal["Staff portal<br/>(browser)"] -->|"POST /search<br/>localhost only"| Brain["services/brain<br/>hybrid search"]
  Brain --> Index[("brain.sqlite<br/>passages, BM25, vectors")]
  Portal -->|"passages + question<br/>localhost only"| Model["Local model<br/>(OpenAI-compatible)"]
```

## What it does in the portal

- **Preguntar (Ask):** the main way into the library. A conversation in which the local model answers only from the passages found for each question and cites every statement with a numbered pill; the selected answer's sources sit beside the thread, each with its page, a link to the source and "Show in library". Follow-up questions keep the last two answers as context. The conversation lives only in the open tab and is cleared on reload or when the portal locks.
- **Biblioteca (Library):** search with filters by section, organization, language and year. Each result shows the document, page and an excerpt, links to the source (opening the PDF at that page), can be copied as a citation, and offers "Ask about this document". Above the results, the same words can be sent to Ask as a question.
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

Answers need a local OpenAI-compatible model server (for example oMLX, llama.cpp or Ollama) that allows the portal's origin in its CORS settings; see the model settings panel in the portal.
