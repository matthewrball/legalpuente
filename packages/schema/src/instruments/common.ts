import type { Choice, ConsentItem, Question, QuestionTag } from '../instrument';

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

export const YES_NO: readonly Choice[] = [
  { value: 'yes', label: { es: 'Sí', en: 'Yes' } },
  { value: 'no', label: { es: 'No', en: 'No' } },
];

/** Sí (with a field to say which) / No. «Prefiero no responder» comes from the question itself. */
export const YES_WHICH_NO: readonly Choice[] = [
  { value: 'yes', label: { es: 'Sí', en: 'Yes' }, specify: true, specifyLabel: { es: '¿Cuál?', en: 'Which one?' } },
  { value: 'no', label: { es: 'No', en: 'No' } },
];

const withTags = (tags: readonly QuestionTag[] | undefined) => (tags ? { tags } : {});

/** The person's age, as a number. */
export function ageQuestion(
  instrument: string,
  ref: string,
  prompt: { es: string; en: string },
  tags?: readonly QuestionTag[],
): Question {
  return {
    id: `${instrument}.${ref}`,
    ref,
    input: 'number',
    min: 0,
    max: 120,
    unit: { es: 'años', en: 'years' },
    ...withTags(tags),
    prompt,
  };
}

export function sexQuestion(instrument: string, ref: string, tags?: readonly QuestionTag[]): Question {
  return {
    id: `${instrument}.${ref}`,
    ref,
    input: 'single',
    ...withTags(tags),
    prompt: { es: '¿Cuál es su sexo?', en: 'What is your sex?' },
    choices: [
      { value: 'female', label: { es: 'Femenino', en: 'Female' } },
      { value: 'male', label: { es: 'Masculino', en: 'Male' } },
      { value: 'intersex', label: { es: 'Intersexual', en: 'Intersex' } },
    ],
  };
}

export function genderIdentityQuestion(instrument: string, ref: string, tags?: readonly QuestionTag[]): Question {
  return {
    id: `${instrument}.${ref}`,
    ref,
    input: 'shortText',
    ...withTags(tags),
    prompt: {
      es: 'Si desea indicarlo, ¿cuál es su identidad de género?',
      en: 'If you wish to say, what is your gender identity?',
    },
    help: { es: 'Escríbala con sus propias palabras.', en: 'Use your own words.' },
  };
}

/**
 * Shared profile B.1 ("edad, sexo y, si desea indicarlo, identidad de género"), one question per item:
 * B.1a age, B.1b sex, B.1c gender identity.
 */
export function ageSexGenderQuestions(instrument: string, ref: string, tags?: readonly QuestionTag[]): Question[] {
  return [
    ageQuestion(instrument, `${ref}a`, { es: '¿Qué edad tiene?', en: 'How old are you?' }, tags),
    sexQuestion(instrument, `${ref}b`, tags),
    genderIdentityQuestion(instrument, `${ref}c`, tags),
  ];
}

/**
 * Shared profile B.2 ("¿Se identifica como parte de un pueblo indígena o afrodescendiente? ¿Cuál? ¿Qué idioma
 * habla en casa?"), one question per item: a identifies, b which people (only if they do), c home language.
 */
