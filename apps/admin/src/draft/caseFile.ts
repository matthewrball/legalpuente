/**
 * Draft case file: the person's answers rearranged into the parts a lawyer reviews (facts, consent, chronology,
 * account, people, evidence, gaps, standards, routes, health, library sources). Pure and deterministic; no AI,
 * no network. Built only from the testimony (never the identity sheet, which is not in OpenedCase).
 */
import {
  isRespondentQuestion,
  isVisible,
  tr,
  type Answer,
  type Answers,
  type BrainPassage,
  type CaseStatusValue,
  type CaseWorkPayload,
  type ContactChannel,
  type EvidenceItem,
  type InstrumentId,
  type Locale,
  type Question,
  type Section,
  type TestimonyPayload,
} from '@legalpuente/schema';
import { clip, formatCitation } from '../library/passages';
import type { OpenedCase } from '../model';

export type DeclinedReason = Extract<Answer, { kind: 'declined' }>['reason'];
export type LegalStatus = 'answered' | 'declined' | 'missing';

export interface Fact {
  label: string;
  value: string;
  /** Marks urgency, the only fact the document prints in signal red. */
  urgent?: boolean;
}

export interface ConsentRow {
  id: string;
  label: string;
  granted: boolean;
}

export interface ChronologyEntry {
  /** Display date: formatted exact date or the person's own words. */
  when: string;
  /** ISO date when known; sorts the exact entries. */
  exact: string | null;
  ref: string;
  section: string;
  label: string;
  detail: string | null;
}

export interface AccountEntry {
  ref: string;
  prompt: string;
  kind: 'narrative' | 'fact' | 'declined';
  text: string;
  dictated: boolean;
  /** Answered by a voice recording that still awaits transcription; `text` may be empty. */
  pending: boolean;
  /** `text` is (or includes) the team's reviewed transcript of the person's voice recording. */
  teamTranscript: boolean;
}

export interface AccountSection {
  id: string;
  title: string;
  entries: AccountEntry[];
}

export interface CaseTable {
  ref: string;
  section: string;
  prompt: string;
  columns: string[];
  rows: string[][];
}

export interface RefValue {
  ref: string;
  section: string;
  prompt: string;
  value: string;
}

export interface EvidenceFile {
  kind: string;
  mimeType: string;
  size: string;
  description: string;
  sha256: string;
  metadataStripped: boolean;
  /** Voice recording made in the app whose transcription is still pending. */
  pendingTranscript: boolean;
  /** Voice recording the team transcribed (the transcript is in the account). */
  teamTranscript: boolean;
  modifiedAt: string | null;
}

export interface LegalSectionStatus {
  id: string;
  title: string;
  answered: string[];
  declined: string[];
  missing: string[];
}

export interface Gap {
  ref: string;
  section: string;
  prompt: string;
  status: 'missing' | 'declined';
  reason: DeclinedReason | null;
  /** Tagged [S] or inside a section the PWA asks before entering: follow up in person, not by message. */
  sensitive: boolean;
}

export interface StandardRow {
  standard: string;
  sections: string[];
  use: string;
}

export type MechanismAllowed = 'allowed' | 'not_allowed' | 'no_consent_row';

export interface MechanismRow {
  name: string;
  does: string;
  notes: string;
  consent: ConsentRow[];
  allowed: MechanismAllowed;
}

export interface CaseFile {
  code: string;
  locale: Locale;
  instrumentTitle: string;
  facts: Fact[];
  consent: { rows: ConsentRow[]; related: RefValue[] };
  chronology: ChronologyEntry[];
  account: AccountSection[];
  people: { tables: CaseTable[]; choices: RefValue[] };
  evidence: { files: EvidenceFile[]; stated: RefValue[]; legal: LegalSectionStatus[] };
  gaps: Gap[];
  /** Ready to paste into a 'needs_information' message: question wording only, no identifying details. */
  gapMessage: string;
  standards: StandardRow[];
  mechanisms: { rows: MechanismRow[]; nameDisclosure: boolean };
  health: RefValue[];
}

/* ---------- Instrument knowledge the schema does not encode ---------- */

/**
 * Consent row(s) that authorize forwarding to each mechanism, by the mechanism's Spanish name. Read off each
 * instrument's consent table (Parte II) against its Annex B. A mechanism left out has no consent row that clearly
 * covers it: forwarding there needs a new, specific consent.
 */
