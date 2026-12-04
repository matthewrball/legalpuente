/**
 * Related-case detection, entirely in the browser over already-decrypted cases. Deterministic and cheap: each
 * case's features are extracted once (WeakMap per case object) and corpus statistics once per case list.
 *
 * Score = noisy-or over independent signals, each a strength in 0..1 times a weight:
 *   group (shared staff group) .70 · text (TF-IDF cosine) .50 · place .45 · perpetrator .40 · institution .30
 *   · period .30 · instrument .08
 * Structured matches are weighted by how rare the shared value is in the current list (normalized IDF), so
 * "Managua" or "2018" alone count for less than "El Chipote" or "abril de 2018".
 */
import type { Answer, Instrument, Localized, Question } from '@legalpuente/schema';
import type { OpenedCase } from './model';

export interface SimilarityReason {
  kind: 'place' | 'period' | 'institution' | 'perpetrator' | 'text' | 'group' | 'instrument';
  label: Localized;
}

export interface SimilarCase {
  item: OpenedCase;
  /** 0..1 */
  score: number;
  reasons: SimilarityReason[];
}

type Kind = SimilarityReason['kind'];

/** Minimum score for `similarCases`. */
const SIMILAR_THRESHOLD = 0.2;
/** Minimum average pairwise score for two groups of cases to merge in `clusterCases`. */
const CLUSTER_THRESHOLD = 0.6;
/** Members compared when naming a cluster. */
const LABEL_SAMPLE = 12;

const WEIGHTS: Record<Kind, number> = {
  group: 0.7,
  text: 0.5,
  place: 0.45,
  perpetrator: 0.4,
  institution: 0.3,
  period: 0.3,
  instrument: 0.08,
};
/** Cosine at which the text signal saturates. */
const TEXT_SATURATION = 0.55;
/** Cosine below which shared words are not offered as a reason. */
const TEXT_REASON_MIN = 0.12;

// ---------------------------------------------------------------------------------------------------------
// Normalization

const MARKS = /\p{M}+/gu;

/** Lowercase, accents removed ("Detención" → "detencion"). */
export function fold(text: string): string {
  return text.normalize('NFD').replace(MARKS, '').toLowerCase();
}

const STOPWORDS = new Set(
  (
    // Spanish
    'a al algo algun alguna algunas alguno algunos ante antes aquel aquella aquello aqui asi aun aunque bajo bien cada casi ' +
    'como con contra cual cuales cuando cuanto de del desde donde dos el ella ellas ello ellos en entonces entre era eran ' +
    'eramos es esa esas ese eso esos esta estaba estaban estado estamos estan estar estas este esto estos estoy fue fueron ' +
    'fui fuimos ha habia habian han hasta hay he hizo hubo la las le les lo los mas me mi mis mucho muchos muy nada ni ' +
    'no nos nosotros nuestra nuestro nunca o otra otras otro otros para pero poco por porque pues que quien quienes se ' +
    'sea segun ser si sido sin sobre solo son su sus tambien tan tanto te tenia tenian tengo ti tiene tienen todo todos ' +
    'tras tu tus un una unas uno unos usted ustedes vez ya yo dijo dijeron decia hace hacia luego despues mientras ' +
    'durante cuenta estuve estuvo tuve tuvo hicieron puede podia pudo cosa cosas dia dias vez veces mismo misma ' +
    'soy naci vivia vivo vivimos sali salimos llegue llegaron decian dicen llamaban apodo ' +
    // English
    'about after again all also am an and any are as at be because been before being but by can could did do does ' +
    'doing down during each few for from further had has have having he her here hers him his how i if in into is it ' +
    'its just me more most my no nor not now of off on once only or other our out over own same she should so some ' +
    'such than that the their them then there these they this those through to too under until up very was we were ' +
    'what when where which while who whom why will with would you your told said day days time'
  ).split(' '),
);

