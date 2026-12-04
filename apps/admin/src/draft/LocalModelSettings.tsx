/**
 * Settings and errors of the local OpenAI-compatible model, shared by assisted drafting and the Library's
 * question panel. Everything lives in React state of the view that uses it: never stored, gone on leaving.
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
    keyHelp: 'Nada de esto se guarda: se borra al salir de esta vista.',
    stopped: 'Generación detenida. El texto parcial se conserva.',
    errors: {
      invalid_url: 'La dirección no es válida. Ejemplo: http://127.0.0.1:8000/v1',
      not_local:
        'Solo se permite un servidor en esta computadora (localhost, 127.0.0.1 o [::1]). El texto no puede enviarse a otra dirección.',
      empty: 'El modelo no devolvió texto. Pruebe con otro modelo o revise el servidor.',
      http: (status: number) => `El servidor local respondió con el error ${status}.`,
      http404: 'Revise que la dirección termine en /v1 y que el modelo exista en el servidor.',
      http401: 'El servidor pide una clave de API.',
      unreachable: (endpoint: string) => `No se pudo conectar con ${endpoint}.`,
    },
    howTo: (origin: string) => [
      `Inicie un servidor compatible con OpenAI en esta computadora y permita el origen ${origin}:`,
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
    keyHelp: 'None of this is saved: it is erased when you leave this view.',
    stopped: 'Generation stopped. The partial text is kept.',
    errors: {
      invalid_url: 'That address is not valid. Example: http://127.0.0.1:8000/v1',
      not_local:
        'Only a server on this computer is allowed (localhost, 127.0.0.1 or [::1]). The text cannot be sent to any other address.',
      empty: 'The model returned no text. Try another model or check the server.',
      http: (status: number) => `The local server answered with error ${status}.`,
      http404: 'Check that the address ends in /v1 and that the model exists on the server.',
      http401: 'The server asks for an API key.',
      unreachable: (endpoint: string) => `Could not connect to ${endpoint}.`,
    },
    howTo: (origin: string) => [
      `Start an OpenAI-compatible server on this computer and allow the origin ${origin}:`,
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
  setEndpoint(value: string): void;
  setModel(value: string): void;
  setApiKey(value: string): void;
}

export function useLocalModelSettings(): LocalModelSettings {
  const [endpoint, setEndpoint] = useState(DEFAULT_ENDPOINT);
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  return { endpoint, model, apiKey, setEndpoint, setModel, setApiKey };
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
      <legend className="caps assist-legend">{s.settings}</legend>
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
      {error.code === 'http' && error.detail ? <p className="assist-detail num">{error.detail}</p> : null}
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
