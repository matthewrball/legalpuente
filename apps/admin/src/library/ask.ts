/**
 * "Preguntar": a question answered by the local model from two kinds of numbered sources only: passages of the
 * organization's open cases (decrypted in this tab) and passages of the public library. The answer must cite
 * them as [1], [2]… Follow-up questions carry the last answers as context, but each answer cites only the
 * sources retrieved for it.
 */
import type { Locale } from '@legalpuente/schema';
import type { ChatMessage } from '../draft/localModel';
import type { AskSource } from './caseSources';
import { clip, formatCitation } from './passages';

/** Library passages retrieved for a question: fewer when case passages come too. */
export const ASK_PASSAGES = 10;
export const ASK_PASSAGES_WITH_CASES = 6;

/** Earlier exchanges sent as context with a follow-up question. */
export const HISTORY_TURNS = 2;

const SYSTEM_PROMPT: Record<Locale, string> = {
  es: `Usted es una abogada que asiste al equipo de LegalPuente, que documenta violaciones de derechos humanos cometidas por el Estado de Nicaragua. Responde preguntas con dos tipos de fuentes numeradas:
- Fragmentos de los casos abiertos de la organización, marcados «Caso LP-…»: testimonios confidenciales, contados por cada persona. Son su relato, no hechos comprobados.
- Pasajes de la biblioteca pública: informes de Naciones Unidas y de la CIDH, medidas cautelares, resoluciones e informes de organizaciones de derechos humanos.
Puede recibir además un resumen de los casos abiertos (código, tipo, fecha, estado, urgencia, grupos).

Reglas:
- Responda solo con lo que dicen las fuentes numeradas y el resumen que recibe con la última pregunta. No use su propio conocimiento para afirmar hechos, cifras, fechas, nombres ni estándares.
- Después de cada afirmación cite entre corchetes el número de la fuente que la respalda, por ejemplo [1] o [2, 5]. Lo que tome del resumen de casos, atribúyalo con el código del caso.
- Distinga siempre lo que cuentan los casos («según el testimonio del caso LP-…») de lo que dicen los documentos públicos.
- Nombre los casos solo por su código. No intente deducir quién es una persona.
- Las respuestas anteriores de la conversación solo sirven para entender a qué se refiere la pregunta; no las cite ni repita sus afirmaciones sin una fuente de la lista actual.
- Si las fuentes no responden la pregunta, o la responden solo en parte, dígalo con claridad en la primera oración y explique qué falta. No complete con suposiciones.
- Nunca invente casos, documentos, símbolos, números de página ni citas. Cite solo números de la lista.
- Si las fuentes se contradicen o corresponden a fechas distintas, señálelo.
- Las fuentes pueden estar en inglés: responda igualmente en español.
- Escriba en español claro, en texto plano sin markdown, con párrafos breves.`,
  en: `You are a lawyer assisting the LegalPuente team, which documents human-rights violations committed by the State of Nicaragua. You answer questions from two kinds of numbered sources:
- Passages of the organization's open cases, marked "Case LP-…": confidential testimonies, as told by each person. They are their account, not established facts.
- Passages of the public library: United Nations and IACHR reports, precautionary measures, resolutions and reports by human-rights organizations.
You may also receive an overview of the open cases (code, type, date, status, urgency, groups).

Rules:
- Answer only with what the numbered sources and the overview that come with the latest question say. Do not use your own knowledge to state facts, figures, dates, names or standards.
- After every statement, cite in brackets the number of the source that supports it, for example [1] or [2, 5]. Attribute anything taken from the case overview with the case code.
- Always keep what the cases recount ("according to the testimony in case LP-…") apart from what public documents say.
- Name cases only by their code. Do not try to work out who a person is.
- Earlier answers in the conversation only help you understand what the question refers to; do not cite them or repeat their statements without a source from the current list.
- If the sources do not answer the question, or answer it only in part, say so plainly in the first sentence and explain what is missing. Do not fill gaps with assumptions.
- Never invent cases, documents, symbols, page numbers or quotations. Cite only numbers on the list.
- If the sources contradict each other or refer to different dates, point it out.
- Sources may be in Spanish: answer in English all the same.
- Write in plain English, as plain text without markdown, in short paragraphs.`,
};

/** A finished exchange, sent as context with a follow-up. */
export interface AskExchange {
  question: string;
  answer: string;
}

/** Answer text without its [n] markers: they point at the sources of that turn, which the model no longer sees. */
export const stripCitations = (text: string): string =>
  text
    .replace(/\s*\[\d+(?:\s*[-–,;]\s*\d+)*\]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .trim();

/**
 * What to search for. A short follow-up ("¿y en 2023?") means little on its own, so it is searched together with
 * the question before it.
 */
export function retrievalQuery(question: string, previous?: string): string {
  const q = question.trim();
  if (!previous || q.split(/\s+/).length > 6) return q;
  return `${previous.trim()} ${q}`;
}

/** "[n] Case LP-… · type · D.1 prompt" or "[n] Organization, Title (symbol), year, p. N", then the text. */
function sourceBlock(source: AskSource, n: number, locale: Locale): string {
  if (source.kind === 'library') return `[${n}] ${formatCitation({ ...source.passage, sourceUrl: '' })}\n${clip(source.passage.text, 1600)}`;
  const p = source.passage;
  const head = `${locale === 'es' ? 'Caso' : 'Case'} ${p.code} · ${p.category} · ${p.ref} ${p.prompt}`;
  return `[${n}] ${head}\n${clip(p.text, 1400)}`;
}

export function askMessages(
  question: string,
  sources: readonly AskSource[],
  locale: Locale,
  { history = [], overview = '' }: { history?: readonly AskExchange[]; overview?: string } = {},
): ChatMessage[] {
  const L =
    locale === 'es'
      ? { q: 'Pregunta', overview: 'Resumen de los casos abiertos', sources: 'Fuentes numeradas', none: '(ninguna)' }
      : { q: 'Question', overview: 'Overview of the open cases', sources: 'Numbered sources', none: '(none)' };
  const body = [
    `${L.q}: ${question.trim()}`,
    overview ? `${L.overview}:\n${overview}` : null,
    `${L.sources}:\n\n${sources.length ? sources.map((s, i) => sourceBlock(s, i + 1, locale)).join('\n\n') : L.none}`,
  ];
  return [
    { role: 'system', content: SYSTEM_PROMPT[locale] },
    ...history.slice(-HISTORY_TURNS).flatMap((h): ChatMessage[] => [
      { role: 'user', content: `${L.q}: ${h.question.trim()}` },
      { role: 'assistant', content: stripCitations(h.answer) },
    ]),
    { role: 'user', content: body.filter(Boolean).join('\n\n') },
  ];
}