export const MECHANISM_CONSENT: Readonly<Record<InstrumentId, Readonly<Record<string, readonly string[]>>>> = {
  general: {
    'Comisión Interamericana de Derechos Humanos': ['iachr'],
    'Comité de Derechos Humanos (ONU)': ['un_mechanisms'],
    'Procedimientos especiales de la ONU': ['un_mechanisms'],
    'Grupo de Expertos en Derechos Humanos sobre Nicaragua (ONU)': ['un_mechanisms'],
  },
  detention: {
    'Grupo de Trabajo sobre la Detención Arbitraria (ONU)': ['un_hrc_wgad'],
    'Relator Especial sobre la tortura (ONU)': ['un_sr_torture'],
    'Comité de Derechos Humanos (ONU)': ['un_mechanisms'],
    'Comité contra la Tortura (ONU)': ['un_mechanisms'],
    'Comisión Interamericana de Derechos Humanos': ['iachr'],
    'Grupo de Expertos en Derechos Humanos sobre Nicaragua (ONU)': ['un_mechanisms'],
  },
  persecution: {
    'Comisión Interamericana de Derechos Humanos': ['iachr'],
    'Comité de Derechos Humanos (ONU)': ['un_hrc_wgad'],
    'Grupo de Trabajo sobre la Detención Arbitraria (ONU)': ['un_hrc_wgad'],
    'Relatorías de la ONU (libertad de expresión; reunión pacífica y asociación; defensores; libertad de religión)': [
      'un_special_rapporteurs',
    ],
  },
  displacement: {
    'Comisión Interamericana de Derechos Humanos': ['iachr'],
    ACNUR: ['unhcr'],
    'Relatorías de la ONU (derechos de los migrantes, defensores, libertad de expresión)': ['un_mechanisms'],
    'Comité de Derechos Humanos (ONU)': ['un_mechanisms'],
    'Grupo de Expertos en Derechos Humanos sobre Nicaragua (ONU)': ['un_mechanisms'],
  },
  gender: {
    'Comisión Interamericana de Derechos Humanos': ['iachr'],
    'Relatora Especial de la ONU sobre la violencia contra la mujer y Experto Independiente sobre orientación sexual e identidad de género':
      ['un_sr_vaw'],
    'Comité CEDAW': ['un_sr_vaw'],
    'Comité de Derechos Humanos (ONU)': ['un_sr_vaw'],
    'Grupo de Expertos en Derechos Humanos sobre Nicaragua (ONU)': ['un_ghren'],
  },
  confiscation: {
    'Comisión Interamericana de Derechos Humanos': ['iachr'],
    'Comité de Derechos Humanos (ONU)': ['un_mechanisms'],
    'Grupo de Expertos en Derechos Humanos sobre Nicaragua (ONU)': ['un_mechanisms'],
  },
  environmental: {
    'Comisión Interamericana de Derechos Humanos': ['iachr_redesca'],
    'Relatoría Especial DESCA (REDESCA) de la CIDH': ['iachr_redesca'],
    'Relatorías de la ONU (medio ambiente, pueblos indígenas, personas defensoras, sustancias tóxicas)': [
      'un_special_rapporteurs',
    ],
    'Comité de Apoyo a la Aplicación y el Cumplimiento del Acuerdo de Escazú': ['escazu_committee'],
  },
  desca: {
    'Comisión Interamericana y REDESCA': ['iachr_redesca'],
    'Grupo de Trabajo del Protocolo de San Salvador (GTPSS)': ['pss_working_group'],
    'Relatorías de la ONU (alimentación, salud, educación, vivienda, pobreza extrema)': ['un_special_rapporteurs'],
  },
  religion: {
    'Relator Especial de la ONU sobre la libertad de religión o de creencias': ['un_sr_religion'],
    'Comisión Interamericana de Derechos Humanos': ['iachr'],
    'Comité de Derechos Humanos (ONU)': ['un_mechanisms'],
    'Grupo de Trabajo sobre la Detención Arbitraria (ONU)': ['un_mechanisms'],
    'Grupo de Expertos en Derechos Humanos sobre Nicaragua (ONU)': ['un_mechanisms'],
    'USCIRF (Estados Unidos)': ['uscirf'],
  },
};

/** Choice questions that name who acted (forces, institutions, armed presence). */
export const INVOLVED_CHOICE_QUESTIONS: readonly string[] = ['detention.D.4', 'confiscation.D.2', 'environmental.D.5'];

/** Questions where the person says what proof exists (files may not have been attached). */
export const EVIDENCE_QUESTIONS: readonly string[] = [
  'general.J.1',
  'detention.M.2',
  'detention.F.10',
  'persecution.J.1',
  'persecution.F.2',
  'displacement.L.1',
  'displacement.I.2',
  'gender.J.1',
  'confiscation.I.1',
  'confiscation.C.documentos',
  'environmental.L.1',
  'environmental.E.3',
  'desca.M.1',
];

/** Answers inside the form that narrow the consent table (e.g. what may be shared about sexual violence). */
export const CONSENT_QUESTIONS: readonly string[] = [
  'gender.B.consentimiento_vs_registro',
  'gender.B.consentimiento_vs_compartir',
  'detention.P.4',
];

/** The person's own risk assessment, shown next to the urgency flag. */
const RISK_QUESTIONS: readonly string[] = ['general.H.1'];

/** Free-text table columns that hold a time ("el tercer día", "marzo–mayo 2019"), read into the chronology. */
const TIME_COLUMNS: readonly string[] = ['when', 'dates'];

const GAP_MESSAGE_MAX = 2000;

/* ---------- Wording ---------- */

const T = {
  es: {
    category: 'Categoría',
    instrument: 'Instrumento',
    version: 'versión',
    versionMismatch: 'respondido con la versión',
    received: 'Recibido',
    started: 'Iniciado en el teléfono',
    status: 'Estado',
    urgency: 'Urgencia',
    urgent: 'Urgente: la persona dijo que su vida o seguridad corre peligro ahora',
    notUrgent: 'No marcó peligro inmediato',
    risk: 'Riesgo actual',
    contact: 'Cómo quiere recibir respuesta',
    noContact: 'No eligió un medio',
    language: 'Idioma del relato',
    evidenceCount: 'Archivos de prueba',
    groups: 'Agrupado con',
    unknownCategory: 'Sin categoría',
    files: (n: number) => (n === 1 ? '1 archivo' : `${n} archivos`),
    row: (noun: string, n: number) => `${noun} ${n}`,
    declined: { dont_know: 'No sabe', dont_remember: 'No recuerda', prefer_not: 'Prefiere no responder' },
    channels: { in_app: 'En la aplicación', push: 'Notificaciones', email: 'Correo', signal: 'Signal', whatsapp: 'WhatsApp', sms: 'SMS' },
    languages: { es: 'Español', en: 'Inglés' },
    kinds: { image: 'Imagen', video: 'Video', audio: 'Audio', document: 'Documento', other: 'Otro' },
    statuses: {
      received: 'Recibido',
      in_review: 'En revisión',
      needs_information: 'Necesita información',
      accepted: 'Aceptado',
      report_in_preparation: 'Informe en preparación',
      report_published: 'Informe publicado',
      closed: 'Cerrado',
    },
    gapIntro:
      'Gracias por su relato. Para avanzar con su caso nos ayudaría saber un poco más sobre lo siguiente, solo si puede y quiere contarlo:',
    gapMore: (n: number) => `…y ${n === 1 ? 'una pregunta más' : `${n} preguntas más`}.`,
    appendsTo: 'Agrega información al caso',
    additions: 'Información agregada después',
    pendingTranscript: 'Grabación de voz: transcripción pendiente',
    recordingFor: (ref: string) => `Grabación de voz que responde ${ref}`,
  },
  en: {
    category: 'Category',
    instrument: 'Instrument',
    version: 'version',
    versionMismatch: 'answered with version',
    received: 'Received',
    started: 'Started on the phone',
    status: 'Status',
    urgency: 'Urgency',
    urgent: 'Urgent: the person said their life or safety is in danger right now',
    notUrgent: 'Did not report immediate danger',
    risk: 'Current risk',
    contact: 'How they want to hear back',
    noContact: 'No channel chosen',
    language: 'Language of the account',
    evidenceCount: 'Evidence files',
    groups: 'Grouped with',
    unknownCategory: 'No category',
    files: (n: number) => (n === 1 ? '1 file' : `${n} files`),
    row: (noun: string, n: number) => `${noun} ${n}`,
    declined: { dont_know: 'Does not know', dont_remember: 'Does not remember', prefer_not: 'Prefers not to answer' },
    channels: { in_app: 'In the app', push: 'Notifications', email: 'Email', signal: 'Signal', whatsapp: 'WhatsApp', sms: 'SMS' },
    languages: { es: 'Spanish', en: 'English' },
    kinds: { image: 'Image', video: 'Video', audio: 'Audio', document: 'Document', other: 'Other' },
    statuses: {
      received: 'Received',
      in_review: 'In review',
      needs_information: 'Needs information',
      accepted: 'Accepted',
      report_in_preparation: 'Report in preparation',
      report_published: 'Report published',
      closed: 'Closed',
    },
    gapIntro:
      'Thank you for your account. To move your case forward it would help to know a little more about the following, only if you can and want to share it:',
    gapMore: (n: number) => `…and ${n === 1 ? 'one more question' : `${n} more questions`}.`,
    appendsTo: 'Adds information to case',
    additions: 'Information added later',
    pendingTranscript: 'Voice recording: transcription pending',
    recordingFor: (ref: string) => `Voice recording answering ${ref}`,
  },
} satisfies Record<
  Locale,
  {
    declined: Record<DeclinedReason, string>;
    channels: Record<ContactChannel, string>;
    languages: Record<Locale, string>;
    kinds: Record<EvidenceItem['kind'], string>;
    statuses: Record<CaseStatusValue, string>;
    [key: string]: unknown;
  }
