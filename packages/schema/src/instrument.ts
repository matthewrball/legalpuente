import type { Localized } from './i18n';

/** Documentation instruments supplied by the instrument authors. */
export const INSTRUMENT_IDS = [
  'general',
  'detention',
  'persecution',
  'displacement',
  'gender',
  'confiscation',
  'environmental',
  'desca',
  'religion',
] as const;
export type InstrumentId = (typeof INSTRUMENT_IDS)[number];

/** Tags printed next to questions in the source instruments: [J] legal, [F] health, [S] sensitive. */
export type QuestionTag = 'legal' | 'health' | 'sensitive';

/**
 * respondent: shown in the self-service PWA.
 * staff: completed by the organization during review (interviewer control data, interviewer observations).
 */
export type Audience = 'respondent' | 'staff';

export interface Choice {
  /** snake_case, stable, unique within the question. Never rename once shipped: it is stored in submissions. */
  value: string;
  label: Localized;
  /** Selecting it reveals a free-text field ("Otro", "Sí — ¿cuáles?"). */
  specify?: boolean;
  /** Visible label of that free-text field ("Número o usuario de Signal"). Defaults to a generic "especifique". */
  specifyLabel?: Localized;
  /** Keyboard for that free-text field. Defaults to plain text. */
  specifyType?: 'email' | 'tel';
  /** In a multi-select, selecting it clears the other choices ("Ninguno"). */
  exclusive?: boolean;
}

export interface TableColumn {
  id: string;
  label: Localized;
  input: 'text' | 'date' | 'choice';
  choices?: readonly Choice[];
}

export type Condition =
  /** A single/multi question has this value selected. */
  | { question: string; is: string }
  /** The question has any answer. */
  | { question: string; answered: true }
  | { any: readonly Condition[] };

interface QuestionBase {
  /** Globally unique and stable: `${instrumentId}.${ref}`, e.g. "general.D.1". */
  id: string;
  /** Numbering in the source instrument ("D.1"). Unnumbered fields get a descriptive ref ("D.fecha"). */
  ref: string;
  /** Respondent-facing wording, addressed to the person in second person (usted / you). */
  prompt: Localized;
  /** Guidance printed under the question in the source instrument, rewritten for the respondent. */
  help?: Localized;
  tags?: readonly QuestionTag[];
  /** Defaults to 'respondent'. */
  audience?: Audience;
  showIf?: Condition;
  /**
   * Defaults to true: the PWA offers «Prefiero no responder», the single opt-out shared by every question.
   * False where an opt-out makes no sense (who is telling the account, a checklist that already has "Ninguno").
   */
  declinable?: boolean;
}

export type Question =
  | (QuestionBase & { input: 'shortText' })
  /** Narrative answer: a growing text area with the full dictation panel (the PWA offers dictation in every text field). */
  | (QuestionBase & { input: 'longText' })
  /** Exact date, or approximate free text ("abril de 2018"). */
  | (QuestionBase & { input: 'date' })
  | (QuestionBase & { input: 'number'; min?: number; max?: number; unit?: Localized })
  | (QuestionBase & { input: 'single'; choices: readonly Choice[] })
  | (QuestionBase & { input: 'multi'; choices: readonly Choice[] })
  /** Repeating rows: victims, alleged perpetrators, properties, episodes. */
  | (QuestionBase & { input: 'table'; columns: readonly TableColumn[]; rowNoun: Localized });

export type QuestionInput = Question['input'];

export interface Section {
  /** Letter used in the source instrument ("D"). */
  id: string;
  title: Localized;
  /** Title shown in the self-service PWA when the source title addresses the interviewer. */
  respondentTitle?: Localized;
  intro?: Localized;
  /** Defaults to 'respondent'. A staff section is hidden from the PWA. */
  audience?: Audience;
  /** Entire section is sensitive: the PWA asks before entering it. */
  sensitive?: boolean;
  questions: readonly Question[];
}

/** One row of the informed-consent table (Parte II). Each instrument lists its own forwarding mechanisms. */
export interface ConsentItem {
  /** Shared ids across instruments where the meaning is identical; see COMMON_CONSENT in instruments/common.ts. */
  id: string;
  label: Localized;
}

export interface GlossaryEntry {
  term: Localized;
  definition: Localized;
}

/** Annex B: complaint and protection routes. Feeds the organization's legal knowledge base. */
export interface Mechanism {
  name: Localized;
  does: Localized;
  notes: Localized;
}

/** Annex A: which standard each section draws on. */
export interface StandardMapping {
  sections: readonly string[];
  standard: string;
  use: Localized;
}

export interface Instrument {
  id: InstrumentId;
  /** Bump on any change to questions or choices (ISO date of the change). */
  version: string;
  title: Localized;
  /** One plain-language line describing who this form is for. */
  summary: Localized;
  /** Source PDF file name, as delivered by the instrument authors. */
  source: { file: string };
  /** Principal reference standards listed on the cover page. */
  standards: readonly string[];
  consent: readonly ConsentItem[];
  sections: readonly Section[];
  standardsMap: readonly StandardMapping[];
  mechanisms: readonly Mechanism[];
  glossary: readonly GlossaryEntry[];
}
