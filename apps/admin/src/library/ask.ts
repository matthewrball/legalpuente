/**
 * "Preguntar a la biblioteca": a question answered by the local model from retrieved library passages only.
 * The passages are numbered [1], [2]… in the prompt and the answer must cite them that way. Follow-up questions
 * carry the last answers as context, but each answer cites only the passages retrieved for it.
 */
import type { BrainPassage, Locale } from '@legalpuente/schema';
import type { ChatMessage } from '../draft/localModel';
import { modelSources } from './passages';

/** Passages retrieved for a question and sent to the model. */
export const ASK_PASSAGES = 10;

/** Earlier exchanges sent as context with a follow-up question. */
export const HISTORY_TURNS = 2;

const SYSTEM_PROMPT: Record<Locale, string> = {
  es: `Usted es una abogada que asiste al equipo de LegalPuente, que documenta violaciones de derechos humanos cometidas por el Estado de Nicaragua. Responde preguntas con una biblioteca de documentos públicos: informes de Naciones Unidas y de la CIDH, medidas cautelares, resoluciones e informes de organizaciones de derechos humanos.

Reglas:
- Responda solo con lo que dicen los pasajes numerados que recibe con la última pregunta. No use su propio conocimiento para afirmar hechos, cifras, fechas, nombres ni estándares.
- Después de cada afirmación cite entre corchetes el número del pasaje que la respalda, por ejemplo [1] o [2, 5]. No escriba ninguna afirmación sin cita.
- Las respuestas anteriores de la conversación solo sirven para entender a qué se refiere la pregunta; no las cite ni repita sus afirmaciones sin un pasaje de la lista actual.
- Si los pasajes no responden la pregunta, o la responden solo en parte, dígalo con claridad en la primera oración y explique qué falta. No complete con suposiciones.
- Nunca invente documentos, símbolos, números de página ni citas. Cite solo números de la lista.
- Si los pasajes se contradicen o corresponden a fechas distintas, señálelo.
- Los pasajes pueden estar en inglés: responda igualmente en español.
- Escriba en español claro, en texto plano sin markdown, con párrafos breves.`,
  en: `You are a lawyer assisting the LegalPuente team, which documents human-rights violations committed by the State of Nicaragua. You answer questions from a library of public documents: United Nations and IACHR reports, precautionary measures, resolutions and reports by human-rights organizations.

Rules:
- Answer only with what the numbered passages that come with the latest question say. Do not use your own knowledge to state facts, figures, dates, names or standards.
- After every statement, cite in brackets the number of the passage that supports it, for example [1] or [2, 5]. Write no statement without a citation.
- Earlier answers in the conversation only help you understand what the question refers to; do not cite them or repeat their statements without a passage from the current list.
- If the passages do not answer the question, or answer it only in part, say so plainly in the first sentence and explain what is missing. Do not fill gaps with assumptions.
- Never invent documents, symbols, page numbers or quotations. Cite only numbers on the list.
- If the passages contradict each other or refer to different dates, point it out.
- Passages may be in Spanish: answer in English all the same.
- Write in plain English, as plain text without markdown, in short paragraphs.`,
};

/** A finished exchange, sent as context with a follow-up. */
export interface AskExchange {
  question: string;
  answer: string;
}

/** Answer text without its [n] markers: they point at the passages of that turn, which the model no longer sees. */
export const stripCitations = (text: string): string =>
  text
    .replace(/\s*\[\d+(?:\s*[-–,;]\s*\d+)*\]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .trim();

/**
 * What to search the library for. A short follow-up ("¿y en 2023?") means little on its own, so it is searched
 * together with the question before it.
 */
export function retrievalQuery(question: string, previous?: string): string {
  const q = question.trim();
  if (!previous || q.split(/\s+/).length > 6) return q;
  return `${previous.trim()} ${q}`;
}

export function libraryMessages(
  question: string,
  passages: readonly BrainPassage[],
  locale: Locale,
  history: readonly AskExchange[] = [],
): ChatMessage[] {
  const q = locale === 'es' ? 'Pregunta' : 'Question';
  const p = locale === 'es' ? 'Pasajes de la biblioteca' : 'Library passages';
  return [
    { role: 'system', content: SYSTEM_PROMPT[locale] },
    ...history.slice(-HISTORY_TURNS).flatMap((h): ChatMessage[] => [
      { role: 'user', content: `${q}: ${h.question.trim()}` },
      { role: 'assistant', content: stripCitations(h.answer) },
    ]),
    { role: 'user', content: `${q}: ${question.trim()}\n\n${p}:\n\n${modelSources(passages, '')}` },
  ];
}
