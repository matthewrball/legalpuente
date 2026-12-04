/**
 * Pure helpers for library passages: citations, safe source links, query-term highlighting, excerpts, merging
 * result lists and numbering passages for a model. No network, no DOM.
 */
import type { BrainPassage } from '@legalpuente/schema';

/* ---------- Citations ---------- */

export type CitationStyle = 'text' | 'markdown' | 'html';

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Publication year: the catalogue year, else the first year in the publication date. */
export function passageYear(p: Pick<BrainPassage, 'year' | 'publicationDate'>): number | null {
  if (p.year !== null) return p.year;
  const match = /\b(1[89]\d{2}|20\d{2})\b/.exec(p.publicationDate);
  return match ? Number(match[1]) : null;
}

/** Public http(s) address of the source, or null. Never javascript:, data: or a relative path. */
export function sourceUrl(p: Pick<BrainPassage, 'sourceUrl'>): string | null {
  try {
    const url = new URL(p.sourceUrl.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Link that opens the source; PDFs with a known page open on that page (#page=N). */
export function sourceHref(p: Pick<BrainPassage, 'sourceUrl' | 'page'>): string | null {
  const href = sourceUrl(p);
  if (!href || p.page === null) return href;
  const url = new URL(href);
  if (!url.hash) url.hash = `page=${p.page}`;
  return url.toString();
}

/** "Organization, Title (symbol), year, p. N, URL"; the title in italics for markdown and HTML. */
export function formatCitation(p: BrainPassage, style: CitationStyle = 'text'): string {
  const esc = style === 'html' ? escapeHtml : (t: string) => t;
  const title = p.title.trim();
  const italic = style === 'markdown' ? `*${title}*` : style === 'html' ? `<i>${esc(title)}</i>` : title;
  const symbol = p.docSymbol.trim();
  const year = passageYear(p);
  const url = sourceUrl(p);
  const parts = [
    p.organization.trim() ? esc(p.organization.trim()) : null,
    `${italic}${symbol ? ` (${esc(symbol)})` : ''}`,
    year !== null ? String(year) : null,
    p.page !== null ? `p. ${p.page}` : null,
    url ? esc(url) : null,
  ];
  return parts.filter((x): x is string => Boolean(x)).join(', ');
}

/* ---------- Highlighting ---------- */

const STOPWORDS = new Set(
  (
    'de la el los las del que en y a por con para una uno unos unas sobre como entre sus su al lo le les se no o u ' +
    'mas este esta estos estas ese esa esos esas fue fueron han ha hay ser son era eran que cual cuales donde cuando ' +
    'como quien quienes cuanto cuantos ante bajo desde hasta segun sin tras muy tambien ya ni ' +
    'the and of to in for on with by from that this these those what which who whom when where how why are was ' +
    'were is be been has have had an or not about into than its their they there any all can does did'
  ).split(' '),
);

/** Lowercase, accents stripped: "Detención" → "detencion". */
export const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Search terms of a query, folded and lightly stemmed (words of seven letters or more lose their last two, so
 * "detenciones" also finds "detención"; shorter plurals lose their "s"); stopwords and words under three letters
 * dropped; longest first.
 */
export function queryTerms(query: string): string[] {
  const words = fold(query).match(/[\p{L}\p{N}]+/gu) ?? [];
  const terms = new Set<string>();
  for (const word of words) {
    if (word.length < 3 || STOPWORDS.has(word)) continue;
    const stem = /^\d+$/.test(word) ? word : word.length >= 7 ? word.slice(0, -2) : word.length >= 5 && word.endsWith('s') ? word.slice(0, -1) : word;
    terms.add(stem);
  }
  return [...terms].sort((a, b) => b.length - a.length);
}

export type Range = readonly [start: number, end: number];

const WORD_CHAR = /[\p{L}\p{N}]/u;

/** Where the terms occur in `text` (at the start of a word, accent- and case-insensitive), merged and sorted. */
export function highlightRanges(text: string, terms: readonly string[]): Range[] {
  if (!terms.length || !text) return [];
  // Fold character by character, remembering where each folded character came from.
  let folded = '';
  const origin: number[] = [];
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    const f = fold(ch);
    for (let k = 0; k < f.length; k++) origin.push(i);
    folded += f;
    i += ch.length;
  }
  origin.push(text.length);

  const raw: [number, number][] = [];
  for (const term of terms) {
    for (let at = folded.indexOf(term); at !== -1; at = folded.indexOf(term, at + 1)) {
      if (at > 0 && WORD_CHAR.test(folded[at - 1]!)) continue;
      // Extend to the end of the word, so "detenci" marks the whole "detenciones".
      let end = at + term.length;
      while (end < folded.length && WORD_CHAR.test(folded[end]!)) end++;
      raw.push([origin[at]!, origin[end]!]);
    }
  }
  raw.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: [number, number][] = [];
  for (const [start, end] of raw) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

export interface TextPart {
  text: string;
  hit: boolean;
}

/** `text[start, end)` split into plain and highlighted runs, for rendering as React text (never HTML). */
export function textParts(text: string, ranges: readonly Range[], start = 0, end = text.length): TextPart[] {
  const parts: TextPart[] = [];
  let at = start;
  for (const [s, e] of ranges) {
    if (e <= at || s >= end) continue;
    const from = Math.max(s, at);
    const to = Math.min(e, end);
    if (from > at) parts.push({ text: text.slice(at, from), hit: false });
    parts.push({ text: text.slice(from, to), hit: true });
    at = to;
  }
  if (at < end) parts.push({ text: text.slice(at, end), hit: false });
  return parts;
}

/**
 * A window of at most `max` characters, starting a little before the first highlight and cut at word
 * boundaries. The whole text when it already fits.
 */
export function excerptWindow(text: string, ranges: readonly Range[], max: number): { start: number; end: number } {
  if (text.length <= max) return { start: 0, end: text.length };
  const first = ranges[0]?.[0] ?? 0;
  let start = Math.max(0, Math.min(first - Math.floor(max / 5), text.length - max));
  if (start > 0) {
    const space = text.indexOf(' ', start);
    if (space !== -1 && space < first) start = space + 1;
  }
  let end = Math.min(text.length, start + max);
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end);
    if (space > start + max / 2) end = space;
  }
  return { start, end };
}

/** Collapsed whitespace, cut at a word boundary with an ellipsis. */
export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/* ---------- Answer citations ---------- */

export type CitedPart = { kind: 'text'; text: string } | { kind: 'ref'; n: number; label: string };

/**
 * Splits model text on its citation markers: "[1]", "[2, 5]", "[3-4]" (prefix "") or "[B1]", "[B2, B3]"
 * (prefix "B"). Each cited number becomes its own part; everything else stays text.
 */
export function citedParts(text: string, prefix: '' | 'B'): CitedPart[] {
  const item = `${prefix}\\d+`;
  const marker = new RegExp(`\\[(${item}(?:\\s*[-–]\\s*${item})?(?:\\s*[,;]\\s*${item}(?:\\s*[-–]\\s*${item})?)*)\\]`, 'g');
  const parts: CitedPart[] = [];
  let at = 0;
  for (const match of text.matchAll(marker)) {
    if (match.index > at) parts.push({ kind: 'text', text: text.slice(at, match.index) });
    for (const piece of match[1]!.split(/\s*[,;]\s*/)) {
      const [from, to] = piece.split(/\s*[-–]\s*/).map((x) => Number(x.replace(prefix, '')));
      const last = to !== undefined && to >= from! && to - from! < 20 ? to : from!;
      for (let n = from!; n <= last; n++) parts.push({ kind: 'ref', n, label: `${prefix}${n}` });
    }
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push({ kind: 'text', text: text.slice(at) });
  return parts;
}

/* ---------- Result lists ---------- */

/**
 * Merges ranked lists into one: takes the best remaining passage of each list in turn (so every query
 * contributes), skipping chunks already taken, up to `cap`.
 */
export function mergePassages(lists: readonly (readonly BrainPassage[])[], cap: number): BrainPassage[] {
  const out: BrainPassage[] = [];
  const seen = new Set<string>();
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let rank = 0; rank < longest && out.length < cap; rank++) {
    for (const list of lists) {
      const p = list[rank];
      if (!p || seen.has(p.chunkId)) continue;
      seen.add(p.chunkId);
      out.push(p);
      if (out.length >= cap) break;
    }
  }
  return out;
}

/** Numbered sources for a model prompt: "[B1] Organization, Title (symbol), year, p. N" and the passage text. */
export function modelSources(passages: readonly BrainPassage[], prefix: '' | 'B', maxChars = 1600): string {
  return passages
    .map((p, i) => `[${prefix}${i + 1}] ${formatCitation({ ...p, sourceUrl: '' })}\n${clip(p.text, maxChars)}`)
    .join('\n\n');
}
