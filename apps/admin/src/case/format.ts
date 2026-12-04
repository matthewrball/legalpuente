/**
 * Pure formatting helpers for the open case. No React, no case content leaves these functions.
 */
import {
  isVisible,
  tr,
  type Answer,
  type Answers,
  type CaseWorkPayload,
  type Locale,
  type Question,
  type Section,
} from '@legalpuente/schema';
import type { OpenedCase } from '../model';

export type DeclinedReason = Extract<Answer, { kind: 'declined' }>['reason'];

export const DECLINED_LABEL: Record<Locale, Record<DeclinedReason, string>> = {
  es: { dont_know: 'No sabe', dont_remember: 'No recuerda', prefer_not: 'Prefiere no responder' },
  en: { dont_know: 'Does not know', dont_remember: 'Does not remember', prefer_not: 'Prefers not to answer' },
};

/** Calendar date ("2018-07-14") without shifting it through the viewer's time zone. */
export function formatDay(iso: string, locale: Locale): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

export function formatDateTime(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function humanSize(bytes: number, locale: Locale): string {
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

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/wav': 'wav',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
};

export function extensionFor(mimeType: string): string {
  const base = mimeType.split(';')[0]!.trim().toLowerCase();
  if (EXTENSIONS[base]) return EXTENSIONS[base];
  const sub = base.split('/')[1]?.replace(/^x-/, '');
  return sub && /^[a-z0-9]{1,5}$/.test(sub) ? sub : 'bin';
}

export type PreviewKind = 'image' | 'audio' | 'video' | 'pdf' | 'none';

export function previewKind(mimeType: string): PreviewKind {
  const base = mimeType.split(';')[0]!.trim().toLowerCase();
  if (base === 'application/pdf') return 'pdf';
  if (base.startsWith('image/') && base !== 'image/heic' && base !== 'image/heif') return 'image';
  if (base.startsWith('audio/')) return 'audio';
  if (base.startsWith('video/')) return 'video';
  return 'none';
}

/** Labels of the chosen values; unknown values (from an older instrument version) are shown raw. */
export function choiceLabels(question: Question, answer: Extract<Answer, { kind: 'choice' }>, locale: Locale): string[] {
  const choices = 'choices' in question ? question.choices : [];
  return answer.values.map((value) => {
    const choice = choices.find((c) => c.value === value);
    const label = choice ? tr(choice.label, locale) : value;
    const specify = answer.specify?.[value]?.trim();
    return specify ? `${label}: ${specify}` : label;
  });
}

/** Text for one table cell, resolving choice columns to their labels. */
export function tableCell(question: Question, columnId: string, raw: string | undefined, locale: Locale): string {
  if (!raw) return '';
  if (question.input !== 'table') return raw;
  const column = question.columns.find((c) => c.id === columnId);
  if (column?.input === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return formatDay(raw, locale);
  const choice = column?.choices?.find((c) => c.value === raw);
  return choice ? tr(choice.label, locale) : raw;
}

/** A single-line plain rendering of an answer, or null when there is none. */
export function answerText(question: Question, answer: Answer | undefined, locale: Locale): string | null {
  if (!answer) return null;
  switch (answer.kind) {
    case 'text':
      return answer.text.trim() || null;
    case 'date':
      return answer.exact ? formatDay(answer.exact, locale) : answer.approx?.trim() || null;
    case 'number': {
      const unit = question.input === 'number' && question.unit ? ` ${tr(question.unit, locale)}` : '';
      return `${new Intl.NumberFormat(locale).format(answer.value)}${unit}`;
    }
    case 'choice':
      return choiceLabels(question, answer, locale).join(', ');
    case 'table':
      return answer.rows.length ? String(answer.rows.length) : null;
    case 'declined':
      return DECLINED_LABEL[locale][answer.reason];
  }
}

export const isStaffSection = (section: Section): boolean => section.audience === 'staff';

export const isStaffQuestion = (section: Section, question: Question): boolean =>
  isStaffSection(section) || question.audience === 'staff';

/** Respondent answers and staff answers in one map, so `showIf` works across both. */
export function mergedAnswers(testimony: Answers, staff: Answers): Answers {
  return { ...testimony, ...staff };
}

export interface SectionTally {
  visible: Question[];
  answered: number;
  total: number;
}

/** Questions of a section that `showIf` keeps, and how many have an answer (declined counts as answered). */
export function tallySection(section: Section, answers: Answers): SectionTally {
  const visible = section.questions.filter((q) => isVisible(q, answers));
  return { visible, answered: visible.filter((q) => answers[q.id] !== undefined).length, total: visible.length };
}

/** A dated, signed line appended to the case notes. */
export function appendNote(notes: string, entry: { at: Date; email: string; label: string; text: string }): string {
  const stamp = entry.at.toISOString().slice(0, 16).replace('T', ' ');
  const line = `[${stamp} UTC · ${entry.email}] ${entry.label}: ${entry.text.trim()}`;
  return notes.trim() ? `${notes.trimEnd()}\n\n${line}` : line;
}

/** Every org group in use, most used first, excluding the ones already on `except`. */
export function groupSuggestions(cases: readonly OpenedCase[], except: readonly string[] = []): string[] {
  const counts = new Map<string, number>();
  for (const c of cases) for (const g of c.work.groups) counts.set(g, (counts.get(g) ?? 0) + 1);
  return [...counts]
    .filter(([g]) => !except.includes(g))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([g]) => g);
}

export function withGroup(work: CaseWorkPayload, group: string): CaseWorkPayload {
  const name = group.trim();
  if (!name || work.groups.includes(name)) return work;
  return { ...work, groups: [...work.groups, name] };
}

export const shortHash = (hex: string): string => `${hex.slice(0, 8)}…${hex.slice(-4)}`;

/** Recording length as "1:05" (or "1:02:05" past an hour). */
export function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
