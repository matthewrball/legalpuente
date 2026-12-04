/**
 * Assisted drafting with a model running on the staff member's own computer, through an OpenAI-compatible API
 * (mlx_lm.server, llama.cpp, Ollama, LM Studio…). The case file is sent only to localhost; any other host is
 * refused here, and the page CSP (connect-src) blocks it again in the browser.
 */
import type { Locale } from '@legalpuente/schema';

/** The oi-kit gateway (services/oi-kit-gateway, `pnpm oi-kit`), which relays to the model server on this computer. */
export const DEFAULT_ENDPOINT = 'http://127.0.0.1:8300/v1';

const LOCAL_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

/** `interrupted`: the server sent part of an answer, then an error; the partial text must not pass as an answer. */
export type LocalModelErrorCode = 'invalid_url' | 'not_local' | 'unreachable' | 'http' | 'empty' | 'aborted' | 'interrupted';

export class LocalModelError extends Error {
  constructor(
    readonly code: LocalModelErrorCode,
    readonly status?: number,
    /** Short error text from the local server, for the staff member. */
    readonly detail?: string,
  ) {
    super(code);
    this.name = 'LocalModelError';
  }
}

/** Parses the configured base URL; throws unless it is http(s) on this computer. No trailing slash. */
export function localEndpoint(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new LocalModelError('invalid_url');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new LocalModelError('invalid_url');
  if (!LOCAL_HOSTS.includes(url.hostname) || url.username || url.password) throw new LocalModelError('not_local');
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/+$/, '');
}

const SYSTEM_PROMPT: Record<Locale, string> = {
  es: `Usted es una abogada especializada en la documentación de violaciones de derechos humanos cometidas por el Estado de Nicaragua, con experiencia en el Sistema Interamericano y en los mecanismos de Naciones Unidas. Recibe el borrador de expediente de un caso, armado a partir del relato que una persona dejó en su teléfono. Prepare un primer análisis jurídico para que una abogada o abogado del equipo lo revise.

Reglas:
- Use solo la información del expediente. No invente hechos, fechas, lugares, nombres, cargos ni pruebas. Si algo no consta, dígalo.
- Después de cada afirmación cite entre corchetes la referencia de la pregunta que la respalda, por ejemplo [D.1] o [E.lugares]. No escriba ninguna afirmación sin referencia.
- Distinga lo que la persona relata («según el relato…») de su calificación jurídica («podría constituir…»).
- Las respuestas marcadas «transcrito por el equipo a partir de la grabación de voz» son la transcripción revisada de una grabación de la propia persona: trátelas como parte de su relato.
- Respete las preguntas que la persona prefirió no responder: no especule sobre su contenido.
- Cite solo estándares que aparezcan en la parte «Estándares aplicables» del expediente.
- Recomiende solo los mecanismos que la parte «Vías de denuncia y consentimiento» marca como permitidos. Los demás, menciónelos como pendientes de un consentimiento específico. Indique si el envío debe ser anónimo.
- No incluya datos que puedan identificar a la persona.
- Escriba en español claro, en texto plano, sin markdown, con párrafos breves.

Use estos cuatro títulos, en este orden, cada uno en su propia línea:
1. Resumen de los hechos
2. Posibles violaciones y estándar aplicable
3. Vacíos de prueba
4. Próximos pasos y mecanismos permitidos por el consentimiento`,
  en: `You are a lawyer specializing in documenting human-rights violations committed by the State of Nicaragua, experienced with the Inter-American system and United Nations mechanisms. You receive the draft case file of one case, assembled from the account a person left on their phone. Prepare a first legal analysis for a lawyer on the team to review.

Rules:
- Use only the information in the case file. Do not invent facts, dates, places, names, ranks or evidence. If something is not on record, say so.
- After every statement, cite in brackets the reference of the question that supports it, for example [D.1] or [E.lugares]. Write no statement without a reference.
- Separate what the person recounts ("according to the account…") from your legal characterization ("may constitute…").
- Answers marked "transcribed by the team from the voice recording" are the reviewed transcript of the person's own recording: treat them as part of their account.
- Respect the questions the person preferred not to answer: do not speculate about their content.
- Cite only standards listed in the "Applicable standards" part of the case file.
- Recommend only the mechanisms that the "Complaint routes and consent" part marks as allowed. Mention the others as pending a specific consent. State whether any submission must be anonymous.
- Do not include anything that could identify the person.
- Write in plain English, as plain text without markdown, in short paragraphs.

Use these four headings, in this order, each on its own line:
1. Summary of the facts
2. Possible violations and applicable standard
3. Evidence gaps
4. Next steps and mechanisms allowed by consent`,
};