>;

export const declinedLabel = (reason: DeclinedReason, locale: Locale): string => T[locale].declined[reason];

/* ---------- Formatting ---------- */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Calendar date ("2018-07-14") without shifting it through the viewer's time zone. */
export function formatDay(iso: string, locale: Locale): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

function formatDateTime(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' }).format(date);
}

function humanSize(bytes: number, locale: Locale): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

function choiceLabel(choices: readonly { value: string; label: { es: string; en: string } }[] | undefined, value: string, locale: Locale) {
  const choice = choices?.find((c) => c.value === value);
  return choice ? tr(choice.label, locale) : value;
}

function cellText(question: Question, columnId: string, raw: string | undefined, locale: Locale): string {
  const value = raw?.trim();
  if (!value || question.input !== 'table') return value ?? '';
  const column = question.columns.find((c) => c.id === columnId);
  if (column?.input === 'date' && ISO_DAY.test(value)) return formatDay(value, locale);
  if (column?.input === 'choice') return choiceLabel(column.choices, value, locale);
  return value;
}

/** One plain-text rendering of an answer; null when it carries nothing. */
export function answerText(question: Question, answer: Answer | undefined, locale: Locale): string | null {
  if (!answer) return null;
  switch (answer.kind) {
    case 'text':
      return answer.text.trim() || (answer.transcriptPending ? T[locale].pendingTranscript : null);
    case 'date':
      return answer.exact ? formatDay(answer.exact, locale) : answer.approx?.trim() || null;
    case 'number': {
      const unit = question.input === 'number' && question.unit ? ` ${tr(question.unit, locale)}` : '';
      return `${new Intl.NumberFormat(locale).format(answer.value)}${unit}`;
    }
    case 'choice':
      return answer.values
        .map((value) => {
          const label = choiceLabel('choices' in question ? question.choices : undefined, value, locale);
          const specify = answer.specify?.[value]?.trim();
          return specify ? `${label}: ${specify}` : label;
        })
        .join('; ');
    case 'table': {
      if (question.input !== 'table') return null;
      const rows = answer.rows
        .map((row) =>
          question.columns
            .map((c) => cellText(question, c.id, row[c.id], locale))
            .filter(Boolean)
            .join(' · '),
        )
        .filter(Boolean);
      return rows.length ? rows.join(' | ') : null;
    }
    case 'declined':
      return T[locale].declined[answer.reason];
  }
}

/** answered = something usable; declined = an explicit non-answer; missing = skipped or empty. */
export function statusOf(question: Question, answer: Answer | undefined, locale: Locale): LegalStatus {
  if (answer?.kind === 'declined') return 'declined';
  return answerText(question, answer, locale) === null ? 'missing' : 'answered';
}

/* ---------- Builder ---------- */

interface Asked {
  section: Section;
  question: Question;
  answer: Answer | undefined;
  /** The answer's text is the team's transcript of the person's recording. */
  team: boolean;
}

/** Respondent questions the person was actually shown (showIf honoured), in instrument order. */
function askedQuestions(sections: readonly Section[], answers: Answers, team?: ReadonlySet<string>): Asked[] {
  const asked: Asked[] = [];
  for (const section of sections) {
    if ((section.audience ?? 'respondent') !== 'respondent') continue;
    for (const question of section.questions) {
      if (!isRespondentQuestion(question) || !isVisible(question, answers)) continue;
      asked.push({ section, question, answer: answers[question.id], team: team?.has(question.id) === true });
    }
  }
  return asked;
}

/**
 * The person's answers with the team's reviewed transcripts filled in. A text answer answered by voice whose
 * recording awaited transcription, or whose text is empty while a recording exists, takes the transcripts of the
 * question's recordings (in the order they were made). Dictated text is a partial transcript of the same audio and
 * is replaced; typed text is kept before the transcript. `team` lists the questions that got one.
 */
