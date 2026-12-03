import { api } from '../api';
import { TEST_PHASE } from '../config';
import { useStrings } from '../store';
import { Icon } from '@legalpuente/ui/Icon';

const S = {
  es: {
    title: 'Solo datos ficticios',
    demo: 'Esta es una demostración. Nadie recibirá lo que escriba aquí ni le responderá. No cuente hechos reales.',
    testPhase: 'Esta versión es de prueba. El equipo recibirá lo que envíe, pero todavía no es un canal seguro para hechos reales.',
  },
  en: {
    title: 'Fictional data only',
    demo: 'This is a demonstration. No one will receive what you write here or reply to you. Do not describe real events.',
    testPhase: 'This is a test version. The team will receive what you send, but it is not yet a safe channel for real events.',
  },
};

/**
 * Shown before intake while the app runs without a backend, or during the test phase (backend live, keys not
 * yet held by the organization), so nobody mistakes it for a real channel.
 */
export function DemoBanner() {
  const s = useStrings(S);
  const body = api.mode === 'demo' ? s.demo : TEST_PHASE ? s.testPhase : null;
  if (!body) return null;
  return (
    <div className="demo-banner" role="note">
      <Icon name="alert" />
      <p>
        <strong>{s.title}.</strong> {body}
      </p>
    </div>
  );
}