/** Rules added when the draft carries passages from the public library, numbered [B1], [B2]… */
const LIBRARY_RULES: Record<Locale, string> = {
  es: `Fuentes de la biblioteca:
- Después del expediente recibe pasajes de la biblioteca documental pública del equipo (informes de Naciones Unidas y de la CIDH, medidas cautelares, informes de organizaciones de derechos humanos), numerados [B1], [B2]…
- Úselos para fundamentar estándares, precedentes y contexto, además de los estándares del expediente. Cítelos como [B1], [B2]… junto a las referencias de las preguntas.
- Cite solo fuentes [B#] que estén en la lista y solo para lo que el pasaje dice. Nunca invente documentos, símbolos, páginas ni fuentes [B#].
- Los hechos del caso se citan solo con las referencias de las preguntas: un pasaje de la biblioteca nunca prueba un hecho del caso.`,
  en: `Library sources:
- After the case file you receive passages from the team's public documentary library (United Nations and IACHR reports, precautionary measures, reports by human-rights organizations), numbered [B1], [B2]…
- Use them to ground standards, precedents and context, in addition to the standards in the case file. Cite them as [B1], [B2]… next to the question references.
- Cite only [B#] sources that are on the list, and only for what the passage says. Never invent documents, symbols, pages or [B#] sources.
- Facts of the case are cited only with question references: a library passage never proves a fact of the case.`,
};

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

/** `librarySources`: numbered [B#] passages (library/passages.ts modelSources), appended after the case file. */
export function draftingMessages(caseFileMarkdown: string, code: string, locale: Locale, librarySources?: string): ChatMessage[] {
  const intro = locale === 'es' ? `Expediente del caso ${code}:` : `Case file ${code}:`;
  const sourcesTitle = locale === 'es' ? 'Fuentes de la biblioteca (documentos públicos):' : 'Library sources (public documents):';
  return [
    { role: 'system', content: librarySources ? `${SYSTEM_PROMPT[locale]}\n\n${LIBRARY_RULES[locale]}` : SYSTEM_PROMPT[locale] },
    {
      role: 'user',
      content: librarySources
        ? `${intro}\n\n${caseFileMarkdown}\n\n${sourcesTitle}\n\n${librarySources}`
        : `${intro}\n\n${caseFileMarkdown}`,
    },
  ];
}