/** Words that say "a place" without saying which one (compared after plural folding). */
const PLACE_GENERIC = new Set(
  (
    'carcel centro departamento municipio comunidad barrio ciudad region sistema penitenciario penitenciaria ' +
    'estacion policia delegacion distrital direccion nicaragua casa calle frente cerca carretera colonia reparto ' +
    'distrito comarca zona lugar sector norte sur este oeste kilometro celda prision penal sede oficina nuestra'
  ).split(' '),
);
/** Words common to most institution names and ranks. */
const INSTITUTION_GENERIC = new Set(
  (
    'nacional general republica direccion departamento delegacion oficina distrital agente miembro grupo ' +
    'jefe oficial comisionado comisionada teniente capitan sargento subcomisionado inspector'
  ).split(' '),
);
/** …plus words that stand in for an unknown name. */
const NAME_GENERIC = new Set([...INSTITUTION_GENERIC, 'policia', 'alias', 'desconocido', 'desconocida', 'unknown', 'nombre']);

/** Folded content words of `text`; with `surface`, also records each word's first spelling as written. */
function tokens(text: string, surface?: Map<string, string>): string[] {
  const out: string[] = [];
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (word.length < 3) continue;
    const t = fold(word);
    if (/^\d+$/.test(t) || STOPWORDS.has(t)) continue;
    out.push(t);
    if (surface && !surface.has(t)) surface.set(t, word);
  }
  return out;
}

/** Folded content words for a search: like `tokens`, but years (and other numbers of four or more digits) count. */
export function searchTerms(text: string): string[] {
  const out: string[] = [];
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    const t = fold(word);
    if (/^\d+$/.test(t) ? t.length < 4 : t.length < 3 || STOPWORDS.has(t)) continue;
    out.push(t);
  }
  return out;
}

/** "El Chipote (DAJ), Managua" → ["El Chipote", "DAJ", "Managua"]. Sentences and lists split too. */
function phrases(text: string): string[] {
  return text
    .split(/[,;/()\n·|]+|[.!?](?:\s|$)|\s[-–—]\s|\s+y\s+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 1);
}

