/**
 * Settings and errors of the local OpenAI-compatible model, shared by assisted drafting and the Library's
 * question panel. Address and model are remembered in this browser (they point at a server on this same computer
 * and say nothing about any case); the API key only when the staff member ticks "remember". Prompts and answers
 * are never stored.
 */
import { Icon } from '@legalpuente/ui/Icon';
import { useId, useState } from 'react';
import { useStrings } from '../store';
import './draft.css';
import { DEFAULT_ENDPOINT, listModels, LocalModelError, localEndpoint } from './localModel';

const S = {
  es: {
    settings: 'Servidor local',
    endpoint: 'Dirección del servidor (compatible con OpenAI)',
    model: 'Modelo',
    modelHelp: 'Déjelo vacío si el servidor carga un solo modelo.',
    findModels: 'Buscar modelos',
    noModels: 'El servidor no informó modelos.',
    apiKey: 'Clave de API (opcional)',
    rememberKey: 'Recordar la clave en este navegador',
    keyHelp: 'La dirección y el modelo se recuerdan en este navegador; la clave, solo si marca la casilla. Las preguntas y respuestas no se guardan.',
    stopped: 'Generación detenida. El texto parcial se conserva.',
    errors: {
      invalid_url: 'La dirección no es válida. Ejemplo: http://127.0.0.1:8000/v1',
      not_local:
        'Solo se permite un servidor en esta computadora (localhost, 127.0.0.1 o [::1]). El texto no puede enviarse a otra dirección.',
      empty: 'El modelo no devolvió texto. Pruebe con otro modelo o revise el servidor.',
      interrupted: 'El modelo se detuvo con un error antes de terminar. La respuesta está incompleta: no la use, vuelva a intentarlo.',
      http: (status: number) => `El servidor local respondió con el error ${status}.`,
      http404: 'Revise que la dirección termine en /v1 y que el modelo exista en el servidor.',
      http401: 'El servidor pide una clave de API.',
      unreachable: (endpoint: string) => `No se pudo conectar con ${endpoint}.`,
    },
    howTo: (origin: string) => [
      `Inicie en esta computadora la pasarela oi-kit y, detrás, un servidor de modelos compatible con OpenAI. Si conecta el portal directamente al servidor, permita el origen ${origin}:`,
      'oi-kit: pnpm oi-kit (http://127.0.0.1:8300/v1, reenvía al servidor del puerto 8000)',
      'MLX (Mac): mlx_lm.server --model <modelo> --port 8000',
      'llama.cpp: llama-server -m <modelo>.gguf --port 8000',
      `Ollama: OLLAMA_ORIGINS=${origin} ollama serve, y use http://127.0.0.1:11434/v1`,
      'LM Studio: active «Enable CORS» en el servidor local y use su puerto.',
      'Si el navegador pregunta si esta página puede acceder a su red local, acepte.',
    ],
  },
  en: {
    settings: 'Local server',
    endpoint: 'Server address (OpenAI-compatible)',
    model: 'Model',
    modelHelp: 'Leave it empty if the server loads a single model.',
    findModels: 'Find models',
    noModels: 'The server listed no models.',
    apiKey: 'API key (optional)',
    rememberKey: 'Remember the key in this browser',
    keyHelp: 'The address and model are remembered in this browser; the key only if you tick the box. Questions and answers are not saved.',
    stopped: 'Generation stopped. The partial text is kept.',
    errors: {
      invalid_url: 'That address is not valid. Example: http://127.0.0.1:8000/v1',
      not_local:
        'Only a server on this computer is allowed (localhost, 127.0.0.1 or [::1]). The text cannot be sent to any other address.',
      empty: 'The model returned no text. Try another model or check the server.',
      interrupted: 'The model stopped with an error before finishing. The answer is incomplete: do not use it, try again.',
      http: (status: number) => `The local server answered with error ${status}.`,
      http404: 'Check that the address ends in /v1 and that the model exists on the server.',
      http401: 'The server asks for an API key.',
      unreachable: (endpoint: string) => `Could not connect to ${endpoint}.`,
    },
    howTo: (origin: string) => [
      `Start the oi-kit gateway on this computer and, behind it, an OpenAI-compatible model server. If you connect the portal straight to the server, allow the origin ${origin}:`,
      'oi-kit: pnpm oi-kit (http://127.0.0.1:8300/v1, relays to the server on port 8000)',
      'MLX (Mac): mlx_lm.server --model <model> --port 8000',
      'llama.cpp: llama-server -m <model>.gguf --port 8000',
      `Ollama: OLLAMA_ORIGINS=${origin} ollama serve, and use http://127.0.0.1:11434/v1`,
      'LM Studio: turn on “Enable CORS” in the local server and use its port.',
      'If the browser asks whether this page may access your local network, allow it.',
    ],
  },
};

export interface LocalModelSettings {
  endpoint: string;
  model: string;
  apiKey: string;
  rememberKey: boolean;
  setEndpoint(value: string): void;
  setModel(value: string): void;
  setApiKey(value: string): void;
  setRememberKey(value: boolean): void;
}

const STORAGE_KEY = 'lp-admin-local-model';

type Stored = Pick<LocalModelSettings, 'endpoint' | 'model' | 'apiKey' | 'rememberKey'>;