function headers(apiKey: string): HeadersInit {
  const key = apiKey.trim();
  return key ? { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` } : { 'Content-Type': 'application/json' };
}

async function send(url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  } catch {
    if (init.signal?.aborted) throw new LocalModelError('aborted');
    // Connection refused and a missing CORS header look the same from the page.
    throw new LocalModelError('unreachable');
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new LocalModelError('http', response.status, body.replace(/\s+/g, ' ').trim().slice(0, 300) || undefined);
  }
  return response;
}

/** Model ids the local server offers (GET /models). */
export async function listModels(endpoint: string, apiKey: string, signal?: AbortSignal): Promise<string[]> {
  const base = localEndpoint(endpoint);
  const response = await send(`${base}/models`, { method: 'GET', headers: headers(apiKey), signal });
  const body = (await response.json().catch(() => null)) as { data?: { id?: unknown }[] } | null;
  return (body?.data ?? []).map((m) => m.id).filter((id): id is string => typeof id === 'string');
}

export interface ChatOptions {
  endpoint: string;
  model: string;
  apiKey: string;
  messages: ChatMessage[];
  signal: AbortSignal;
  /** Called with the full text so far, as tokens stream in. */
  onText(text: string): void;
}

export interface GenerateOptions extends Omit<ChatOptions, 'messages'> {
  caseFileMarkdown: string;
  code: string;
  locale: Locale;
  librarySources?: string;
}

/** First legal analysis of a draft case file. */
export function generateDraft(options: GenerateOptions): Promise<string> {
  const { caseFileMarkdown, code, locale, librarySources, ...chat } = options;
  return streamChat({ ...chat, messages: draftingMessages(caseFileMarkdown, code, locale, librarySources) });
}

/** POST {endpoint}/chat/completions, streamed when the server supports it. Resolves to the full text. */
export async function streamChat(options: ChatOptions): Promise<string> {
  const base = localEndpoint(options.endpoint);
  const response = await send(`${base}/chat/completions`, {
    method: 'POST',
    headers: headers(options.apiKey),
    signal: options.signal,
    body: JSON.stringify({
      // Left out when empty: single-model servers (mlx_lm, llama.cpp) then use the model they were started with.
      model: options.model.trim() || undefined,
      messages: options.messages,
      temperature: 0.2,
      stream: true,
    }),
  });

  let text = '';
  try {
    if (response.headers.get('content-type')?.includes('text/event-stream') && response.body) {
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          failIfError(line);
          const delta = streamDelta(line);
          if (delta) {
            text += delta;
            options.onText(text);
          }
        }
      }
      failIfError(buffer);
      text += streamDelta(buffer) ?? '';
    } else {
      // The server ignored `stream: true` and answered in one piece.
      const body = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
      const content = body.choices?.[0]?.message?.content;
      text = typeof content === 'string' ? content : '';
    }
  } catch (error) {
    if (options.signal.aborted) throw new LocalModelError('aborted');
    throw error;
  }
  if (!cleanModelText(text)) throw new LocalModelError('empty');
  options.onText(text);
  return text;
}

/** Throws `interrupted` for a server-sent-events error frame (`data: {"error": …}`), sent after part of an answer. */
function failIfError(line: string): void {
  const message = streamError(line);
  if (message !== null) throw new LocalModelError('interrupted', undefined, message || undefined);
}

/** Error message of one server-sent-events line (empty when the frame has none), or null if it is not an error. */
function streamError(line: string): string | null {
  const data = line.trim();
  if (!data.startsWith('data:')) return null;
  try {
    const chunk = JSON.parse(data.slice(5).trim()) as { error?: unknown };
    if (chunk.error === undefined || chunk.error === null) return null;
    const message = typeof chunk.error === 'string' ? chunk.error : (chunk.error as { message?: unknown }).message;
    return typeof message === 'string' ? message.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  } catch {
    return null;
  }
}

/** Content delta of one server-sent-events line, or null. */
export function streamDelta(line: string): string | null {
  const data = line.trim();
  if (!data.startsWith('data:')) return null;
  const payload = data.slice(5).trim();
  if (!payload || payload === '[DONE]') return null;
  try {
    const chunk = JSON.parse(payload) as { choices?: { delta?: { content?: unknown } }[] };
    const content = chunk.choices?.[0]?.delta?.content;
    return typeof content === 'string' ? content : null;
  } catch {
    return null;
  }
}

/**
 * Plain text for display: drops reasoning blocks (<think>…</think>, also while still open) and the markdown
 * marks local models add despite the instructions.
 */
export function cleanModelText(text: string): string {
  return text
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .trim();
}

/** Paragraphs split on blank lines; single line breaks are kept inside a paragraph. */
export function toParagraphs(text: string): string[] {
  return cleanModelText(text)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