const ARTICLES = new Set(['el', 'la', 'los', 'las']);
const CONNECTORS = new Set(['de', 'del', ...ARTICLES]);
const QUOTED = /["“«]([^"”»]{2,60})["”»]/g;

/**
 * Which value a word names, as written: the quoted alias around it ("«el Profe»"), else the run of capitalized
 * words it belongs to ("Dirección de Auxilio Judicial", "El Chipote"), else the word itself.
 */
function nameAround(phrase: string, words: readonly string[], index: number): string {
  const word = words[index]!;
  for (const m of phrase.matchAll(QUOTED)) if (m[1]!.split(/\s+/).includes(word)) return `«${m[1]!.trim()}»`;
  const proper = (i: number) => {
    const w = words[i];
    return w !== undefined && /^\p{Lu}/u.test(w) && !STOPWORDS.has(fold(w));
  };
  if (!proper(index)) return word;
  let start = index;
  let end = index;
  for (;;) {
    if (proper(start - 1)) start -= 1;
    else if (CONNECTORS.has(fold(words[start - 1] ?? '')) && proper(start - 2)) start -= 2;
    else break;
  }
  for (;;) {
    if (proper(end + 1)) end += 1;
    else if (CONNECTORS.has(fold(words[end + 1] ?? '')) && proper(end + 2)) end += 2;
    else break;
  }
  // A capitalized article opens the name: "El Chipote", "La Modelo".
  const before = words[start - 1];
  if (before && /^\p{Lu}/u.test(before) && ARTICLES.has(fold(before))) start -= 1;
  return words.slice(start, end + 1).join(' ');
}

// ---------------------------------------------------------------------------------------------------------
// Which questions carry which signal. Question ids are stable (they are stored in submissions).

/** Short answers about where things happened or where the property/territory is. */
const PLACE_PROMPT = /\b(lugar|municipio|departamento|comunidad|territorio|d[oó]nde)\b/i;
/** …but not the country of exile, where documents are kept, a religious community or a type of place. */
const NOT_PLACE_PROMPT = /\bpa[ií]s\b|documentos|religios|tipo de lugar/i;
/** Table columns that hold an institution (column `place` holds a place, `name` a perpetrator's name). */
const INSTITUTION_COLUMNS = new Set(['institution', 'authority', 'responsible']);
/** Choice questions whose shared values point to the same apparatus. */
const CHOICE_SIGNALS: Readonly<Record<string, 'perpetrator' | 'institution'>> = {
  'detention.D.4': 'perpetrator', // institution or group the captors belonged to
  'confiscation.D.2': 'institution', // how the property was taken (Attorney General order, court ruling…)
  'detention.F.6': 'institution', // charges brought
  'persecution.F.1': 'institution', // laws invoked
};

const questionIndex = new WeakMap<Instrument, Map<string, Question>>();
/** Question id → question, indexed once per instrument. */
export function questionsOf(instrument: Instrument): Map<string, Question> {
  let map = questionIndex.get(instrument);
  if (!map) {
    map = new Map(instrument.sections.flatMap((s) => s.questions.map((q) => [q.id, q] as const)));
    questionIndex.set(instrument, map);
  }
  return map;
}

/**
 * Place strength of a respondent question: 1 for where it happened, 0.4 for where the person lived (profile
 * section B) or went into exile (most exiles share a destination), 0 when the question is not about place.
 * Narratives mention places in passing and do not count.
 */
function placeFactor(q: Question): number {
  if (q.audience === 'staff' || q.input !== 'shortText') return 0;
  if (!PLACE_PROMPT.test(q.prompt.es) || NOT_PLACE_PROMPT.test(q.prompt.es)) return 0;
  return q.ref.startsWith('B.') || /hacia d[oó]nde/i.test(q.prompt.es) ? 0.4 : 1;
}

// ---------------------------------------------------------------------------------------------------------
// Per-case features

const MONTHS: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8,
  september: 9, october: 10, november: 11, december: 12,
};
const MONTH_NAMES: Record<keyof Localized, readonly string[]> = {
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

interface Facet {
  kind: Exclude<Kind, 'text' | 'instrument'>;
  /** Normalized value shared between cases. */
  key: string;
  /** Matched value as written, for the reason ("El Chipote"). */
  label: Localized;
  /** Relative strength of this facet within its kind. */
  factor: number;
}

interface Features {
  /** TF weights (1 + ln count) over folded tokens. */
  tf: Map<string, number>;
  /** Folded token → first spelling as written, to show shared words with their accents. */
  surface: Map<string, string>;
  facets: Map<string, Facet>;
  instrument: string;
}

function periodsIn(text: string): { year: number; month?: number }[] {
  const out: { year: number; month?: number }[] = [];
  const folded = fold(text);
  const iso = folded.match(/\b(19[5-9]\d|20\d\d)-(\d{2})(?:-\d{2})?\b/);
  if (iso) return [{ year: Number(iso[1]), month: Number(iso[2]) }];
  const years = [...folded.matchAll(/\b(19[5-9]\d|20\d\d)\b/g)].map((m) => Number(m[1]));
  if (years.length === 0) return out;
  const monthWord = folded.match(/\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|january|february|march|april|may|june|july|august|september|october|november|december)\b/);
  const slash = folded.match(/\b(\d{1,2})\/(\d{1,2})\/(19[5-9]\d|20\d\d)\b/);
  const month = monthWord ? MONTHS[monthWord[1]!] : slash ? Number(slash[2]) : undefined;
  out.push({ year: years[0]!, month: month && month >= 1 && month <= 12 ? month : undefined });
  for (const y of years.slice(1)) if (y !== years[0]) out.push({ year: y });
  return out;
}

function sameText(text: string): Localized {
  return { es: text, en: text };
}

function addFacet(facets: Map<string, Facet>, facet: Facet) {
  const id = `${facet.kind}:${facet.key}`;
  const prev = facets.get(id);
  if (!prev || prev.factor < facet.factor) facets.set(id, { ...facet, key: id });
}

