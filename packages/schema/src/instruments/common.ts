import type { Choice, ConsentItem, Question } from '../instrument';

/**
 * Consent rows shared word-for-word by every instrument. Forwarding rows (IACHR, UN bodies, UNHCR,
 * Escazú…) differ per instrument and are declared in each instrument file.
 */
export const COMMON_CONSENT = {
  internalUse: {
    id: 'internal_use',
    label: {
      es: 'Uso interno para documentación y análisis de patrones',
      en: 'Internal use for documentation and pattern analysis',
    },
  },
  anonymousPublic: {
    id: 'anonymous_public',
    label: {
      es: 'Uso anónimo en informes públicos',
      en: 'Anonymous use in public reports',
    },
  },
  revealNameConfidentially: {
    id: 'reveal_name_confidentially',
    label: {
      es: 'Revelar su nombre de forma confidencial ante estos organismos',
      en: 'Confidentially disclose your name to these bodies',
    },
  },
  recordAudio: {
    id: 'record_audio',
    label: {
      es: 'Conservar grabaciones de audio de su relato',
      en: 'Keep audio recordings of your account',
    },
  },
  receiveEvidence: {
    id: 'receive_evidence',
    label: {
      es: 'Recibir fotografías, documentos u otras pruebas que usted entregue',
      en: 'Receive photographs, documents or other evidence you provide',
    },
  },
  recontact: {
    id: 'recontact',
    label: {
      es: 'Contactarle nuevamente para ampliar la información',
      en: 'Contact you again to expand on the information',
    },
  },
} as const satisfies Record<string, ConsentItem>;

export const YES_NO_UNKNOWN: readonly Choice[] = [
  { value: 'yes', label: { es: 'Sí', en: 'Yes' } },
  { value: 'no', label: { es: 'No', en: 'No' } },
  { value: 'unknown', label: { es: 'No sabe', en: "Don't know" } },
];

export const YES_NO: readonly Choice[] = [
  { value: 'yes', label: { es: 'Sí', en: 'Yes' } },
  { value: 'no', label: { es: 'No', en: 'No' } },
];

/**
 * Annex D, "Hoja de identificación reservada". Collected once per submission, encrypted on the device to
 * the organization's identity key, and stored apart from the testimony.
 */
export const IDENTITY_SHEET: readonly Question[] = [
  {
    id: 'identity.full_name',
    ref: 'Anexo D.nombre',
    input: 'shortText',
    prompt: { es: 'Nombre completo', en: 'Full name' },
    help: {
      es: 'Se guarda cifrado y separado de su relato. Solo lo verá el equipo autorizado.',
      en: 'Stored encrypted and separate from your account. Only the authorized team will see it.',
    },
  },
  {
    id: 'identity.alias',
    ref: 'Anexo D.alias',
    input: 'shortText',
    prompt: {
      es: '¿Con qué nombre o alias prefiere que le llamemos?',
      en: 'What name or alias would you like us to use?',
    },
  },
  {
    id: 'identity.id_document',
    ref: 'Anexo D.documento',
    input: 'shortText',
    prompt: { es: 'Documento de identidad', en: 'Identity document' },
    help: {
      es: 'Solo si lo autoriza y es necesario para presentar el caso.',
      en: 'Only if you authorize it and it is needed to file the case.',
    },
  },
  {
    id: 'identity.secure_contact',
    ref: 'Anexo D.contacto',
    input: 'longText',
    prompt: {
      es: '¿Cuál es un medio seguro para contactarle y en qué horario?',
      en: 'What is a safe way to contact you, and at what times?',
    },
    help: {
      es: 'Por ejemplo: Signal, correo cifrado o un número que no esté vigilado.',
      en: 'For example: Signal, encrypted email, or a number that is not monitored.',
    },
  },
  {
    id: 'identity.witnesses',
    ref: 'Anexo D.testigos',
    input: 'table',
    prompt: {
      es: 'Testigos que podrían declarar y cómo contactarles',
      en: 'Witnesses who could give a statement, and how to reach them',
    },
    rowNoun: { es: 'testigo', en: 'witness' },
    columns: [
      { id: 'name', label: { es: 'Nombre o relación con usted', en: 'Name or relationship to you' }, input: 'text' },
      { id: 'contact', label: { es: 'Contacto', en: 'Contact' }, input: 'text' },
    ],
  },
  {
    id: 'identity.lawyer',
    ref: 'Anexo D.abogado',
    input: 'shortText',
    prompt: {
      es: '¿Tiene un abogado o abogada que lleve su caso? ¿Quién?',
      en: 'Do you have a lawyer handling your case? Who?',
    },
  },
];