export function withTeamTranscripts(
  testimony: TestimonyPayload,
  transcripts: CaseWorkPayload['transcripts'],
): { answers: Answers; team: Set<string> } {
  const team = new Set<string>();
  const byQuestion = new Map<string, string[]>();
  for (const e of testimony.evidence) {
    // Recordings of a sub-field (a table cell, an "other" note) do not answer the question's main text.
    const text = e.recording && !e.recording.field ? transcripts?.[e.uploadId]?.text.trim() : undefined;
    if (!text) continue;
    byQuestion.set(e.recording!.questionId, [...(byQuestion.get(e.recording!.questionId) ?? []), text]);
  }
  if (!byQuestion.size) return { answers: testimony.answers, team };
  const answers = { ...testimony.answers };
  for (const [id, texts] of byQuestion) {
    const answer = answers[id];
    if (answer && answer.kind !== 'text') continue;
    const own = answer?.text.trim() ?? '';
    if (own && !answer?.transcriptPending) continue;
    const transcript = texts.join('\n\n');
    answers[id] = {
      kind: 'text',
      text: own && !answer?.dictated ? `${own}\n\n${transcript}` : transcript,
      ...(answer?.dictated ? { dictated: true } : {}),
    };
    team.add(id);
  }
  return { answers, team };
}

const sectionLabel = (section: Section, locale: Locale) => `${section.id}. ${tr(section.title, locale)}`;

/** `max`: shorten the answer to this many characters (the team-transcript label is kept). */
function refValue(a: Asked, locale: Locale, max?: number): RefValue | null {
  const text = answerText(a.question, a.answer, locale);
  if (text === null) return null;
  const short = max ? truncate(text, max) : text;
  const value = a.team ? `${short} (${CASE_FILE_STRINGS[locale].teamTranscript})` : short;
  return { ref: a.question.ref, section: sectionLabel(a.section, locale), prompt: tr(a.question.prompt, locale), value };
}