function addTokenFacets(facets: Map<string, Facet>, kind: Facet['kind'], text: string, generic: ReadonlySet<string>, factor: number) {
  for (const phrase of phrases(text)) {
    const words = phrase.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));
    words.forEach((word, i) => {
      for (const t of tokens(word)) {
        if (!generic.has(t)) addFacet(facets, { kind, key: t, label: sameText(nameAround(phrase, words, i)), factor });
      }
    });
  }
}

function addPeriodFacets(facets: Map<string, Facet>, text: string) {
  for (const { year, month } of periodsIn(text)) {
    addFacet(facets, { kind: 'period', key: `y${year}`, label: sameText(String(year)), factor: 0.6 });
    if (month) {
      addFacet(facets, {
        kind: 'period',
        key: `m${year}-${String(month).padStart(2, '0')}`,
        label: { es: `${MONTH_NAMES.es[month - 1]} de ${year}`, en: `${MONTH_NAMES.en[month - 1]} ${year}` },
        factor: 1,
      });
    }
  }
}

const featureCache = new WeakMap<OpenedCase, Features>();

function features(item: OpenedCase): Features {
  const cached = featureCache.get(item);
  if (cached) return cached;
  const questions = questionsOf(item.instrument);
  const counts = new Map<string, number>();
  const surface = new Map<string, string>();
  const facets = new Map<string, Facet>();
  const addText = (text: string) => {
    for (const t of tokens(text, surface)) counts.set(t, (counts.get(t) ?? 0) + 1);
  };

  for (const [id, answer] of Object.entries(item.testimony.answers) as [string, Answer][]) {
    const q = questions.get(id);
    switch (answer.kind) {
      case 'text': {
        addText(answer.text);
        const place = q ? placeFactor(q) : 0;
        if (place > 0) addTokenFacets(facets, 'place', answer.text, PLACE_GENERIC, place);
        if (q?.input === 'shortText' && /fecha/i.test(q.prompt.es)) addPeriodFacets(facets, answer.text);
        break;
      }
      case 'date':
        if (answer.exact) addPeriodFacets(facets, answer.exact);
        else if (answer.approx) addPeriodFacets(facets, answer.approx);
        if (answer.approx) addText(answer.approx);
        break;
      case 'choice': {
        for (const text of Object.values(answer.specify ?? {})) addText(text);
        const kind = CHOICE_SIGNALS[id];
        if (!kind || !q || !('choices' in q)) break;
        for (const value of answer.values) {
          const choice = q.choices.find((c) => c.value === value);
          if (choice && value !== 'other' && value !== 'unidentified' && value !== 'not_informed') {
            addFacet(facets, { kind, key: `${id}=${value}`, label: choice.label, factor: 0.5 });
          }
        }
        break;
      }
      case 'table': {
        const columns = q?.input === 'table' ? q.columns : undefined;
        for (const row of answer.rows) {
          for (const [col, cell] of Object.entries(row)) {
            if (!cell.trim()) continue;
            const column = columns?.find((c) => c.id === col);
            if (column?.input === 'choice') continue;
            if (column?.input === 'date') {
              addPeriodFacets(facets, cell);
              continue;
            }
            addText(cell);
            if (col === 'place') addTokenFacets(facets, 'place', cell, PLACE_GENERIC, 1);
            else if (INSTITUTION_COLUMNS.has(col)) addTokenFacets(facets, 'institution', cell, INSTITUTION_GENERIC, 0.7);
            else if (col === 'name') addTokenFacets(facets, 'perpetrator', cell, NAME_GENERIC, 1);
            else if (col === 'dates') addPeriodFacets(facets, cell);
          }
        }
        break;
      }
      default:
        break;
    }
  }

  for (const group of item.work.groups) {
    const key = fold(group).trim().replace(/\s+/g, ' ');
    if (key) addFacet(facets, { kind: 'group', key, label: sameText(group), factor: 1 });
  }

  const tf = new Map<string, number>();
  for (const [t, n] of counts) tf.set(t, 1 + Math.log(n));
  const result: Features = { tf, surface, facets, instrument: item.instrument.id };
  featureCache.set(item, result);
  return result;
}

// ---------------------------------------------------------------------------------------------------------
// Corpus statistics (once per case list)