function readStored(): Stored {
  const fallback: Stored = { endpoint: DEFAULT_ENDPOINT, model: '', apiKey: '', rememberKey: false };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Stored> | null;
    if (!raw) return fallback;
    const text = (value: unknown, otherwise: string) => (typeof value === 'string' ? value : otherwise);
    const rememberKey = raw.rememberKey === true;
    return {
      endpoint: text(raw.endpoint, fallback.endpoint),
      model: text(raw.model, ''),
      apiKey: rememberKey ? text(raw.apiKey, '') : '',
      rememberKey,
    };
  } catch {
    return fallback;
  }
}

function writeStored(settings: Stored): void {
  const { apiKey, ...rest } = settings;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.rememberKey ? settings : rest));
  } catch {
    // Storage full or blocked: the settings still work for this view.
  }
}

export function useLocalModelSettings(): LocalModelSettings {
  const [stored, setStored] = useState(readStored);
  const update = (patch: Partial<Stored>) =>
    setStored((current) => {
      const next = { ...current, ...patch };
      writeStored(next);
      return next;
    });
  return {
    ...stored,
    setEndpoint: (endpoint) => update({ endpoint }),
    setModel: (model) => update({ model }),
    setApiKey: (apiKey) => update({ apiKey }),
    setRememberKey: (rememberKey) => update({ rememberKey }),
  };
}

export const asLocalModelError = (error: unknown): LocalModelError =>
  error instanceof LocalModelError ? error : new LocalModelError('unreachable');

/** Address, model (with "find models") and optional API key, as one fieldset. */
export function LocalModelFields({
  settings,
  disabled,
  onError,
  onFound,
}: {
  settings: LocalModelSettings;
  disabled: boolean;
  onError(error: LocalModelError): void;
  /** Called when the server answered the model list, e.g. to clear a previous error. */
  onFound(): void;
}) {
  const s = useStrings(S);
  const ids = { endpoint: useId(), model: useId(), models: useId(), key: useId(), keyHelp: useId(), modelHelp: useId() };
  const [models, setModels] = useState<string[] | null>(null);
  const { endpoint, model, apiKey } = settings;

  const findModels = async () => {
    try {
      const found = await listModels(endpoint, apiKey);
      setModels(found);
      if (found[0] && !model) settings.setModel(found[0]);
      onFound();
    } catch (e) {
      onError(asLocalModelError(e));
    }
  };

  return (
    <fieldset disabled={disabled}>
      <legend className="sr-only">{s.settings}</legend>
      <label className="assist-label" htmlFor={ids.endpoint}>
        {s.endpoint}
      </label>
      <input
        id={ids.endpoint}
        className="field num"
        type="url"
        inputMode="url"
        spellCheck={false}
        autoComplete="off"
        value={endpoint}
        onChange={(e) => settings.setEndpoint(e.target.value)}
      />

      <label className="assist-label" htmlFor={ids.model}>
        {s.model}
      </label>
      <div className="assist-row">
        <input
          id={ids.model}
          className="field"
          list={ids.models}
          spellCheck={false}
          autoComplete="off"
          aria-describedby={ids.modelHelp}
          value={model}
          onChange={(e) => settings.setModel(e.target.value)}
        />
        <button type="button" className="btn btn-quiet" onClick={findModels}>
          <Icon name="search" small />
          {s.findModels}
        </button>
      </div>
      <datalist id={ids.models}>
        {models?.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <p className="assist-help" id={ids.modelHelp}>
        {models && !models.length ? s.noModels : s.modelHelp}
      </p>

      <label className="assist-label" htmlFor={ids.key}>
        {s.apiKey}
      </label>
      <input
        id={ids.key}
        className="field"
        type="password"
        autoComplete="off"
        spellCheck={false}
        aria-describedby={ids.keyHelp}
        value={apiKey}
        onChange={(e) => settings.setApiKey(e.target.value)}
      />
      <label className="assist-check">
        <input type="checkbox" checked={settings.rememberKey} onChange={(e) => settings.setRememberKey(e.target.checked)} />
        {s.rememberKey}
      </label>
      <p className="assist-help" id={ids.keyHelp}>
        {s.keyHelp}
      </p>
    </fieldset>
  );
}

/** What went wrong with the local model and how to fix it. */
export function LocalModelErrorNote({ error, endpoint }: { error: LocalModelError; endpoint: string }) {
  const s = useStrings(S);
  let shown = endpoint;
  try {
    shown = localEndpoint(endpoint);
  } catch {
    // Shown as typed; the message explains what is wrong with it.
  }
  return (
    <div className="assist-error" role="alert">
      <p className="assist-error-title">
        <Icon name="alert" small />
        {error.code === 'unreachable'
          ? s.errors.unreachable(shown)
          : error.code === 'http'
            ? s.errors.http(error.status ?? 0)
            : error.code === 'aborted'
              ? s.stopped
              : s.errors[error.code]}
      </p>
      {error.code === 'http' && error.status === 404 ? <p>{s.errors.http404}</p> : null}
      {error.code === 'http' && (error.status === 401 || error.status === 403) ? <p>{s.errors.http401}</p> : null}
      {(error.code === 'http' || error.code === 'interrupted') && error.detail ? <p className="assist-detail num">{error.detail}</p> : null}
      {error.code === 'unreachable' ? (
        <ul className="assist-howto">
          {s.howTo(window.location.origin).map((line, i) =>
            i === 0 ? (
              <li key={line} className="assist-howto-lead">
                {line}
              </li>
            ) : (
              <li key={line}>
                <code>{line}</code>
              </li>
            ),
          )}
        </ul>
      ) : null}
    </div>
  );
}