export function indigenousQuestions(instrument: string, ref: string, tags?: readonly QuestionTag[]): Question[] {
  const identifies = `${instrument}.${ref}a`;
  return [
    {
      id: identifies,
      ref: `${ref}a`,
      input: 'multi',
      ...withTags(tags),
      prompt: {
        es: '¿Se identifica como parte de un pueblo indígena o afrodescendiente?',
        en: 'Do you identify as part of an Indigenous or Afro-descendant people?',
      },
      choices: [
        { value: 'indigenous', label: { es: 'Sí, de un pueblo indígena', en: 'Yes, an Indigenous people' } },
        { value: 'afro_descendant', label: { es: 'Sí, afrodescendiente', en: 'Yes, Afro-descendant' } },
        { value: 'no', label: { es: 'No', en: 'No' }, exclusive: true },
      ],
    },
    {
      id: `${instrument}.${ref}b`,
      ref: `${ref}b`,
      input: 'shortText',
      ...withTags(tags),
      showIf: { any: [{ question: identifies, is: 'indigenous' }, { question: identifies, is: 'afro_descendant' }] },
      prompt: { es: '¿De qué pueblo o comunidad?', en: 'Which people or community?' },
    },
    {
      id: `${instrument}.${ref}c`,
      ref: `${ref}c`,
      input: 'shortText',
      ...withTags(tags),
      prompt: { es: '¿Qué idioma o idiomas habla en casa?', en: 'What language or languages do you speak at home?' },
    },
  ];
}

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
    id: 'identity.id_document_type',
    ref: 'Anexo D.documento_tipo',
    input: 'single',
    prompt: { es: 'Documento de identidad', en: 'Identity document' },
    help: {
      es: 'Solo si lo autoriza y es necesario para presentar el caso. Primero elija el tipo de documento.',
      en: 'Only if you authorize it and it is needed to file the case. First choose the type of document.',
    },
    choices: [
      { value: 'passport', label: { es: 'Pasaporte', en: 'Passport' } },
      { value: 'drivers_license', label: { es: 'Licencia de conducir', en: 'Driver’s license' } },
      { value: 'refugee_document', label: { es: 'Documento de refugiado', en: 'Refugee document' } },
      {
        value: 'other',
        label: { es: 'Otro', en: 'Other' },
        specify: true,
        specifyLabel: { es: '¿Qué documento?', en: 'Which document?' },
      },
    ],
  },
  {
    id: 'identity.id_document',
    ref: 'Anexo D.documento',
    input: 'shortText',
    showIf: { question: 'identity.id_document_type', answered: true },
    prompt: { es: 'Número del documento', en: 'Document number' },
  },
  {
    id: 'identity.secure_contact',
    ref: 'Anexo D.contacto',
    input: 'multi',
    prompt: {
      es: '¿Cuál es un medio seguro para contactarle?',
      en: 'What is a safe way to contact you?',
    },
    help: {
      es: 'Marque los que sean seguros para usted y escriba el dato de cada uno. Mejor un número que no esté vigilado.',
      en: 'Tick the ones that are safe for you and enter the details for each. A number that is not monitored is best.',
    },
    choices: [
      {
        value: 'signal',
        label: { es: 'Signal', en: 'Signal' },
        specify: true,
        specifyLabel: { es: 'Número o usuario de Signal', en: 'Signal number or username' },
      },
      {
        value: 'whatsapp',
        label: { es: 'WhatsApp', en: 'WhatsApp' },
        specify: true,
        specifyLabel: { es: 'Número de WhatsApp', en: 'WhatsApp number' },
        specifyType: 'tel',
      },
      {
        value: 'email',
        label: { es: 'Correo electrónico', en: 'Email' },
        specify: true,
        specifyLabel: { es: 'Dirección de correo', en: 'Email address' },
        specifyType: 'email',
      },
      {
        value: 'phone',
        label: { es: 'Teléfono', en: 'Phone' },
        specify: true,
        specifyLabel: { es: 'Número de teléfono', en: 'Phone number' },
        specifyType: 'tel',
      },
      {
        value: 'other',
        label: { es: 'Otro', en: 'Other' },
        specify: true,
        specifyLabel: { es: '¿Cuál, y cómo le encontramos?', en: 'Which one, and how do we reach you?' },
      },
    ],
  },
  {
    id: 'identity.secure_contact_hours',
    ref: 'Anexo D.horario',
    input: 'shortText',
    prompt: {
      es: '¿En qué días y horarios es seguro contactarle?',
      en: 'On which days and at what times is it safe to contact you?',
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