interface Corpus {
  /** Normalized IDF (0..1) per token. */
  idf: Map<string, number>;
  /** Normalized IDF (0..1) per facet key. */
  facetIdf: Map<string, number>;
  /** L2 norm of each case's TF-IDF vector. */
  norm: WeakMap<OpenedCase, number>;
}

const corpusCache = new WeakMap<readonly OpenedCase[], Corpus>();

function normalizedIdf(df: Map<string, number>, n: number): Map<string, number> {
  const out = new Map<string, number>();
  const top = Math.log(1 + Math.max(n, 2));
  for (const [key, count] of df) out.set(key, Math.log(1 + Math.max(n, 2) / count) / top);
  return out;
}

function corpus(all: readonly OpenedCase[]): Corpus {
  const cached = corpusCache.get(all);
  if (cached) return cached;
  const df = new Map<string, number>();
  const facetDf = new Map<string, number>();
  for (const item of all) {
    const f = features(item);
    for (const t of f.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    for (const key of f.facets.keys()) facetDf.set(key, (facetDf.get(key) ?? 0) + 1);
  }
  const n = all.length;
  const idf = normalizedIdf(df, n);
  // Words used by every case in a list of 3+ carry no information.
  if (n >= 3) for (const [t, count] of df) if (count === n) idf.set(t, 0);
  const norm = new WeakMap<OpenedCase, number>();
  for (const item of all) {
    let sum = 0;
    for (const [t, w] of features(item).tf) sum += (w * (idf.get(t) ?? 0)) ** 2;
    norm.set(item, Math.sqrt(sum));
  }
  const result: Corpus = { idf, facetIdf: normalizedIdf(facetDf, n), norm };
  corpusCache.set(all, result);
  return result;
}

// ---------------------------------------------------------------------------------------------------------
// Pairwise comparison

/** One structured value both cases share, as written in the first case. */
interface Match {
  kind: Facet['kind'];
  label: Localized;
  /** IDF-weighted strength of this value (0..1+). */
  strength: number;
  /** Facet keys behind it, so the same value can be counted across pairs. */
  key: string;
}

interface Comparison {
  score: number;
  /** Filled only when explaining. */
  matches: Match[];
  /** Shared words by contribution, as written in the first case. Filled only when explaining. */
  words: string[];
  cosine: number;
  sameInstrument: boolean;
}

const PREFIX: Record<Kind, Localized> = {
  place: { es: 'Mismo lugar', en: 'Same place' },
  period: { es: 'Mismo período', en: 'Same period' },
  institution: { es: 'Misma institución o mecanismo', en: 'Same institution or mechanism' },
  perpetrator: { es: 'Mismos presuntos responsables', en: 'Same alleged perpetrators' },
  text: { es: 'Relato parecido', en: 'Similar account' },
  group: { es: 'Mismo grupo', en: 'Same group' },
  instrument: { es: 'Mismo formulario', en: 'Same form' },
};

function reasonLabel(kind: Kind, value: Localized): Localized {
  return { es: `${PREFIX[kind].es}: ${value.es}`, en: `${PREFIX[kind].en}: ${value.en}` };
}

function compare(a: OpenedCase, b: OpenedCase, stats: Corpus, explain: boolean): Comparison {
  const fa = features(a);
  const fb = features(b);
  const strength: Record<Kind, number> = { place: 0, period: 0, institution: 0, perpetrator: 0, text: 0, group: 0, instrument: 0 };

  // Structured facets, merged by the value as written in `a` ("Dirección de Auxilio Judicial" covers the tokens
  // "auxilio" and "judicial"). A value counts once, at the strength of its rarest shared token.
  const byLabel = new Map<string, Match>();
  for (const [key, facet] of fa.facets) {
    if (!fb.facets.has(key)) continue;
    const s = facet.kind === 'group' ? 1 : (stats.facetIdf.get(key) ?? 0) * facet.factor;
    const id = `${facet.kind}|${facet.label.es}`;
    const match = byLabel.get(id);
    if (match) {
      match.strength = Math.max(match.strength, s);
      match.key += `+${key}`;
    } else byLabel.set(id, { kind: facet.kind, label: facet.label, strength: s, key });
  }
  for (const match of byLabel.values()) strength[match.kind] += match.strength;

  // TF-IDF cosine.
  const na = stats.norm.get(a) ?? 0;
  const nb = stats.norm.get(b) ?? 0;
  const shared: [string, number][] = [];
  let cosine = 0;
  if (na > 0 && nb > 0) {
    const [small, large] = fa.tf.size <= fb.tf.size ? [fa.tf, fb.tf] : [fb.tf, fa.tf];
    let dot = 0;
    for (const [t, w] of small) {
      const other = large.get(t);
      if (other === undefined) continue;
      const idf = stats.idf.get(t) ?? 0;
      const c = w * other * idf * idf;
      dot += c;
      if (explain && c > 0) shared.push([t, c]);
    }
    cosine = dot / (na * nb);
  }
  strength.text = cosine / TEXT_SATURATION;
  const sameInstrument = fa.instrument === fb.instrument;
  if (sameInstrument) strength.instrument = 1;

  let miss = 1;
  for (const kind of Object.keys(WEIGHTS) as Kind[]) miss *= 1 - WEIGHTS[kind] * Math.min(1, strength[kind]);

  let matches: Match[] = [];
  let words: string[] = [];
  if (explain) {
    // A shared "abril de 2018" already says 2018: drop the bare-year match for that year.
    const monthYears = new Set<string>();
    for (const m of byLabel.values()) for (const y of m.key.matchAll(/period:m(\d{4})-/g)) monthYears.add(y[1]!);
    matches = [...byLabel.values()].filter((m) => !/^period:y(\d{4})$/.test(m.key) || !monthYears.has(m.key.slice(8)));
    words = shared
      .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
      .slice(0, 4)
      .map(([t]) => fa.surface.get(t) ?? t);
  }
  return { score: 1 - miss, matches, words, cosine, sameInstrument };
}

/** Values listed per reason, strongest first. */
const VALUES_PER_REASON = 3;

/** One reason per signal, strongest first, each naming the shared values. */
function reasonsOf(a: OpenedCase, c: Comparison): SimilarityReason[] {
  const out: (SimilarityReason & { weight: number })[] = [];
  const byKind = new Map<Facet['kind'], Match[]>();
  for (const m of c.matches) byKind.set(m.kind, [...(byKind.get(m.kind) ?? []), m]);
  for (const [kind, list] of byKind) {
    list.sort((x, y) => y.strength - x.strength || (x.label.es < y.label.es ? -1 : 1));
    const top = list.slice(0, VALUES_PER_REASON);
    out.push({
      kind,
      label: reasonLabel(kind, { es: top.map((m) => m.label.es).join(' · '), en: top.map((m) => m.label.en).join(' · ') }),
      weight: WEIGHTS[kind] * Math.min(1, list.reduce((sum, m) => sum + m.strength, 0)),
    });
  }
  if (c.cosine >= TEXT_REASON_MIN && c.words.length > 0) {
    out.push({ kind: 'text', label: reasonLabel('text', sameText(c.words.join(', '))), weight: WEIGHTS.text * Math.min(1, c.cosine / TEXT_SATURATION) });
  }
  if (c.sameInstrument) out.push({ kind: 'instrument', label: reasonLabel('instrument', a.instrument.title), weight: WEIGHTS.instrument });
  out.sort((x, y) => y.weight - x.weight || (x.label.es < y.label.es ? -1 : 1));
  return out.map(({ kind, label }) => ({ kind, label }));
}

// ---------------------------------------------------------------------------------------------------------
// Public API

/** Cases most related to `target`, best first. Excludes `target`; only scores above the threshold. */
export function similarCases(target: OpenedCase, all: readonly OpenedCase[], limit = 5): SimilarCase[] {
  const pool = all.includes(target) ? all : [...all, target];
  const stats = corpus(pool);
  const scored: { item: OpenedCase; score: number }[] = [];
  for (const item of all) {
    if (item === target || item.code === target.code) continue;
    const { score } = compare(target, item, stats, false);
    if (score > SIMILAR_THRESHOLD) scored.push({ item, score });
  }
  scored.sort((x, y) => y.score - x.score || (x.item.code < y.item.code ? -1 : 1));
  return scored.slice(0, limit).map(({ item, score }) => ({ item, score, reasons: reasonsOf(target, compare(target, item, stats, true)) }));
}

interface Clustering {
  clusters: OpenedCase[][];
  labels: Map<OpenedCase[], SimilarityReason | undefined>;
}
const clusterCache = new WeakMap<readonly OpenedCase[], Clustering>();

function byCode(a: OpenedCase, b: OpenedCase): number {
  return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
}

function computeClusters(all: readonly OpenedCase[]): Clustering {
  const cached = clusterCache.get(all);
  if (cached) return cached;
  const items = [...all].sort(byCode);
  const stats = corpus(all);
  const n = items.length;
  // sum[i * n + j]: total pairwise score between clusters i and j (average linkage).
  const sum = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const { score } = compare(items[i]!, items[j]!, stats, false);
      sum[i * n + j] = score;
      sum[j * n + i] = score;
    }
  }
  const members: (number[] | null)[] = items.map((_, i) => [i]);
  for (;;) {
    let best = -1;
    let bi = -1;
    let bj = -1;
    for (let i = 0; i < n; i++) {
      const mi = members[i];
      if (!mi) continue;
      for (let j = i + 1; j < n; j++) {
        const mj = members[j];
        if (!mj) continue;
        const avg = sum[i * n + j]! / (mi.length * mj.length);
        if (avg > best) {
          best = avg;
          bi = i;
          bj = j;
        }
      }
    }
    if (best < CLUSTER_THRESHOLD) break;
    members[bi] = [...members[bi]!, ...members[bj]!];
    members[bj] = null;
    for (let k = 0; k < n; k++) {
      sum[bi * n + k] = sum[bi * n + k]! + sum[bj * n + k]!;
      sum[k * n + bi] = sum[bi * n + k]!;
    }
  }

  const labels = new Map<OpenedCase[], SimilarityReason | undefined>();
  const clusters: OpenedCase[][] = [];
  for (const m of members) {
    if (!m || m.length < 2) continue;
    const cluster = m.sort((x, y) => x - y).map((i) => items[i]!);
    // Strongest shared value: total weight of the same structured match across the cluster's pairs (the first
    // LABEL_SAMPLE members are enough to name a large cluster).
    const sample = cluster.slice(0, LABEL_SAMPLE);
    const tally = new Map<string, { match: Match; total: number }>();
    for (let x = 0; x < sample.length; x++) {
      for (let y = x + 1; y < sample.length; y++) {
        for (const match of compare(sample[x]!, sample[y]!, stats, true).matches) {
          const entry = tally.get(match.key) ?? { match, total: 0 };
          entry.total += WEIGHTS[match.kind] * Math.min(1, match.strength);
          tally.set(match.key, entry);
        }
      }
    }
    const top = [...tally.values()].sort((p, q) => q.total - p.total || (p.match.key < q.match.key ? -1 : 1))[0];
    labels.set(
      cluster,
      top
        ? { kind: top.match.kind, label: reasonLabel(top.match.kind, top.match.label) }
        : reasonsOf(cluster[0]!, compare(cluster[0]!, cluster[1]!, stats, true))[0],
    );
    clusters.push(cluster);
  }
  clusters.sort((p, q) => q.length - p.length || byCode(p[0]!, q[0]!));
  const result = { clusters, labels };
  clusterCache.set(all, result);
  return result;
}

/** Groups of two or more related cases (average-linkage clustering), largest first. Deterministic. */
export function clusterCases(all: readonly OpenedCase[]): OpenedCase[][] {
  return computeClusters(all).clusters;
}

/** The strongest reason shared across a cluster returned by `clusterCases(all)`. */
export function clusterReason(all: readonly OpenedCase[], cluster: readonly OpenedCase[]): SimilarityReason | undefined {
  return computeClusters(all).labels.get(cluster as OpenedCase[]);
}