function truncate(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

export function buildCaseFile(item: OpenedCase, locale: Locale): CaseFile {
  const t = T[locale];
  const { instrument, testimony, record } = item;
  const transcripts = item.work.transcripts;
  const { answers, team } = withTeamTranscripts(testimony, transcripts);
  const asked = askedQuestions(instrument.sections, answers, team);
  const byId = new Map(asked.map((a) => [a.question.id, a]));
  const pick = (ids: readonly string[]) =>
    ids.flatMap((id) => {
      const a = byId.get(id);
      const value = a && refValue(a, locale);
      return value ? [value] : [];
    });

  /* (a) Facts */
  const versionText =
    testimony.instrumentVersion === instrument.version
      ? `${tr(instrument.title, locale)} (${t.version} ${instrument.version})`
      : `${tr(instrument.title, locale)} (${t.versionMismatch} ${testimony.instrumentVersion}; ${t.version} ${instrument.version})`;
  const facts: Fact[] = [
    { label: t.category, value: item.category ? tr(item.category.label, locale) : t.unknownCategory },
    { label: t.instrument, value: versionText },
    { label: t.received, value: formatDateTime(record.receivedAt, locale) },
    { label: t.started, value: formatDateTime(testimony.startedAt, locale) },
    { label: t.status, value: t.statuses[record.status] },
    { label: t.urgency, value: testimony.urgent ? t.urgent : t.notUrgent, urgent: testimony.urgent || undefined },
    ...pick(RISK_QUESTIONS).map((r) => ({ label: `${t.risk} (${r.ref})`, value: r.value })),
    {
      label: t.contact,
      value: testimony.contactChannels.length
        ? testimony.contactChannels.map((c) => t.channels[c]).join(', ')
        : t.noContact,
    },
    { label: t.language, value: t.languages[testimony.locale] },
    { label: t.evidenceCount, value: t.files(testimony.evidence.length) },
  ];
  if (item.work.groups.length) facts.push({ label: t.groups, value: item.work.groups.join(', ') });
  if (record.appendsTo) facts.push({ label: t.appendsTo, value: record.appendsTo });
  if (record.additions.length) facts.push({ label: t.additions, value: record.additions.join(', ') });

  /* (b) Consent */
  const consentRows: ConsentRow[] = instrument.consent.map((c) => ({
    id: c.id,
    label: tr(c.label, locale),
    granted: testimony.consent[c.id] === true,
  }));

  /* (c) Chronology */
  const chronology: ChronologyEntry[] = [];
  for (const a of asked) {
    const { question, answer, section } = a;
    const base = { ref: question.ref, section: sectionLabel(section, locale) };
    if (question.input === 'date' && answer?.kind === 'date') {
      const exact = answer.exact && ISO_DAY.test(answer.exact) ? answer.exact : null;
      const when = exact ? formatDay(exact, locale) : answer.approx?.trim();
      if (when) chronology.push({ ...base, when, exact, label: tr(question.prompt, locale), detail: null });
    }
    if (question.input === 'table' && answer?.kind === 'table') {
      const timeColumns = question.columns.filter((c) => c.input === 'date' || TIME_COLUMNS.includes(c.id));
      if (!timeColumns.length) continue;
      const otherColumns = question.columns.filter((c) => !timeColumns.includes(c));
      answer.rows.forEach((row, index) => {
        const detail = otherColumns
          .map((c) => cellText(question, c.id, row[c.id], locale))
          .filter(Boolean)
          .slice(0, 2)
          .join(' · ');
        for (const column of timeColumns) {
          const raw = row[column.id]?.trim();
          if (!raw) continue;
          const exact = ISO_DAY.test(raw) ? raw : null;
          chronology.push({
            ...base,
            when: exact ? formatDay(exact, locale) : raw,
            exact,
            label: `${tr(question.prompt, locale)} — ${t.row(tr(question.rowNoun, locale), index + 1)}`,
            detail: detail ? truncate(detail, 160) : null,
          });
        }
      });
    }
  }
  const exactEntries = chronology.filter((e) => e.exact).sort((x, y) => (x.exact! < y.exact! ? -1 : x.exact! > y.exact! ? 1 : 0));
  const sortedChronology = [...exactEntries, ...chronology.filter((e) => !e.exact)];

  /* (d) Account: every non-table answer, grouped by section; narratives verbatim. */
  const account: AccountSection[] = [];
  for (const a of asked) {
    const { question, answer, section } = a;
    if (!answer || question.input === 'table') continue;
    let entry: AccountEntry | null = null;
    const prompt = tr(question.prompt, locale);
    const teamTranscript = a.team;
    if (answer.kind === 'declined') {
      entry = { ref: question.ref, prompt, kind: 'declined', text: t.declined[answer.reason], dictated: false, pending: false, teamTranscript };
    } else if (answer.kind === 'text' && question.input === 'longText') {
      const pending = answer.transcriptPending === true;
      if (answer.text.trim() || pending) {
        entry = { ref: question.ref, prompt, kind: 'narrative', text: answer.text.trim(), dictated: answer.dictated === true, pending, teamTranscript };
      }
    } else {
      const pending = answer.kind === 'text' && answer.transcriptPending === true;
      const text = pending && answer.kind === 'text' && !answer.text.trim() ? '' : answerText(question, answer, locale);
      if (text || pending) {
        const dictated = answer.kind === 'text' && answer.dictated === true;
        entry = { ref: question.ref, prompt, kind: 'fact', text: text ?? '', dictated, pending, teamTranscript };
      }
    }
    if (!entry) continue;
    const last = account.at(-1);
    if (last?.id === section.id) last.entries.push(entry);
    else account.push({ id: section.id, title: tr(section.title, locale), entries: [entry] });
  }

  /* (e) People: tables (health-only tables go to the health part) and choices naming who acted. */
  const tables: CaseTable[] = [];
  for (const { question, answer, section } of asked) {
    if (question.input !== 'table' || answer?.kind !== 'table') continue;
    const healthOnly = question.tags?.includes('health') && !question.tags.includes('legal');
    if (healthOnly) continue;
    const rows = answer.rows
      .map((row) => question.columns.map((c) => cellText(question, c.id, row[c.id], locale)))
      .filter((cells) => cells.some(Boolean));
    if (!rows.length) continue;
    tables.push({
      ref: question.ref,
      section: sectionLabel(section, locale),
      prompt: tr(question.prompt, locale),
      columns: question.columns.map((c) => tr(c.label, locale)),
      rows,
    });
  }

  /* (f) Evidence matrix */
  const refOf = new Map(instrument.sections.flatMap((s) => s.questions.map((q) => [q.id, q.ref] as const)));
  const files: EvidenceFile[] = testimony.evidence.map((e) => ({
    kind: t.kinds[e.kind],
    mimeType: e.mimeType,
    size: humanSize(e.size, locale),
    description:
      e.description?.trim() || (e.recording ? t.recordingFor(refOf.get(e.recording.questionId) ?? e.recording.questionId) : ''),
    sha256: e.sha256.slice(0, 12),
    metadataStripped: e.metadataStripped,
    pendingTranscript: e.recording?.transcription === 'pending' && !transcripts?.[e.uploadId]?.text.trim(),
    teamTranscript: Boolean(e.recording && transcripts?.[e.uploadId]?.text.trim()),
    modifiedAt: e.fileModifiedAt ? formatDateTime(e.fileModifiedAt, locale) : null,
  }));
  const legal: LegalSectionStatus[] = [];
  const gaps: Gap[] = [];
  for (const { question, answer, section } of asked) {
    if (!question.tags?.includes('legal')) continue;
    const status = statusOf(question, answer, locale);
    let row = legal.at(-1);
    if (row?.id !== section.id) {
      row = { id: section.id, title: tr(section.title, locale), answered: [], declined: [], missing: [] };
      legal.push(row);
    }
    row[status].push(question.ref);
    if (status !== 'answered') {
      gaps.push({
        ref: question.ref,
        section: sectionLabel(section, locale),
        prompt: tr(question.prompt, locale),
        status,
        reason: answer?.kind === 'declined' ? answer.reason : null,
        sensitive: section.sensitive === true || question.tags?.includes('sensitive') === true,
      });
    }
  }

  /* (h) Standards whose sections hold at least one answer */
  const answeredSections = new Set(
    asked.filter((a) => statusOf(a.question, a.answer, locale) === 'answered').map((a) => a.section.id),
  );
  const standards: StandardRow[] = instrument.standardsMap
    .filter((m) => m.sections.some((s) => answeredSections.has(s)))
    .map((m) => ({ standard: m.standard, sections: [...m.sections], use: tr(m.use, locale) }));

  /* (i) Mechanisms against consent */
  const mapping = MECHANISM_CONSENT[instrument.id];
  const mechanisms: MechanismRow[] = instrument.mechanisms.map((m) => {
    const ids = mapping[m.name.es] ?? [];
    const consent = ids.flatMap((id) => consentRows.filter((r) => r.id === id));
    const allowed: MechanismAllowed = !consent.length
      ? 'no_consent_row'
      : consent.every((c) => c.granted)
        ? 'allowed'
        : 'not_allowed';
    return { name: tr(m.name, locale), does: tr(m.does, locale), notes: tr(m.notes, locale), consent, allowed };
  });

  /* (j) Health */
  const health = asked
    .filter((a) => a.question.tags?.includes('health') && statusOf(a.question, a.answer, locale) === 'answered')
    .flatMap((a) => {
      const value = refValue(a, locale, a.question.input === 'longText' ? 320 : undefined);
      return value ? [value] : [];
    });

  return {
    code: item.code,
    locale,
    instrumentTitle: tr(instrument.title, locale),
    facts,
    consent: { rows: consentRows, related: pick(CONSENT_QUESTIONS.filter((id) => id.startsWith(`${instrument.id}.`))) },
    chronology: sortedChronology,
    account,
    people: { tables, choices: pick(INVOLVED_CHOICE_QUESTIONS) },
    evidence: { files, stated: pick(EVIDENCE_QUESTIONS), legal },
    gaps,
    gapMessage: gapMessage(gaps, locale),
    standards,
    mechanisms: { rows: mechanisms, nameDisclosure: testimony.consent.reveal_name_confidentially === true },
    health,
  };
}

/**
 * The person sees this on their phone. Question wording only (no refs, no names, no case details). Leaves out
 * what the person already said they prefer not to answer (asking again would disregard that choice) and
 * sensitive questions, which belong in a supported conversation, not a notification.
 */
export function gapMessage(gaps: readonly Gap[], locale: Locale): string {
  const t = T[locale];
  const asks = gaps.filter((g) => g.reason !== 'prefer_not' && !g.sensitive).map((g) => `- ${g.prompt}`);
  if (!asks.length) return '';
  let text = t.gapIntro;
  for (const [i, ask] of asks.entries()) {
    const left = asks.length - i - 1;
    // Keep room for the "…and N more" line while anything is left after this one.
    const reserve = left ? t.gapMore(left).length + 1 : 0;
    if (text.length + 1 + ask.length + reserve > GAP_MESSAGE_MAX) return `${text}\n${t.gapMore(asks.length - i)}`;
    text += `\n${ask}`;
  }
  return text;
}

/* ---------- Library queries ---------- */

/** Choice questions whose answers name the violation: rights affected, acts, charges and laws, forms of harm. */
export const LIBRARY_TERM_QUESTIONS: readonly string[] = [
  'general.E.vida_integridad',
  'general.E.libertad_justicia',
  'general.E.libertades',
  'general.E.nacionalidad_personalidad',
  'general.E.movilidad',
  'general.E.genero',
  'general.E.propiedad',
  'general.E.ambiente_territorio',
  'general.E.desca',
  'general.E.grupos_especificos',
  'detention.F.6',
  'detention.H.2',
  'detention.H.3.golpes',
  'detention.H.3.posiciones',
  'detention.H.3.asfixia',
  'detention.H.3.electricidad',
  'detention.H.3.privaciones',
  'detention.H.3.psicologica',
  'detention.K.1',
  'persecution.D.1',
  'persecution.F.1',
  'persecution.G.2',
  'displacement.C.3',
  'displacement.D.2',
  'displacement.H.1',
  'gender.D.psicologica',
  'gender.D.familia',
  'gender.D.lgbtiq',
  'gender.D.digital',
  'gender.D.economica',
  'confiscation.C.1',
  'confiscation.D.2',
  'environmental.C.2',
  'environmental.D.2',
  'environmental.H.1',
  'environmental.J.1',
  'desca.C.2.motivos',
  'desca.F.3.motivos',
  'desca.G.3.motivos',
];

/** Where the events happened ("question/column" for table cells). Never residence or other profile answers. */
export const LIBRARY_PLACE_QUESTIONS: readonly string[] = [
  'general.D.lugar',
  'detention.E.lugares/place',
  'displacement.D.3',
  'confiscation.C.ubicacion',
  'environmental.C.1',
];

/** Who acted: institution or group choices, plus the institution/authority columns of the responsibles tables. */
export const LIBRARY_ACTOR_QUESTIONS: readonly string[] = ['detention.D.4'];
const ACTOR_COLUMNS: readonly string[] = ['institution', 'authority'];

/** Interview control and the person's profile (age, sex, origin, occupation…): never part of a query. */
const PROFILE_SECTIONS: readonly string[] = ['A', 'B'];
/** Choices that say nothing a library could match. */
const VAGUE_CHOICES: readonly string[] = ['none', 'other', 'unknown', 'not_informed', 'unidentified', 'not_applicable'];

const LIBRARY_TOPIC_GENERAL = { es: 'violaciones de derechos humanos', en: 'human rights violations' };
const LIBRARY_FALLBACK = {
  es: 'medidas cautelares, informes y recomendaciones sobre Nicaragua:',
  en: 'precautionary measures, reports and recommendations on Nicaragua:',
};
const YEAR = /\b(19[5-9]\d|20\d{2})\b/g;

/**
 * Two to four retrieval queries for the public library, built from what the case is about: instrument and
 * category, where and when it happened, which institutions acted and the violation terms the person chose.
 * Leaves out the identity sheet, free narratives, people's features, the profile sections and questions tagged [S].
 * Place and institution answers are copied as typed, so they can still name a person or an address: the queries
 * must only ever go to the brain on the same computer.
 * Inside a sensitive section (torture, forms of violence) only the listed choice terms are used, never typed text.
 */
export function libraryQueries(item: OpenedCase, locale: Locale): string[] {
  const { instrument, testimony, category } = item;
  const asked = askedQuestions(instrument.sections, testimony.answers).filter(
    (a) => !PROFILE_SECTIONS.includes(a.section.id) && !a.question.tags?.includes('sensitive'),
  );
  const years: number[] = [];
  const places: string[] = [];
  const terms: string[] = [];
  const actors: string[] = [];
  const readYears = (text: string | undefined) => {
    for (const m of text?.matchAll(YEAR) ?? []) years.push(Number(m[1]));
  };
  const add = (list: string[], raw: string | undefined) => {
    const value = raw?.replace(/\s+/g, ' ').trim().slice(0, 60).trim();
    if (value && value.length >= 2 && !list.some((x) => x.toLowerCase() === value.toLowerCase())) list.push(value);
  };

  for (const { question, answer, section } of asked) {
    if (!answer) continue;
    if (answer.kind === 'date') readYears(answer.exact ?? answer.approx);
    if (section.sensitive && answer.kind !== 'choice') continue;
    if (answer.kind === 'text' && LIBRARY_PLACE_QUESTIONS.includes(question.id)) {
      add(places, answer.text);
      readYears(answer.text);
    }
    if (answer.kind === 'choice' && 'choices' in question) {
      const list = LIBRARY_TERM_QUESTIONS.includes(question.id) ? terms : LIBRARY_ACTOR_QUESTIONS.includes(question.id) ? actors : null;
      for (const value of list ? answer.values : []) {
        if (list && !VAGUE_CHOICES.includes(value)) add(list, choiceLabel(question.choices, value, locale));
      }
    }
    if (answer.kind === 'table' && question.input === 'table') {
      for (const row of answer.rows) {
        for (const column of question.columns) {
          const cell = row[column.id];
          if (column.input === 'date' || TIME_COLUMNS.includes(column.id)) readYears(cell);
          if (ACTOR_COLUMNS.includes(column.id)) add(actors, cell);
          if (LIBRARY_PLACE_QUESTIONS.includes(`${question.id}/${column.id}`)) add(places, cell);
        }
      }
    }
  }

  const topic = instrument.id === 'general' ? LIBRARY_TOPIC_GENERAL[locale] : tr(instrument.title, locale);
  const shortTopic = category && category.id !== 'unsure' ? tr(category.label, locale) : topic;
  const first = years.length ? Math.min(...years) : null;
  const last = years.length ? Math.max(...years) : null;
  const when = first === null ? '' : first === last ? ` ${first}` : ` ${first}–${last}`;

  const queries = [`${topic} Nicaragua${when}`];
  if (places.length) queries.push(`${places.slice(0, 4).join(', ')}, Nicaragua: ${shortTopic}${when}`);
  if (terms.length) queries.push(`${terms.slice(0, 8).join(', ')} Nicaragua${when}`);
  if (actors.length) queries.push(`${actors.slice(0, 4).join(', ')}: ${shortTopic} Nicaragua`);
  if (queries.length < 2) queries.push(`${LIBRARY_FALLBACK[locale]} ${shortTopic}${when}`);
  return queries.slice(0, 4).map((q) => q.slice(0, 400));
}

/* ---------- Markdown ---------- */

/** Wording of the printed and copied document, shared with DraftView so both say the same thing. */
export const CASE_FILE_STRINGS = {
  es: {
    title: 'Borrador del expediente',
    notice: 'Borrador para revisión de una abogada o abogado. No es un documento final.',
    parts: {
      facts: 'Datos del caso',
      consent: 'Alcance del consentimiento',
      chronology: 'Cronología',
      account: 'Relato de la persona',
      people: 'Personas e instituciones involucradas',
      evidence: 'Matriz de prueba',
      gaps: 'Vacíos por cubrir',
      standards: 'Estándares aplicables',
      mechanisms: 'Vías de denuncia y consentimiento',
      health: 'Salud',
      library: 'Antecedentes de la biblioteca',
    },
    granted: 'Autorizado',
    denied: 'No autorizado',
    use: 'Uso',
    decision: 'Decisión',
    relatedConsent: 'Respuestas del formulario que precisan el consentimiento',
    noChronology: 'No hay fechas en las respuestas.',
    noAccount: 'La persona no dejó respuestas.',
    dictated: 'dictado',
    pending: 'transcripción pendiente',
    pendingEmpty: 'Respondió con una grabación de voz que todavía no se ha transcrito.',
    teamTranscript: 'transcrito por el equipo a partir de la grabación de voz',
    noPeople: 'No hay personas ni instituciones registradas.',
    files: 'Archivos adjuntos',
    noFiles: 'No se adjuntaron archivos.',
    kind: 'Tipo',
    description: 'Descripción',
    size: 'Tamaño',
    hash: 'SHA-256 (inicio)',
    stripped: 'Metadatos',
    strippedYes: 'eliminados',
    strippedNo: 'conservados',
    modified: 'Modificado',
    stated: 'Pruebas que la persona dice tener',
    legalTitle: 'Preguntas jurídicas [J] por sección',
    section: 'Sección',
    answered: 'Respondidas',
    declinedCol: 'Sin respuesta explícita',
    missing: 'Sin responder',
    noGaps: 'Todas las preguntas jurídicas tienen respuesta.',
    gapMessage: 'Mensaje sugerido para "Necesita información"',
    gapMessageEmpty:
      'No hay preguntas para enviar por mensaje: lo pendiente es sensible o la persona prefirió no responderlo.',
    missingShort: 'sin responder',
    sensitive: 'sensible: en conversación',
    noStandards: 'Ninguna sección con respuestas tiene un estándar asociado.',
    sections: 'secciones',
    nameYes: 'La persona autorizó revelar su nombre de forma confidencial ante estos organismos.',
    nameNo: 'La persona no autorizó revelar su nombre: cualquier envío debe ser anónimo.',
    allowed: 'Permitido por el consentimiento',
    notAllowed: 'No permitido: la persona no autorizó',
    noConsentRow: 'Sin fila de consentimiento que lo cubra: enviar solo con un consentimiento específico',
    noHealth: 'No hay respuestas de salud [F].',
    libraryNote:
      'Pasajes de documentos públicos encontrados en la biblioteca del equipo con búsquedas armadas a partir del caso. Las búsquedas no usan la hoja de identidad, los relatos ni las preguntas sensibles; los lugares e instituciones se copian tal como se escribieron y pueden identificar a alguien. Verifique cada pasaje en la fuente.',
    none: '—',
  },
  en: {
    title: 'Draft case file',
    notice: 'Draft for review by a lawyer. Not a final document.',
    parts: {
      facts: 'Case facts',
      consent: 'Scope of consent',
      chronology: 'Chronology',
      account: 'The person’s account',
      people: 'People and institutions involved',
      evidence: 'Evidence matrix',
      gaps: 'Gaps to follow up',
      standards: 'Applicable standards',
      mechanisms: 'Complaint routes and consent',
      health: 'Health',
      library: 'Library sources',
    },
    granted: 'Granted',
    denied: 'Not granted',
    use: 'Use',
    decision: 'Decision',
    relatedConsent: 'Form answers that narrow the consent',
    noChronology: 'There are no dates in the answers.',
    noAccount: 'The person left no answers.',
    dictated: 'dictated',
    pending: 'transcription pending',
    pendingEmpty: 'Answered with a voice recording that has not been transcribed yet.',
    teamTranscript: 'transcribed by the team from the voice recording',
    noPeople: 'No people or institutions recorded.',
    files: 'Attached files',
    noFiles: 'No files were attached.',
    kind: 'Kind',
    description: 'Description',
    size: 'Size',
    hash: 'SHA-256 (prefix)',
    stripped: 'Metadata',
    strippedYes: 'removed',
    strippedNo: 'kept',
    modified: 'Modified',
    stated: 'Evidence the person says exists',
    legalTitle: 'Legal [J] questions by section',
    section: 'Section',
    answered: 'Answered',
    declinedCol: 'Explicit non-answer',
    missing: 'Unanswered',
    noGaps: 'Every legal question has an answer.',
    gapMessage: 'Suggested "Needs information" message',
    gapMessageEmpty: 'Nothing to ask by message: what remains is sensitive or the person preferred not to answer it.',
    missingShort: 'unanswered',
    sensitive: 'sensitive: ask in conversation',
    noStandards: 'No answered section has an associated standard.',
    sections: 'sections',
    nameYes: 'The person authorized confidentially disclosing their name to these bodies.',
    nameNo: 'The person did not authorize disclosing their name: any submission must be anonymous.',
    allowed: 'Allowed by consent',
    notAllowed: 'Not allowed: the person did not consent',
    noConsentRow: 'No consent row covers it: forward only with a specific consent',
    noHealth: 'No health [F] answers.',
    libraryNote:
      'Passages from public documents found in the team library with searches built from the case. The searches leave out the identity sheet, narratives and sensitive questions; places and institutions are copied as typed and can identify someone. Check each passage against the source.',
    none: '—',
  },
};

export const PART_ORDER = [
  'facts',
  'consent',
  'chronology',
  'account',
  'people',
  'evidence',
  'gaps',
  'standards',
  'mechanisms',
  'health',
  'library',
] as const;
export type PartId = (typeof PART_ORDER)[number];

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim() || '—';
const table = (head: string[], rows: string[][]) =>
  [`| ${head.map(cell).join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
const quote = (text: string) =>
  text
    .split('\n')
    .map((line) => (line.trim() ? `> ${line}` : '>'))
    .join('\n');

/** `library`: the [B#] sources found for the case; the part is left out when none are loaded. */
export function caseFileToMarkdown(file: CaseFile, locale: Locale, library: readonly BrainPassage[] = []): string {
  const m = CASE_FILE_STRINGS[locale];
  const out: string[] = [];
  const part = (id: PartId) => out.push('', `## ${PART_ORDER.indexOf(id) + 1}. ${m.parts[id]}`, '');
  const refLine = (r: RefValue) => `- **${r.ref}** ${r.prompt}: ${r.value}`;

  out.push(`# ${m.title} · ${file.code}`, '', `> **${m.notice}**`, '', file.instrumentTitle);

  part('facts');
  for (const f of file.facts) out.push(`- **${f.label}:** ${f.value}`);

  part('consent');
  out.push(table([m.use, m.decision], file.consent.rows.map((r) => [r.label, r.granted ? m.granted : m.denied])));
  if (file.consent.related.length) {
    out.push('', `**${m.relatedConsent}**`, '');
    for (const r of file.consent.related) out.push(refLine(r));
  }

  part('chronology');
  if (!file.chronology.length) out.push(m.noChronology);
  file.chronology.forEach((e, i) => {
    out.push(`${i + 1}. **${e.when}**: ${e.label} (${e.ref}, ${e.section})${e.detail ? `. ${e.detail}` : ''}`);
  });

  part('account');
  if (!file.account.length) out.push(m.noAccount);
  for (const s of file.account) {
    out.push(`### ${s.id}. ${s.title}`, '');
    for (const e of s.entries) {
      const tags = [e.dictated ? m.dictated : '', e.pending ? m.pending : '', e.teamTranscript ? m.teamTranscript : '']
        .filter(Boolean)
        .map((tag) => ` _(${tag})_`)
        .join('');
      const text = e.text || m.pendingEmpty;
      if (e.kind === 'narrative') {
        out.push(`**${e.ref}** ${e.prompt}${tags}`, '', quote(text), '');
      } else {
        out.push(`- **${e.ref}** ${e.prompt}${tags}: ${e.kind === 'declined' || !e.text ? `_${text}_` : text}`, '');
      }
    }
  }

  part('people');
  if (!file.people.tables.length && !file.people.choices.length) out.push(m.noPeople);
  for (const tb of file.people.tables) out.push(`### ${tb.ref} · ${tb.prompt}`, '', table(tb.columns, tb.rows), '');
  for (const r of file.people.choices) out.push(refLine(r));

  part('evidence');
  out.push(`**${m.files}**`, '');
  if (!file.evidence.files.length) out.push(m.noFiles);
  else
    out.push(
      table(
        [m.kind, m.description, m.size, m.hash, m.stripped, m.modified],
        file.evidence.files.map((f) => [
          `${f.kind} (${f.mimeType})`,
          [f.description || m.none, f.pendingTranscript ? m.pending : '', f.teamTranscript ? m.teamTranscript : ''].filter(Boolean).join('; '),
          f.size,
          f.sha256,
          f.metadataStripped ? m.strippedYes : m.strippedNo,
          f.modifiedAt ?? m.none,
        ]),
      ),
    );
  if (file.evidence.stated.length) {
    out.push('', `**${m.stated}**`, '');
    for (const r of file.evidence.stated) out.push(refLine(r));
  }
  out.push('', `**${m.legalTitle}**`, '');
  out.push(
    table(
      [m.section, m.answered, m.declinedCol, m.missing],
      file.evidence.legal.map((s) => [`${s.id}. ${s.title}`, s.answered.join(', '), s.declined.join(', '), s.missing.join(', ')]),
    ),
  );

  part('gaps');
  if (!file.gaps.length) out.push(m.noGaps);
  for (const g of file.gaps) {
    const status = g.reason ? declinedLabel(g.reason, locale) : m.missingShort;
    out.push(`- **${g.ref}** ${g.prompt} (${g.sensitive ? `${status}; ${m.sensitive}` : status})`);
  }
  if (file.gaps.length) out.push('', `**${m.gapMessage}**`, '', file.gapMessage ? quote(file.gapMessage) : m.gapMessageEmpty);

  part('standards');
  if (!file.standards.length) out.push(m.noStandards);
  for (const s of file.standards) out.push(`- **${s.standard}** (${m.sections} ${s.sections.join(', ')}): ${s.use}`);

  part('mechanisms');
  out.push(file.mechanisms.nameDisclosure ? m.nameYes : m.nameNo, '');
  for (const r of file.mechanisms.rows) {
    const verdict = r.allowed === 'allowed' ? m.allowed : r.allowed === 'not_allowed' ? m.notAllowed : m.noConsentRow;
    const basis = r.consent.length ? ` (${r.consent.map((c) => `${c.label}: ${c.granted ? m.granted : m.denied}`).join('; ')})` : '';
    out.push(`- **${r.name}**: ${verdict}${basis}. ${r.does}`);
  }

  part('health');
  if (!file.health.length) out.push(m.noHealth);
  for (const r of file.health) out.push(refLine(r));

  if (library.length) {
    part('library');
    out.push(`_${m.libraryNote}_`, '');
    library.forEach((p, i) => out.push(`- **[B${i + 1}]** ${formatCitation(p, 'markdown')}`, `  > ${clip(p.text, 360)}`));
  }

  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}
