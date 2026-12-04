/** Cleaning and chunking of extracted page text. Pure functions, no I/O. */

export const CHUNK_MIN = 900;
export const CHUNK_MAX = 1_300;
export const CHUNK_OVERLAP = 150;
/** Pages with fewer letters than this (covers, blank pages, image-only scans) are not indexed. */
const MIN_PAGE_LETTERS = 60;
/** Lines this close to a page edge are header/footer candidates. */
const EDGE_LINES = 3;

const edgeKey = (line: string) => line.trim().toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ');

function edgeIndexes(lines: string[]): number[] {
  const nonEmpty = lines.flatMap((line, i) => (line.trim() ? [i] : []));
  if (nonEmpty.length <= EDGE_LINES * 2) return nonEmpty;
  return [...nonEmpty.slice(0, EDGE_LINES), ...nonEmpty.slice(-EDGE_LINES)];
}

/** Joins a paragraph's lines, undoing end-of-line hyphenation. */
function joinLines(lines: string[]): string {
  let out = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!out) out = line;
    else if (/\p{L}-$/u.test(out) && /^\p{Ll}/u.test(line)) out = out.slice(0, -1) + line;
    else out += ` ${line}`;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Cleans the pages of one document and returns each page as paragraphs separated by "\n".
 * Lines repeated at the top or bottom of most pages (running headers, footers, page numbers) are removed.
 */
export function cleanPages(pages: string[]): string[] {
  const split = pages.map((page) =>
    page
      .normalize('NFKC')
      .replace(/\u00ad/g, '')
      // Private-use glyphs from symbol fonts are almost always list bullets.
      .replace(/[\ue000-\uf8ff]/g, '•')
      .replace(/\r\n?/g, '\n')
      // Table-of-contents leaders and similar filler.
      .replace(/(?:\.\s?){4,}|(?:_\s?){4,}|(?:-\s?){6,}/g, ' … ')
      .split('\n'),
  );

  const repeated = new Set<string>();
  if (split.length >= 4) {
    const counts = new Map<string, number>();
    for (const lines of split) {
      for (const key of new Set(edgeIndexes(lines).map((i) => edgeKey(lines[i]!)))) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const threshold = Math.max(3, Math.ceil(split.length * 0.5));
    for (const [key, n] of counts) if (n >= threshold) repeated.add(key);
  }

  return split.map((lines) => {
    const drop = new Set(edgeIndexes(lines).filter((i) => repeated.has(edgeKey(lines[i]!))));
    const paragraphs: string[] = [];
    let current: string[] = [];
    lines.forEach((line, i) => {
      if (drop.has(i)) return;
      if (line.trim()) current.push(line);
      else if (current.length) {
        paragraphs.push(joinLines(current));
        current = [];
      }
    });
    if (current.length) paragraphs.push(joinLines(current));
    return paragraphs.filter(Boolean).join('\n');
  });
}

/** Splits text that exceeds `max` at sentence ends, then at word boundaries. */
function splitLong(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const pieces: string[] = [];
  let current = '';
  const push = (part: string) => {
    if (current && current.length + 1 + part.length > max) {
      pieces.push(current);
      current = part;
    } else current = current ? `${current} ${part}` : part;
  };
  for (const sentence of text.split(/(?<=[.!?;:])\s+/)) {
    if (sentence.length <= max) push(sentence);
    else for (const word of sentence.split(' ')) push(word.length > max ? word.slice(0, max) : word);
  }
  if (current) pieces.push(current);
  return pieces;
}

/** The last ~`size` characters of a chunk, starting at a word boundary. */
function tail(text: string, size: number): string {
  if (text.length <= size) return text;
  const slice = text.slice(-size);
  const space = slice.search(/\s/);
  return space === -1 ? slice : slice.slice(space + 1);
}

/**
 * Splits one cleaned page (paragraphs separated by "\n") into passages of roughly CHUNK_MIN–CHUNK_MAX characters,
 * keeping paragraph boundaries where possible and repeating ~CHUNK_OVERLAP characters between consecutive passages.
 */
export function chunkPage(page: string): string[] {
  if ((page.match(/\p{L}/gu)?.length ?? 0) < MIN_PAGE_LETTERS) return [];
  // Units are paragraphs (or pieces of over-long ones); `sep` is how a unit joins the text before it.
  const units = page
    .split('\n')
    .flatMap((p) => splitLong(p, CHUNK_MAX).map((text, i) => ({ text, sep: i === 0 ? '\n' : ' ' })));
  const chunks: string[] = [];
  let current = '';
  /** Whether `current` holds text not already emitted (beyond the overlap). */
  let fresh = false;
  for (let u = 0; u < units.length; u += 1) {
    const { text: unit, sep } = units[u]!;
    if (current && current.length + 1 + unit.length > CHUNK_MAX) {
      // Rather than emit a short passage, take the next paragraph sentence by sentence.
      const sentences = fresh && current.length < CHUNK_MIN ? unit.split(/(?<=[.!?;:])\s+/) : [unit];
      if (sentences.length > 1) {
        units.splice(u, 1, ...sentences.map((text, i) => ({ text, sep: i === 0 ? sep : ' ' })));
        u -= 1;
        continue;
      }
      if (fresh) chunks.push(current);
      const overlap = tail(current, CHUNK_OVERLAP);
      current = overlap.length + 1 + unit.length <= CHUNK_MAX ? `${overlap}${sep}${unit}` : unit;
    } else current = current ? `${current}${sep}${unit}` : unit;
    fresh = true;
    if (current.length >= CHUNK_MIN) {
      chunks.push(current);
      current = tail(current, CHUNK_OVERLAP);
      fresh = false;
    }
  }
  if (fresh) {
    const last = chunks.at(-1);
    // A short remainder joins the previous passage instead of standing alone.
    if (last !== undefined && current.length < CHUNK_MIN / 3) {
      const overlap = tail(last, CHUNK_OVERLAP);
      const rest = current.startsWith(overlap) ? current.slice(overlap.length).replace(/^\n/, '') : current;
      chunks[chunks.length - 1] = `${last}\n${rest}`;
    } else chunks.push(current);
  }
  return chunks;
}
