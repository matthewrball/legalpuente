import { api } from '../api';
import { useStrings } from '../store';
import { Icon } from './Icon';

const S = {
  es: {
    title: 'Solo datos ficticios',
    body: 'Esta es una demostración. Nadie recibirá lo que escriba aquí ni le responderá. No cuente hechos reales.',
  },
  en: {
    title: 'Fictional data only',
    body: 'This is a demonstration. No one will receive what you write here or reply to you. Do not describe real events.',
  },
};

/** Shown before intake while the app runs without a backend, so nobody mistakes the demo for a real channel. */
export function DemoBanner() {
  const s = useStrings(S);
  if (api.mode !== 'demo') return null;
  return (
    <div className="demo-banner" role="note">
      <Icon name="alert" />
      <p>
        <strong>{s.title}.</strong> {s.body}
      </p>
    </div>
  );
}
