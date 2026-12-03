import type { Choice, Instrument, Question } from '../instrument';
import { COMMON_CONSENT, YES_NO_UNKNOWN } from './common';

const ch = (value: string, es: string, en: string, extra?: { specify?: true; exclusive?: true }): Choice => ({
  value,
  label: { es, en },
  ...extra,
});

const FREQUENCY: readonly Choice[] = [
  ch('never', 'Nunca', 'Never'),
  ch('sometimes', 'A veces', 'Sometimes'),
  ch('often', 'Con frecuencia', 'Often'),
];

/** Section J grid: "Desde que salió de la detención, ¿con qué frecuencia le ocurre lo siguiente?" */
const symptom = (key: string, es: string, en: string): Question => ({
  id: `detention.J.${key}`,
  ref: `J.${key}`,
  input: 'single',
  tags: ['health'],
  prompt: {
    es: `Desde que salió de la detención, ¿con qué frecuencia le ocurre esto? ${es}`,
    en: `Since you were released, how often does this happen to you? ${en}`,
  },
  choices: FREQUENCY,
});

/** Section H.3: one checklist per method category of the Istanbul Protocol. */
const methods = (key: string, es: string, en: string, choices: readonly Choice[], sensitive?: true): Question => ({
  id: `detention.H.3.${key}`,
  ref: `H.3.${key}`,
  input: 'multi',
  tags: sensitive ? ['legal', 'health', 'sensitive'] : ['legal', 'health'],
  prompt: {
    es: `¿Le hicieron alguna de estas cosas? ${es}`,
    en: `Was any of this done to you? ${en}`,
  },
  help: {
    es: 'Marque solo lo que le ocurrió. Puede dejarla en blanco.',
    en: 'Select only what happened to you. You can leave it blank.',
  },
  choices,
});

export const detentionInstrument = {
  id: 'detention',
  version: '2026-12-03',
  title: {
    es: 'Detención arbitraria, tortura y otros tratos o penas crueles, inhumanos o degradantes',
    en: 'Arbitrary detention, torture and other cruel, inhuman or degrading treatment or punishment',
  },
  summary: {
    es: 'Para personas que estuvieron detenidas (o sus familiares) y quieren contar cómo fue la detención y el trato que recibieron.',
    en: 'For people who were detained (or their relatives) who want to describe how the detention happened and how they were treated.',
  },
  source: { file: '00- Cuestionario prisión arbitraria.pdf' },
  standards: [
    'Protocolo de Estambul (edición 2022)',
    'Convención contra la Tortura',
    'Pacto Internacional de Derechos Civiles y Políticos',
    'Métodos de trabajo del Grupo de Trabajo sobre la Detención Arbitraria',
    'Reglas Nelson Mandela',
    'Reglas de Bangkok',
    'Principios y directrices básicos sobre el derecho a interponer recursos y obtener reparaciones',
  ],
  consent: [
    COMMON_CONSENT.internalUse,
    COMMON_CONSENT.anonymousPublic,
    {
      id: 'un_hrc_wgad',
      label: {
        es: 'Envío al Grupo de Trabajo de la ONU sobre la Detención Arbitraria',
        en: 'Submission to the UN Working Group on Arbitrary Detention',
      },
    },
    {
      id: 'un_sr_torture',
      label: {
        es: 'Envío al Relator Especial de la ONU sobre la tortura',
        en: 'Submission to the UN Special Rapporteur on torture',
      },
    },
    {
      id: 'un_mechanisms',
      label: {
        es: 'Envío a otros mecanismos de la ONU (Comité de Derechos Humanos, Grupo de Expertos sobre Nicaragua, Alto Comisionado)',
        en: 'Submission to other UN mechanisms (Human Rights Committee, Group of Experts on Nicaragua, High Commissioner)',
      },
    },
    {
      id: 'iachr',
      label: {
        es: 'Presentación ante la Comisión Interamericana de Derechos Humanos (petición o medidas cautelares)',
        en: 'Submission to the Inter-American Commission on Human Rights (petition or precautionary measures)',
      },
    },
    COMMON_CONSENT.revealNameConfidentially,
    COMMON_CONSENT.recordAudio,
    {
      id: 'photograph_injuries',
      label: {
        es: 'Tomar fotografías de lesiones o cicatrices, sin mostrar el rostro',
        en: 'Take photographs of injuries or scars, without showing your face',
      },
    },
    // Not a row in the source; added so evidence is never received without explicit consent (secure default).
    COMMON_CONSENT.receiveEvidence,
    COMMON_CONSENT.recontact,
    {
      id: 'istanbul_referral',
      label: {
        es: 'Ser referido(a) a una evaluación médica o psicológica conforme al Protocolo de Estambul',
        en: 'Be referred for a medical or psychological evaluation under the Istanbul Protocol',
      },
    },
  ],
  sections: [
    {
      id: 'A',
      title: { es: 'Datos de control de la entrevista', en: 'Interview control data' },
      respondentTitle: { es: 'Sobre su relato', en: 'About your account' },
      questions: [
        {
          id: 'detention.A.codigo',
          ref: 'A.codigo',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Código del testimonio', en: 'Testimony code' },
        },
        {
          id: 'detention.A.alias_entrevistador',
          ref: 'A.alias_entrevistador',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Alias de la persona entrevistadora', en: 'Interviewer alias' },
        },
        {
          id: 'detention.A.fecha_duracion',
          ref: 'A.fecha_duracion',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Fecha(s) y duración de las sesiones', en: 'Date(s) and duration of the sessions' },
        },
        {
          id: 'detention.A.modalidad',
          ref: 'A.modalidad',
          input: 'single',
          audience: 'staff',
          prompt: { es: 'Modalidad', en: 'Interview format' },
          choices: [
            ch('in_person', 'Presencial', 'In person'),
            ch('secure_video', 'Videollamada segura', 'Secure video call'),
            ch('phone', 'Llamada', 'Phone call'),
          ],
        },
        {
          id: 'detention.A.lugar',
          ref: 'A.lugar',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'País y lugar general de la entrevista', en: 'Country and general location of the interview' },
        },
        {
          id: 'detention.A.interprete',
          ref: 'A.interprete',
          input: 'single',
          audience: 'staff',
          prompt: { es: 'Idioma de la entrevista / uso de intérprete', en: 'Interview language / use of an interpreter' },
          choices: [
            ch('no', 'No', 'No'),
            ch('yes', 'Sí — alias del intérprete', 'Yes — interpreter alias', { specify: true }),
          ],
        },
        {
          id: 'detention.A.personas_presentes',
          ref: 'A.personas_presentes',
          input: 'shortText',
          audience: 'staff',
          prompt: {
            es: 'Personas presentes además de la entrevistada',
            en: 'People present besides the interviewee',
          },
        },
        {
          id: 'detention.A.testimonio_previo',
          ref: 'A.testimonio_previo',
          input: 'single',
          prompt: {
            es: '¿Ha dado testimonio a otras organizaciones o mecanismos?',
            en: 'Have you given testimony to other organizations or mechanisms?',
          },
          help: {
            es: 'Así evitamos pedirle que repita su relato innecesariamente.',
            en: 'This helps us avoid asking you to repeat your account unnecessarily.',
          },
          choices: [ch('no', 'No', 'No'), ch('yes', 'Sí — ¿a cuáles?', 'Yes — which ones?', { specify: true })],
        },
      ],
    },
    {
      id: 'B',
      title: { es: 'Perfil de la persona entrevistada', en: 'Your profile' },
      respondentTitle: { es: 'Sobre usted', en: 'About you' },
      intro: {
        es: 'No escriba aquí su nombre ni datos de contacto; esos se guardan por separado.',
        en: 'Do not write your name or contact details here; those are stored separately.',
      },
      questions: [
        {
          id: 'detention.B.1',
          ref: 'B.1',
          input: 'shortText',
          prompt: {
            es: '¿Qué edad tiene ahora y qué edad tenía cuando le detuvieron?',
            en: 'How old are you now, and how old were you when you were detained?',
          },
        },
        {
          id: 'detention.B.2',
          ref: 'B.2',
          input: 'shortText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Cuál es su sexo y, si desea indicarlo, su identidad de género y los pronombres con los que prefiere que le nombremos?',
            en: 'What is your sex and, if you wish to say, your gender identity and the pronouns you would like us to use?',
          },
        },
        {
          id: 'detention.B.3',
          ref: 'B.3',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿Se identifica como parte de un pueblo indígena o afrodescendiente? ¿Cuál? ¿Qué idioma habla en casa?',
            en: 'Do you identify as part of an Indigenous or Afro-descendant people? Which one? What language do you speak at home?',
          },
        },
        {
          id: 'detention.B.4',
          ref: 'B.4',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su ocupación cuando le detuvieron y cuál es su nivel de estudios?',
            en: 'What was your occupation when you were detained, and what is your level of education?',
          },
        },
        {
          id: 'detention.B.5',
          ref: 'B.5',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Cumplía alguno de estos roles cuando le detuvieron?',
            en: 'Did you have any of these roles when you were detained?',
          },
          help: { es: 'Marque todos los que apliquen.', en: 'Select all that apply.' },
          choices: [
            ch('religious_leader', 'Líder religioso o de fe', 'Religious or faith leader'),
            ch('faith_member', 'Miembro activo de una iglesia o comunidad de fe', 'Active member of a church or faith community'),
            ch('human_rights_defender', 'Defensor(a) de derechos humanos', 'Human rights defender'),
            ch('journalist', 'Periodista o comunicador(a)', 'Journalist or communicator'),
            ch('student', 'Estudiante', 'Student'),
            ch('political_activist', 'Opositor(a) o activista político(a)', 'Political opponent or activist'),
            ch(
              'community_leader',
              'Líder comunitario(a), indígena o campesino(a)',
              'Community, Indigenous or peasant leader',
            ),
            ch('environmental_defender', 'Guardabosque o defensor(a) ambiental', 'Forest ranger or environmental defender'),
            ch(
              'relative_of_prisoner_or_exile',
              'Familiar de una persona presa o exiliada',
              'Relative of a person in prison or in exile',
            ),
            ch('public_official', 'Funcionario(a) o exfuncionario(a) público(a)', 'Public official or former public official'),
            ch('none', 'Ninguno', 'None', { exclusive: true }),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
        {
          id: 'detention.B.6',
          ref: 'B.6',
          input: 'shortText',
          tags: ['legal', 'sensitive'],
          prompt: {
            es: 'Si desea indicarlo, ¿a qué denominación o comunidad religiosa pertenece?',
            en: 'If you wish to say, which religious denomination or community do you belong to?',
          },
        },
        {
          id: 'detention.B.7',
          ref: 'B.7',
          input: 'longText',
          tags: ['health', 'sensitive'],
          prompt: {
            es: 'Antes de la detención, ¿tenía alguna enfermedad, discapacidad, embarazo o condición de salud? ¿Tomaba algún medicamento?',
            en: 'Before the detention, did you have any illness, disability, pregnancy or health condition? Were you taking any medication?',
          },
          help: {
            es: 'Esto ayuda a distinguir lo que le causó la detención de lo que ya tenía antes.',
            en: 'This helps tell apart what the detention caused from what you already had before.',
          },
        },
        {
          id: 'detention.B.8',
          ref: 'B.8',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Cuál es hoy su situación de nacionalidad y documentos?',
            en: 'What is your current situation regarding nationality and documents?',
          },
          choices: [
            ch('retains', 'Conserva nacionalidad y documentos', 'You keep your nationality and documents', { exclusive: true }),
            ch('stripped_nationality', 'Le despojaron de la nacionalidad', 'You were stripped of your nationality'),
            ch('denied_documents', 'Le negaron pasaporte o documentos', 'You were denied a passport or documents'),
            ch('denied_entry', 'Le impidieron ingresar al país', 'You were prevented from entering the country'),
            ch('other', 'Otra', 'Other', { specify: true }),
          ],
        },
        {
          id: 'detention.B.9',
          ref: 'B.9',
          input: 'shortText',
          prompt: {
            es: '¿En qué país vive ahora y cuál es su situación migratoria (refugio, asilo u otra)?',
            en: 'Which country do you live in now, and what is your immigration status (refugee, asylum or other)?',
          },
        },
      ],
    },
    {
      id: 'C',
      title: { es: 'Antecedentes y contexto previo a la detención', en: 'Background and context before the detention' },
      questions: [
        {
          id: 'detention.C.1',
          ref: 'C.1',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Cuéntenos cómo era su vida y qué actividades realizaba antes de la detención (trabajo, familia, iglesia, comunidad, organización).',
            en: 'Tell us what your life was like and what activities you were involved in before the detention (work, family, church, community, organization).',
          },
          help: {
            es: 'Esto ayuda a mostrar cuánto cambió su vida y si la detención tuvo relación con el ejercicio de sus derechos.',
            en: 'This helps show how much your life changed and whether the detention was linked to exercising your rights.',
          },
        },
        {
          id: 'detention.C.2',
          ref: 'C.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Antes de la detención, ¿recibió amenazas, vigilancia, citaciones policiales, visitas de funcionarios o de simpatizantes del gobierno, o advertencias? Descríbalas con fechas aproximadas.',
            en: 'Before the detention, did you receive threats, surveillance, police summonses, visits from officials or government supporters, or warnings? Describe them with approximate dates.',
          },
        },
        {
          id: 'detention.C.3',
          ref: 'C.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Había sido detenido(a) antes por motivos similares? ¿Cuándo y por cuánto tiempo?',
            en: 'Had you been detained before for similar reasons? When, and for how long?',
          },
        },
        {
          id: 'detention.C.4',
          ref: 'C.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Alguna autoridad le explicó en algún momento el motivo de su detención? ¿Qué le dijeron?',
            en: 'Did any authority ever explain to you why you were detained? What did they tell you?',
          },
          help: {
            es: 'Si puede, escriba las palabras tal como las recuerda.',
            en: 'If you can, write the words exactly as you remember them.',
          },
        },
        {
          id: 'detention.C.5',
          ref: 'C.5',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Según su experiencia, ¿con qué hechos o actividades relaciona usted su detención?',
            en: 'Based on your experience, what events or activities do you connect your detention with?',
          },
          help: {
            es: 'Nos interesa su punto de vista; no necesita probarlo.',
            en: 'We are interested in your point of view; you do not need to prove it.',
          },
        },
      ],
    },
    {
      id: 'D',
      title: { es: 'La detención', en: 'The detention' },
      questions: [
        {
          id: 'detention.D.1',
          ref: 'D.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Cuéntenos, con sus palabras, cómo ocurrió la detención, desde el momento en que llegaron las autoridades hasta que le trasladaron.',
            en: 'Tell us, in your own words, how the detention happened, from the moment the authorities arrived until you were taken away.',
          },
          help: {
            es: 'Cuéntelo libremente. Las siguientes preguntas ayudan a completar los datos que falten.',
            en: 'Tell it freely. The following questions help fill in any missing details.',
          },
        },
        {
          id: 'detention.D.2',
          ref: 'D.2',
          input: 'date',
          tags: ['legal'],
          prompt: {
            es: '¿En qué fecha y a qué hora aproximada le detuvieron?',
            en: 'On what date and at about what time were you detained?',
          },
        },
        {
          id: 'detention.D.3',
          ref: 'D.3',
          input: 'single',
          tags: ['legal'],
          prompt: { es: '¿Dónde le detuvieron?', en: 'Where were you detained?' },
          choices: [
            ch('home', 'Vivienda', 'Home'),
            ch('place_of_worship', 'Templo o casa pastoral/cural', 'Place of worship or parish house'),
            ch('street', 'Vía pública o carretera', 'Street or road'),
            ch('checkpoint', 'Retén', 'Checkpoint'),
            ch('workplace', 'Lugar de trabajo', 'Workplace'),
            ch('police_station_summons', 'Estación policial tras una citación', 'Police station after a summons'),
            ch('border_airport', 'Frontera o aeropuerto', 'Border or airport'),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
        {
          id: 'detention.D.4.cantidad',
          ref: 'D.4.cantidad',
          input: 'number',
          min: 0,
          tags: ['legal'],
          prompt: {
            es: '¿Cuántas personas participaron en la detención?',
            en: 'How many people took part in the detention?',
          },
          unit: { es: 'personas', en: 'people' },
        },
        {
          id: 'detention.D.4',
          ref: 'D.4',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿A qué institución o grupo parecían pertenecer?',
            en: 'Which institution or group did they appear to belong to?',
          },
          choices: [
            ch('national_police_uniformed', 'Policía Nacional (uniformada)', 'National Police (uniformed)'),
            ch('plainclothes_police', 'Policía de civil', 'Plainclothes police'),
            ch('judicial_assistance', 'Dirección de Auxilio Judicial', 'Directorate of Judicial Assistance (DAJ)'),
            ch('special_forces', 'Fuerzas especiales o antimotines', 'Special forces or riot police'),
            ch('army', 'Ejército', 'Army'),
            ch('armed_civilians', 'Civiles armados o paramilitares', 'Armed civilians or paramilitaries'),
            ch(
              'municipal_party',
              'Funcionarios municipales o de estructuras partidarias',
              'Municipal officials or members of party structures',
            ),
            ch('unidentified', 'No pudo identificarlos', 'Could not identify them', { exclusive: true }),
          ],
        },
        {
          id: 'detention.D.5',
          ref: 'D.5',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Describa a quienes le detuvieron: vestimenta, uniformes, insignias, armas, si iban encapuchados, vehículos (tipo, color, placas) y cualquier nombre, apodo o rango que escuchó.',
            en: 'Describe the people who detained you: clothing, uniforms, insignia, weapons, whether their faces were covered, vehicles (type, color, license plates) and any name, nickname or rank you heard.',
          },
        },
        {
          id: 'detention.D.6',
          ref: 'D.6',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Le mostraron una orden de detención o de allanamiento emitida por un juez?',
            en: 'Were you shown an arrest or search warrant issued by a judge?',
          },
          choices: [...YES_NO_UNKNOWN],
        },
        {
          id: 'detention.D.7',
          ref: 'D.7',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Le informaron sus derechos, como el derecho a guardar silencio, a un abogado y a avisar a su familia?',
            en: 'Were you told your rights, such as the right to remain silent, to a lawyer and to notify your family?',
          },
          choices: [...YES_NO_UNKNOWN],
        },
        {
          id: 'detention.D.8',
          ref: 'D.8',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Usaron fuerza física, amenazas o armas durante la detención? Descríbalo.',
            en: 'Was physical force, threats or weapons used during the detention? Describe it.',
          },
        },
        {
          id: 'detention.D.9',
          ref: 'D.9',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Allanaron su vivienda o el templo, o se llevaron bienes, documentos, teléfonos, dinero, Biblias u otros objetos? ¿Le entregaron un acta?',
            en: 'Was your home or place of worship searched, or were belongings, documents, phones, money, Bibles or other items taken? Were you given a written record?',
          },
        },
        {
          id: 'detention.D.10',
          ref: 'D.10',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hubo testigos de la detención? Indique solo su relación con usted (vecino, familiar, miembro de la iglesia) y si podrían declarar.',
            en: 'Were there witnesses to the detention? Give only their relationship to you (neighbor, relative, church member) and whether they could give a statement.',
          },
        },
        {
          id: 'detention.D.11',
          ref: 'D.11',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Su familia fue informada de la detención y del lugar donde usted se encontraba? ¿Cuándo y cómo?',
            en: 'Was your family told about the detention and where you were being held? When and how?',
          },
          help: {
            es: 'Si su familia no recibió información sobre su paradero, podría tratarse de una desaparición forzada.',
            en: 'If your family was not told where you were, this could amount to enforced disappearance.',
          },
        },
      ],
    },
    {
      id: 'E',
      title: { es: 'Lugares de detención y traslados', en: 'Places of detention and transfers' },
      questions: [
        {
          id: 'detention.E.lugares',
          ref: 'E.lugares',
          input: 'table',
          tags: ['legal'],
          prompt: {
            es: '¿En qué lugares estuvo detenido(a)? Agregue una fila por cada lugar, en orden.',
            en: 'In which places were you held? Add one row per place, in order.',
          },
          help: {
            es: 'Si no conoce el nombre del lugar, cuente cómo lo reconoció: sonidos, distancia o lo que le dijeron otras personas detenidas.',
            en: 'If you do not know the name of the place, describe how you recognized it: sounds, distance, or what other detainees told you.',
          },
          rowNoun: { es: 'lugar', en: 'place' },
          columns: [
            { id: 'place', label: { es: 'Lugar (nombre o descripción)', en: 'Place (name or description)' }, input: 'text' },
            {
              id: 'dates',
              label: { es: 'Fechas aproximadas (desde–hasta)', en: 'Approximate dates (from–to)' },
              input: 'text',
            },
            { id: 'authority', label: { es: 'Autoridad a cargo', en: 'Authority in charge' }, input: 'text' },
            {
              id: 'identified_by',
              label: { es: 'Cómo identificó el lugar', en: 'How you identified the place' },
              input: 'text',
            },
          ],
        },
        {
          id: 'detention.E.1',
          ref: 'E.1',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Describa la llegada a cada lugar: ¿qué le hicieron al ingresar (registro, desnudez, fotografías, huellas, examen médico)?',
            en: 'Describe your arrival at each place: what was done to you when you were admitted (search, being made to undress, photographs, fingerprints, medical examination)?',
          },
        },
        {
          id: 'detention.E.2',
          ref: 'E.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Le vendaron los ojos o le encapucharon durante los traslados? ¿Cuánto duraban y en qué condiciones se hacían?',
            en: 'Were you blindfolded or hooded during transfers? How long did they last, and under what conditions?',
          },
        },
      ],
    },
    {
      id: 'F',
      title: { es: 'Garantías procesales y proceso judicial', en: 'Due process and the judicial process' },
      questions: [
        {
          id: 'detention.F.1',
          ref: 'F.1',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Cuánto tiempo pasó entre la detención y la primera vez que le llevaron ante un juez?',
            en: 'How much time passed between the detention and the first time you were brought before a judge?',
          },
          choices: [
            ch('under_48h', 'Menos de 48 horas', 'Less than 48 hours'),
            ch('over_48h', 'Más de 48 horas', 'More than 48 hours'),
            ch('never', 'Nunca me presentaron ante un juez', 'I was never brought before a judge'),
          ],
        },
        {
          id: 'detention.F.2',
          ref: 'F.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Pudo comunicarse con un abogado? ¿Desde cuándo? ¿Pudo hablar en privado con él o ella?',
            en: 'Were you able to communicate with a lawyer? From when? Could you speak with them in private?',
          },
        },
        {
          id: 'detention.F.2.defensa',
          ref: 'F.2.defensa',
          input: 'single',
          tags: ['legal'],
          prompt: { es: '¿Qué defensa tuvo?', en: 'What legal defense did you have?' },
          choices: [
            ch('chosen_lawyer', 'Abogado(a) de su elección', 'A lawyer of your choice'),
            ch('public_defender', 'Defensor(a) público(a) asignado(a)', 'An assigned public defender'),
            ch('none', 'Sin defensa', 'No defense'),
          ],
        },
        {
          id: 'detention.F.3',
          ref: 'F.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Estuvo incomunicado(a), es decir, sin contacto con su familia ni con un abogado? ¿Por cuánto tiempo?',
            en: 'Were you held incommunicado, that is, without contact with your family or a lawyer? For how long?',
          },
        },
        {
          id: 'detention.F.4',
          ref: 'F.4',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Las autoridades negaron a su familia que usted estuviera detenido(a) o se negaron a decir dónde se encontraba?',
            en: 'Did the authorities deny to your family that you were detained, or refuse to say where you were?',
          },
          help: {
            es: 'Esto es un elemento central de la desaparición forzada.',
            en: 'This is a central element of enforced disappearance.',
          },
          choices: [...YES_NO_UNKNOWN],
        },
        {
          id: 'detention.F.5',
          ref: 'F.5',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Su familia o su abogado presentó un recurso de exhibición personal (hábeas corpus) u otra gestión? ¿Qué resultado tuvo?',
            en: 'Did your family or lawyer file a habeas corpus petition (recurso de exhibición personal) or take other action? What was the outcome?',
          },
        },
        {
          id: 'detention.F.6',
          ref: 'F.6',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿De qué delitos le acusaron, según lo que le informaron?',
            en: 'What crimes were you charged with, according to what you were told?',
          },
          choices: [
            ch(
              'national_integrity_treason',
              'Menoscabo a la integridad nacional / traición a la patria',
              'Undermining national integrity / treason',
            ),
            ch('false_news', 'Propagación de noticias falsas', 'Spreading false news'),
            ch('money_laundering', 'Lavado de dinero o financiamiento ilícito', 'Money laundering or illicit financing'),
            ch('organized_crime', 'Crimen organizado', 'Organized crime'),
            ch(
              'common_crimes',
              'Delitos comunes (robo, drogas, armas u otros)',
              'Common crimes (theft, drugs, weapons or others)',
            ),
            ch('not_informed', 'No le informaron', 'You were not told', { exclusive: true }),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
        {
          id: 'detention.F.7',
          ref: 'F.7',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Describa las audiencias y el juicio: dónde se realizaron (juzgado o dentro de la cárcel), si fueron públicas, si su familia pudo asistir, qué pruebas presentaron y si usted pudo presentar testigos o pruebas a su favor.',
            en: 'Describe the hearings and the trial: where they took place (courthouse or inside the prison), whether they were public, whether your family could attend, what evidence was presented, and whether you could present witnesses or evidence in your favor.',
          },
          help: {
            es: 'Esta información es clave para mostrar si se respetó su derecho a un juicio justo.',
            en: 'This information is key to showing whether your right to a fair trial was respected.',
          },
        },
        {
          id: 'detention.F.8',
          ref: 'F.8',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Le obligaron a firmar documentos o a declarar algo bajo presión? ¿Le permitieron leerlos?',
            en: 'Were you forced to sign documents or make statements under pressure? Were you allowed to read them?',
          },
        },
        {
          id: 'detention.F.9',
          ref: 'F.9',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Cuál fue el resultado del proceso (sentencia, duración de la pena, sobreseimiento, sin juicio)? ¿Pudo apelar?',
            en: 'What was the outcome of the proceedings (sentence, length of the sentence, dismissal, no trial)? Were you able to appeal?',
          },
        },
        {
          id: 'detention.F.10',
          ref: 'F.10',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Tiene copia de algún documento judicial (acusación, auto, sentencia)?',
            en: 'Do you have a copy of any court document (indictment, court order, judgment)?',
          },
          help: {
            es: 'Si puede entregarla, la registraremos de forma segura.',
            en: 'If you can share it, we will log it securely.',
          },
          choices: [...YES_NO_UNKNOWN],
        },
      ],
    },
    {
      id: 'G',
      title: { es: 'Condiciones de detención', en: 'Conditions of detention' },
      intro: {
        es: 'Responda pensando en el lugar donde pasó más tiempo. Si las condiciones cambiaron mucho de un lugar a otro, puede contarlo en sus respuestas.',
        en: 'Answer thinking of the place where you spent the most time. If conditions changed a lot from one place to another, you can say so in your answers.',
      },
      questions: [
        {
          id: 'detention.G.1',
          ref: 'G.1',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Describa la celda: tamaño aproximado (por ejemplo, en pasos), número de personas, cama o colchón, ventana, luz natural y artificial, ventilación y temperatura.',
            en: 'Describe the cell: approximate size (for example, in steps), number of people, bed or mattress, window, natural and artificial light, ventilation and temperature.',
          },
        },
        {
          id: 'detention.G.2',
          ref: 'G.2',
          input: 'single',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿La luz permanecía encendida día y noche, o estuvo en oscuridad por mucho tiempo?',
            en: 'Was the light kept on day and night, or were you kept in darkness for long periods?',
          },
          choices: [...YES_NO_UNKNOWN],
        },
        {
          id: 'detention.G.3',
          ref: 'G.3',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Agua y alimentación: ¿cuántas veces al día recibía comida? ¿Había agua potable suficiente? ¿Perdió peso? ¿Cuánto, aproximadamente?',
            en: 'Water and food: how many times a day did you receive food? Was there enough drinking water? Did you lose weight? About how much?',
          },
        },
        {
          id: 'detention.G.4',
          ref: 'G.4',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Higiene: ¿tenía acceso a servicio sanitario, baño, jabón, ropa limpia y artículos de higiene? Si aplica, ¿tenía acceso a artículos de higiene menstrual?',
            en: 'Hygiene: did you have access to a toilet, shower, soap, clean clothes and hygiene items? If it applies, did you have access to menstrual hygiene products?',
          },
        },
        {
          id: 'detention.G.5',
          ref: 'G.5',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Estuvo aislado(a) 22 horas o más al día sin contacto humano significativo? ¿Durante cuántos días seguidos?',
            en: 'Were you isolated for 22 hours or more a day without meaningful human contact? For how many days in a row?',
          },
          help: {
            es: 'Las Reglas Nelson Mandela prohíben el aislamiento por más de 15 días seguidos.',
            en: 'The Nelson Mandela Rules prohibit solitary confinement for more than 15 consecutive days.',
          },
        },
        {
          id: 'detention.G.6',
          ref: 'G.6',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Pudo salir al aire libre? ¿Con qué frecuencia y por cuánto tiempo?',
            en: 'Were you able to go outdoors? How often, and for how long?',
          },
        },
        {
          id: 'detention.G.7',
          ref: 'G.7',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Visitas y comunicación: ¿recibió visitas familiares, cartas o llamadas? ¿Con qué frecuencia? ¿Le negaron visitas como castigo?',
            en: 'Visits and communication: did you receive family visits, letters or calls? How often? Were visits denied to you as punishment?',
          },
        },
        {
          id: 'detention.G.8',
          ref: 'G.8',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Atención médica: ¿la pidió? ¿Se la dieron o se la negaron? ¿Le dieron o le quitaron medicamentos?',
            en: 'Medical care: did you ask for it? Was it given or denied? Were you given medication, or was it taken away?',
          },
        },
        {
          id: 'detention.G.9',
          ref: 'G.9',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Práctica religiosa: ¿pudo orar, tener una Biblia u otros textos religiosos, o recibir visitas de un sacerdote, pastor u otro ministro? ¿Fue objeto de burlas o castigos por su fe?',
            en: 'Religious practice: were you able to pray, keep a Bible or other religious texts, or receive visits from a priest, pastor or other minister? Were you mocked or punished for your faith?',
          },
        },
        {
          id: 'detention.G.10',
          ref: 'G.10',
          input: 'single',
          tags: ['legal', 'sensitive'],
          prompt: {
            es: '¿Hubo registros corporales en los que le obligaron a desnudarse, o personal de otro sexo hizo registros o vigilancia íntima?',
            en: 'Were there body searches in which you were made to undress, or did staff of another sex carry out searches or watch you in intimate situations?',
          },
          choices: [...YES_NO_UNKNOWN],
        },
        {
          id: 'detention.G.11',
          ref: 'G.11',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Recibió un trato distinto al de otras personas detenidas por su origen, religión, género, orientación sexual u opinión política?',
            en: 'Were you treated differently from other detainees because of your origin, religion, gender, sexual orientation or political opinion?',
          },
        },
      ],
    },
    {
      id: 'H',
      title: { es: 'Tortura y otros malos tratos', en: 'Torture and other ill-treatment' },
      sensitive: true,
      intro: {
        es: 'Puede hacer una pausa o detenerse cuando quiera, y dejar en blanco cualquier pregunta. Empiece por donde le resulte más fácil.',
        en: 'You can pause or stop whenever you want, and leave any question blank. Start wherever feels easiest for you.',
      },
      questions: [
        {
          id: 'detention.H.1',
          ref: 'H.1',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Cuéntenos qué le sucedió durante el tiempo que estuvo detenido(a). Puede empezar por el momento que usted prefiera.',
            en: 'Tell us what happened to you while you were detained. You can start from whatever moment you prefer.',
          },
          help: {
            es: 'Los detalles de lo que vio, oyó, olió o sintió ayudan a identificar lugares y responsables.',
            en: 'Details of what you saw, heard, smelled or felt help identify places and those responsible.',
          },
        },
        {
          id: 'detention.H.episodios',
          ref: 'H.episodios',
          input: 'table',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Si lo desea, describa cada episodio por separado. Agregue una fila por episodio.',
            en: 'If you wish, describe each episode separately. Add one row per episode.',
          },
          rowNoun: { es: 'episodio', en: 'episode' },
          columns: [
            {
              id: 'when',
              label: {
                es: 'Fecha o momento aproximado (por ejemplo, «el tercer día»)',
                en: 'Approximate date or moment (for example, "the third day")',
              },
              input: 'text',
            },
            {
              id: 'place',
              label: {
                es: 'Lugar y espacio específico (oficina de interrogatorio, celda, pasillo, patio, vehículo)',
                en: 'Place and specific space (interrogation room, cell, hallway, yard, vehicle)',
              },
              input: 'text',
            },
            {
              id: 'objects',
              label: {
                es: 'Descripción del lugar y de objetos o instrumentos presentes (varillas, cables, bolsas, recipientes de agua, esposas, otros)',
                en: 'Description of the place and any objects or instruments present (rods, cables, bags, water containers, handcuffs, other)',
              },
              input: 'text',
            },
            {
              id: 'duration_frequency',
              label: {
                es: 'Duración del episodio y frecuencia con que se repitió',
                en: 'How long it lasted and how often it was repeated',
              },
              input: 'text',
            },
            {
              id: 'people_roles',
              label: {
                es: 'Personas presentes y rol de cada una (quién ordenó, quién lo hizo, quién observó)',
                en: 'People present and the role of each (who gave the order, who carried it out, who watched)',
              },
              input: 'text',
            },
            {
              id: 'demands',
              label: {
                es: 'Qué le preguntaron, exigieron o dijeron',
                en: 'What they asked, demanded or said to you',
              },
              input: 'text',
            },
            {
              id: 'senses',
              label: { es: 'Lo que vio, oyó, olió o sintió', en: 'What you saw, heard, smelled or felt' },
              input: 'text',
            },
            {
              id: 'medical_present',
              label: {
                es: '¿Había personal médico presente antes, durante o después?',
                en: 'Was medical staff present before, during or after?',
              },
              input: 'choice',
              choices: YES_NO_UNKNOWN,
            },
            {
              id: 'immediate_effects',
              label: { es: 'Lesiones o efectos inmediatos', en: 'Injuries or immediate effects' },
              input: 'text',
            },
          ],
        },
        {
          id: 'detention.H.2',
          ref: 'H.2',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Según lo que le preguntaron o dijeron, ¿qué buscaban con ese trato?',
            en: 'Based on what they asked or said to you, what were they trying to achieve with that treatment?',
          },
          help: {
            es: 'El propósito del maltrato es uno de los elementos que definen la tortura.',
            en: 'The purpose of the ill-treatment is one of the elements that define torture.',
          },
          choices: [
            ch('information', 'Obtener información', 'To obtain information'),
            ch('confession', 'Obtener una confesión o firma', 'To obtain a confession or signature'),
            ch('punish', 'Castigar', 'To punish'),
            ch('intimidate', 'Intimidarle a usted o a otras personas', 'To intimidate you or others'),
            ch(
              'coerce',
              'Obligarle a hacer algo (delatar, colaborar, abandonar su fe o actividad)',
              'To force you to do something (inform on others, collaborate, give up your faith or activity)',
            ),
            ch(
              'discriminate',
              'Humillarle por su religión, origen, género u opinión',
              'To humiliate you for your religion, origin, gender or opinion',
            ),
          ],
        },
        methods('golpes', 'Golpes y traumatismos', 'Beatings and blunt trauma', [
          ch('punches_kicks_slaps', 'Puñetazos, patadas, bofetadas', 'Punches, kicks, slaps'),
          ch('objects', 'Golpes con objetos (indique cuáles)', 'Blows with objects (say which)', { specify: true }),
          ch('soles_of_feet', 'Golpes en las plantas de los pies', 'Blows to the soles of the feet'),
          ch('ears', 'Golpes en los oídos', 'Blows to the ears'),
          ch('provoked_falls', 'Caídas provocadas', 'Being made to fall'),
        ]),
        methods('posiciones', 'Posiciones forzadas y suspensión', 'Stress positions and suspension', [
          ch('suspension', 'Suspensión de brazos o piernas', 'Suspension by the arms or legs'),
          ch('prolonged_restraints', 'Esposas o ataduras prolongadas', 'Prolonged handcuffing or tying'),
          ch(
            'forced_standing_kneeling',
            'Obligado(a) a permanecer de pie, de rodillas o en cuclillas por horas',
            'Forced to stand, kneel or squat for hours',
          ),
        ]),
        methods('asfixia', 'Asfixia y agua', 'Asphyxiation and water', [
          ch('bag_over_head', 'Bolsa en la cabeza', 'Bag over the head'),
          ch('submersion', 'Inmersión o ahogamiento simulado', 'Submersion or simulated drowning'),
          ch('strangulation', 'Estrangulamiento', 'Strangulation'),
        ]),
        methods('electricidad', 'Electricidad y quemaduras', 'Electricity and burns', [
          ch(
            'electric_shocks',
            'Descargas eléctricas (indique partes del cuerpo)',
            'Electric shocks (say which parts of the body)',
            { specify: true },
          ),
          ch(
            'burns',
            'Quemaduras (cigarrillos, objetos calientes, químicos)',
            'Burns (cigarettes, hot objects, chemicals)',
          ),
        ]),
        methods(
          'violencia_sexual',
          'Violencia sexual',
          'Sexual violence',
          [
            ch('forced_nudity', 'Desnudez forzada', 'Forced nudity'),
            ch('touching', 'Tocamientos', 'Unwanted touching'),
            ch('rape_threats', 'Amenazas de violación', 'Threats of rape'),
            ch('rape', 'Violación', 'Rape'),
            ch('genital_injuries', 'Lesiones en genitales', 'Injuries to the genitals'),
            ch('sexual_humiliation', 'Humillaciones sexuales', 'Sexual humiliation'),
          ],
          true,
        ),
        methods('privaciones', 'Privaciones', 'Deprivation', [
          ch('sleep', 'Privación de sueño', 'Sleep deprivation'),
          ch('water_food', 'Privación de agua o comida', 'Deprivation of water or food'),
          ch('toilet', 'Privación de servicio sanitario', 'Denied use of a toilet'),
          ch('medical_care', 'Negación de medicamentos o atención médica', 'Denial of medication or medical care'),
        ]),
        methods('ambiente', 'Ambiente', 'Environment', [
          ch('constant_light_darkness', 'Luz constante u oscuridad total', 'Constant light or total darkness'),
          ch('continuous_noise', 'Ruido continuo', 'Continuous noise'),
          ch('extreme_temperature', 'Frío o calor extremos', 'Extreme cold or heat'),
          ch('no_ventilation', 'Celda sin ventilación', 'Cell without ventilation'),
        ]),
        methods('psicologica', 'Tortura psicológica', 'Psychological torture', [
          ch('death_threats', 'Amenazas de muerte', 'Death threats'),
          ch('threats_to_family', 'Amenazas contra familiares', 'Threats against relatives'),
          ch('mock_execution', 'Simulacro de ejecución', 'Mock execution'),
          ch('forced_to_witness', 'Obligado(a) a presenciar torturas de otros', 'Forced to witness the torture of others'),
          ch('insults', 'Insultos y humillaciones', 'Insults and humiliation'),
          ch(
            'religious_humiliation',
            'Humillaciones contra su fe o símbolos religiosos',
            'Humiliation of your faith or religious symbols',
          ),
          ch('prolonged_isolation', 'Aislamiento prolongado', 'Prolonged isolation'),
          ch(
            'deception',
            'Engaños sobre su familia o su liberación',
            'Lies about your family or your release',
          ),
        ]),
        methods('otros', 'Otros', 'Other', [
          ch('forced_substances', 'Medicamentos o sustancias forzadas', 'Forced medication or substances'),
          ch('teeth_nails', 'Extracción de dientes o uñas', 'Pulling out of teeth or nails'),
          ch('animal_bites', 'Mordeduras de animales', 'Animal bites'),
          ch('other', 'Otros', 'Other', { specify: true }),
        ]),
        {
          id: 'detention.H.3.detalles',
          ref: 'H.3.detalles',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Si lo desea, agregue detalles sobre lo que marcó.',
            en: 'If you wish, add details about what you selected.',
          },
        },
        {
          id: 'detention.H.4',
          ref: 'H.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Vio u oyó cómo maltrataban a otras personas detenidas? Describa lo que percibió, sin dar nombres.',
            en: 'Did you see or hear other detainees being mistreated? Describe what you perceived, without giving names.',
          },
        },
        {
          id: 'detention.H.5',
          ref: 'H.5',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Recibió amenazas o hubo represalias contra su familia mientras estuvo detenido(a)?',
            en: 'Were you threatened, or were there reprisals against your family, while you were detained?',
          },
        },
      ],
    },
    {
      id: 'I',
      title: { es: 'Consecuencias físicas', en: 'Physical consequences' },
      intro: {
        es: 'Estas preguntas recogen lo que necesitará saber un profesional de la salud. Cuéntenos lo que sintió durante la detención o al salir, y lo que todavía siente hoy.',
        en: 'These questions gather what a health professional will need to know. Tell us what you felt during the detention or on release, and what you still feel today.',
      },
      questions: [
        {
          id: 'detention.I.zonas',
          ref: 'I.zonas',
          input: 'table',
          tags: ['health'],
          prompt: {
            es: '¿En qué partes del cuerpo tuvo lesiones o síntomas? Agregue una fila por cada zona.',
            en: 'In which parts of your body did you have injuries or symptoms? Add one row per area.',
          },
          rowNoun: { es: 'zona del cuerpo', en: 'body area' },
          columns: [
            {
              id: 'area',
              label: { es: 'Zona del cuerpo', en: 'Body area' },
              input: 'choice',
              choices: [
                ch('head_face', 'Cabeza y cara (incluye pérdida de conciencia)', 'Head and face (including loss of consciousness)'),
                ch('eyes', 'Ojos y visión', 'Eyes and vision'),
                ch('ears', 'Oídos y audición', 'Ears and hearing'),
                ch('mouth_teeth', 'Boca y dientes', 'Mouth and teeth'),
                ch('neck_back', 'Cuello y espalda', 'Neck and back'),
                ch('chest_abdomen', 'Tórax y abdomen', 'Chest and abdomen'),
                ch('arms_hands', 'Brazos, muñecas y manos', 'Arms, wrists and hands'),
                ch('legs_feet', 'Piernas, tobillos y pies (incluye plantas)', 'Legs, ankles and feet (including soles)'),
                ch('skin', 'Piel (quemaduras, heridas, cicatrices)', 'Skin (burns, wounds, scars)'),
                ch('genital_urinary', 'Zona genital, urinaria o ginecológica', 'Genital, urinary or gynecological area'),
              ],
            },
            {
              id: 'immediate',
              label: { es: 'Lesión o síntoma inmediato', en: 'Immediate injury or symptom' },
              input: 'text',
            },
            { id: 'duration', label: { es: 'Duración', en: 'Duration' }, input: 'text' },
            {
              id: 'current',
              label: { es: 'Secuela o síntoma actual', en: 'Lasting effect or current symptom' },
              input: 'text',
            },
          ],
        },
        {
          id: 'detention.I.1',
          ref: 'I.1',
          input: 'longText',
          tags: ['health'],
          prompt: {
            es: '¿Tiene actualmente cicatrices o marcas visibles? Indique dónde están, su tamaño aproximado, forma y color.',
            en: 'Do you currently have scars or visible marks? Say where they are, their approximate size, shape and color.',
          },
          help: {
            es: 'Si usted lo autoriza, más adelante podremos fotografiarlas sin mostrar su rostro.',
            en: 'If you authorize it, we may later photograph them without showing your face.',
          },
        },
        {
          id: 'detention.I.2',
          ref: 'I.2',
          input: 'longText',
          tags: ['health'],
          prompt: {
            es: 'Después de los golpes, ¿perdió el conocimiento, tuvo convulsiones, vómitos o fuertes dolores de cabeza?',
            en: 'After the blows, did you lose consciousness, have seizures, vomiting or severe headaches?',
          },
        },
        {
          id: 'detention.I.3',
          ref: 'I.3',
          input: 'longText',
          tags: ['health'],
          prompt: {
            es: '¿Sufrió fracturas, sangrado, pérdida de dientes, o problemas para caminar o para usar las manos?',
            en: 'Did you suffer fractures, bleeding, loss of teeth, or difficulty walking or using your hands?',
          },
        },
        {
          id: 'detention.I.4',
          ref: 'I.4',
          input: 'longText',
          tags: ['health', 'legal'],
          prompt: {
            es: '¿Recibió atención médica durante la detención o después de salir? ¿Dónde y quién le atendió? ¿Tiene constancias médicas, radiografías o recetas?',
            en: 'Did you receive medical care during the detention or after release? Where, and who treated you? Do you have medical certificates, X-rays or prescriptions?',
          },
        },
        {
          id: 'detention.I.5',
          ref: 'I.5',
          input: 'longText',
          tags: ['health'],
          prompt: {
            es: 'Dolor y limitaciones actuales: ¿qué actividades de su vida diaria o de su trabajo no puede realizar como antes?',
            en: 'Current pain and limitations: what daily activities or work tasks can you no longer do as before?',
          },
        },
      ],
    },
    {
      id: 'J',
      title: { es: 'Consecuencias psicológicas', en: 'Psychological consequences' },
      intro: {
        es: 'Estas preguntas no sirven para diagnosticar. Nos ayudan a entender cómo está y a ofrecerle el apoyo adecuado. Tómese el tiempo que necesite.',
        en: 'These questions are not used to make a diagnosis. They help us understand how you are and offer you the right support. Take all the time you need.',
      },
      questions: [
        symptom(
          'recuerdos',
          'Recuerdos que llegan sin querer o sensación de revivir lo ocurrido',
          'Unwanted memories or the feeling of reliving what happened',
        ),
        symptom('pesadillas', 'Pesadillas o dificultad para dormir', 'Nightmares or difficulty sleeping'),
        symptom(
          'evitacion',
          'Evitar lugares, personas o conversaciones que le recuerden lo vivido',
          'Avoiding places, people or conversations that remind you of what you went through',
        ),
        symptom('alerta', 'Sobresaltos, sentirse en alerta o vigilado(a)', 'Being easily startled, feeling on alert or watched'),
        symptom(
          'tristeza',
          'Tristeza persistente o pérdida de interés en lo que antes disfrutaba',
          'Persistent sadness or loss of interest in things you used to enjoy',
        ),
        symptom('culpa', 'Sentimientos de culpa o vergüenza', 'Feelings of guilt or shame'),
        symptom(
          'irritabilidad',
          'Irritabilidad, enojo o dificultad para controlar emociones',
          'Irritability, anger or difficulty controlling your emotions',
        ),
        symptom('concentracion', 'Dificultad para concentrarse o recordar', 'Difficulty concentrating or remembering'),
        symptom(
          'aislamiento',
          'Aislamiento de familiares, amistades o de su comunidad de fe',
          'Withdrawing from family, friends or your faith community',
        ),
        symptom('fe', 'Cambios en la relación con su fe o creencias', 'Changes in your relationship with your faith or beliefs'),
        {
          id: 'detention.J.1',
          ref: 'J.1',
          input: 'longText',
          tags: ['health'],
          prompt: {
            es: '¿Cómo han cambiado su vida, su carácter o sus relaciones desde la detención?',
            en: 'How have your life, your personality or your relationships changed since the detention?',
          },
        },
        {
          id: 'detention.J.2',
          ref: 'J.2',
          input: 'longText',
          tags: ['health'],
          prompt: {
            es: '¿Ha recibido algún tipo de apoyo psicológico o espiritual? ¿Le gustaría recibirlo?',
            en: 'Have you received any psychological or spiritual support? Would you like to receive it?',
          },
        },
        {
          id: 'detention.J.3',
          ref: 'J.3',
          input: 'single',
          tags: ['health', 'sensitive'],
          prompt: {
            es: '¿Ha tenido pensamientos de hacerse daño o de no querer seguir viviendo?',
            en: 'Have you had thoughts of harming yourself or of not wanting to go on living?',
          },
          help: {
            es: 'No está solo(a). Si responde que sí, nuestro equipo buscará ofrecerle apoyo lo antes posible. Si está en peligro ahora mismo, busque ayuda de emergencia o a una persona de confianza.',
            en: 'You are not alone. If you answer yes, our team will try to offer you support as soon as possible. If you are in danger right now, seek emergency help or reach out to someone you trust.',
          },
          choices: [...YES_NO_UNKNOWN],
        },
      ],
    },
    {
      id: 'K',
      title: { es: 'Liberación y situación posterior', en: 'Release and what happened afterward' },
      questions: [
        {
          id: 'detention.K.1',
          ref: 'K.1',
          input: 'single',
          tags: ['legal'],
          prompt: { es: '¿Cómo terminó la privación de libertad?', en: 'How did the deprivation of liberty end?' },
          choices: [
            ch('served_sentence', 'Cumplió la condena', 'The sentence was served'),
            ch('released_without_trial', 'Excarcelación sin juicio', 'Released without trial'),
            ch(
              'international_negotiation',
              'Excarcelación por negociación internacional',
              'Released through international negotiation',
            ),
            ch('house_arrest', 'Casa por cárcel', 'House arrest'),
            ch('banishment', 'Destierro o expulsión del país', 'Banishment or expulsion from the country'),
            ch(
              'still_detained',
              'Sigue detenido(a) (si usted es familiar)',
              'Still detained (if you are a relative)',
            ),
            ch('other', 'Otra', 'Other', { specify: true }),
          ],
        },
        {
          id: 'detention.K.2',
          ref: 'K.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿En qué fecha fue liberado(a) y qué condiciones le impusieron (presentarse a firmar, no salir del municipio, entregar listas de donantes o miembros, otras)?',
            en: 'On what date were you released, and what conditions were imposed on you (reporting to sign in, not leaving the municipality, handing over lists of donors or members, other)?',
          },
        },
        {
          id: 'detention.K.3',
          ref: 'K.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Después de salir, ¿ha sufrido vigilancia, nuevas citaciones, confiscación de bienes, cancelación de documentos o represalias contra su familia o su comunidad de fe?',
            en: 'Since your release, have you faced surveillance, new summonses, confiscation of property, cancellation of documents or reprisals against your family or faith community?',
          },
        },
        {
          id: 'detention.K.4',
          ref: 'K.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Si salió del país, ¿cómo y cuándo salió? ¿Qué obstáculos enfrenta hoy para regresar?',
            en: 'If you left the country, how and when did you leave? What obstacles do you face today in returning?',
          },
        },
      ],
    },
    {
      id: 'L',
      title: { es: 'Caracterización de los presuntos perpetradores', en: 'Alleged perpetrators' },
      intro: {
        es: 'Incluya a cada persona que participó en la detención, los interrogatorios, el maltrato o el proceso judicial. Indique qué vio o escuchó usted directamente y qué supo por otras personas.',
        en: 'Include each person who took part in the detention, the interrogations, the ill-treatment or the court proceedings. Indicate what you saw or heard yourself and what you learned from others.',
      },
      questions: [
        {
          id: 'detention.L.perpetradores',
          ref: 'L.perpetradores',
          input: 'table',
          tags: ['legal'],
          prompt: {
            es: '¿Quiénes participaron? Agregue una fila por cada persona.',
            en: 'Who took part? Add one row per person.',
          },
          rowNoun: { es: 'presunto perpetrador', en: 'alleged perpetrator' },
          columns: [
            {
              id: 'name',
              label: { es: 'Nombre, apodo, rango o cargo', en: 'Name, nickname, rank or position' },
              input: 'text',
            },
            { id: 'institution', label: { es: 'Institución o unidad', en: 'Institution or unit' }, input: 'text' },
            {
              id: 'features',
              label: { es: 'Rasgos físicos, voz, acento, señas', en: 'Physical features, voice, accent, distinguishing marks' },
              input: 'text',
            },
            {
              id: 'role',
              label: { es: 'Rol', en: 'Role' },
              input: 'choice',
              choices: [
                ch('ordered', 'Ordenó', 'Gave the orders'),
                ch('executed', 'Ejecutó', 'Carried it out'),
                ch('witnessed', 'Presenció', 'Was present'),
                ch('judged', 'Juzgó', 'Judged'),
                ch('accused', 'Acusó', 'Prosecuted'),
                ch('medical', 'Atendió como médico', 'Acted as a doctor'),
              ],
            },
            { id: 'episodes', label: { es: 'Episodios en que participó', en: 'Episodes they took part in' }, input: 'text' },
            {
              id: 'source',
              label: { es: '¿Cómo lo sabe?', en: 'How do you know?' },
              input: 'choice',
              choices: [
                ch('saw', 'Lo vi', 'I saw them'),
                ch('heard_name', 'Oí su nombre', 'I heard their name'),
                ch('badge', 'Por su gafete', 'From their badge'),
                ch('other_detainee', 'Me lo dijo otra persona detenida', 'Another detainee told me'),
              ],
            },
          ],
        },
        {
          id: 'detention.L.1',
          ref: 'L.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Sabe quién daba las órdenes o a quién reportaban las personas que le maltrataron?',
            en: 'Do you know who gave the orders, or whom the people who mistreated you reported to?',
          },
          help: {
            es: 'Esto ayuda a establecer la cadena de mando.',
            en: 'This helps establish the chain of command.',
          },
        },
        {
          id: 'detention.L.2',
          ref: 'L.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hubo jueces, fiscales, médicos o funcionarios penitenciarios que vieron sus lesiones o escucharon sus denuncias y no actuaron?',
            en: 'Were there judges, prosecutors, doctors or prison officials who saw your injuries or heard your complaints and did nothing?',
          },
        },
      ],
    },
    {
      id: 'M',
      title: { es: 'Testigos, pruebas y documentación', en: 'Witnesses, evidence and documentation' },
      questions: [
        {
          id: 'detention.M.1',
          ref: 'M.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay otras personas que presenciaron los hechos o que estuvieron detenidas con usted y podrían declarar? Indique solo su relación con usted, sin nombres.',
            en: 'Are there other people who witnessed the events or were detained with you and could give a statement? Give only their relationship to you, no names.',
          },
          help: {
            es: 'Los datos de contacto se guardan por separado, en la hoja de identificación.',
            en: 'Contact details are stored separately, on the identification sheet.',
          },
        },
        {
          id: 'detention.M.2',
          ref: 'M.2',
          input: 'multi',
          tags: ['legal', 'health'],
          prompt: { es: '¿Qué pruebas o documentos existen?', en: 'What evidence or documents exist?' },
          help: {
            es: 'Si puede entregarlas, las registraremos de forma segura.',
            en: 'If you can share them, we will log them securely.',
          },
          choices: [
            ch('court_documents', 'Documentos judiciales', 'Court documents'),
            ch('medical_records', 'Constancias o expedientes médicos', 'Medical certificates or records'),
            ch('injury_photos', 'Fotografías de lesiones', 'Photographs of injuries'),
            ch('prison_letters', 'Cartas o mensajes desde la cárcel', 'Letters or messages from prison'),
            ch('media', 'Publicaciones en medios o redes', 'Media or social media posts'),
            ch('objects_clothing', 'Objetos o ropa', 'Objects or clothing'),
            ch('prior_complaints', 'Denuncias previas ante organizaciones', 'Previous complaints to organizations'),
            ch('none', 'Ninguno', 'None', { exclusive: true }),
          ],
        },
        {
          id: 'detention.M.3',
          ref: 'M.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Dónde se encuentran esas pruebas y quién las guarda? ¿Están en riesgo de perderse?',
            en: 'Where is that evidence, and who is keeping it? Is it at risk of being lost?',
          },
        },
      ],
    },
    {
      id: 'N',
      title: { es: 'Recursos internos y denuncias previas', en: 'Domestic remedies and previous complaints' },
      questions: [
        {
          id: 'detention.N.1',
          ref: 'N.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Usted o su familia denunciaron los hechos ante alguna autoridad en Nicaragua (Policía, Fiscalía, juzgado, Procuraduría para la Defensa de los Derechos Humanos)? ¿Qué resultado tuvo?',
            en: 'Did you or your family report the events to any authority in Nicaragua (Police, Public Prosecutor, a court, the Human Rights Ombudsman)? What was the outcome?',
          },
        },
        {
          id: 'detention.N.2',
          ref: 'N.2',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si no denunciaron en Nicaragua, ¿qué se lo impidió?',
            en: 'If you did not report it in Nicaragua, what prevented you?',
          },
          help: {
            es: 'Esto ayuda a explicar ante organismos internacionales por qué no se pudo acudir a la justicia en Nicaragua.',
            en: 'This helps explain to international bodies why it was not possible to seek justice in Nicaragua.',
          },
          choices: [
            ch('fear_reprisals', 'Miedo a represalias', 'Fear of reprisals'),
            ch('distrust', 'Desconfianza en la justicia', 'Distrust of the justice system'),
            ch('threats', 'Le amenazaron para que no denunciara', 'You were threatened not to report it'),
            ch('no_lawyer', 'No tenía acceso a abogado', 'No access to a lawyer'),
            ch('detained_or_abroad', 'Estaba detenido(a) o fuera del país', 'You were detained or outside the country'),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
        {
          id: 'detention.N.3',
          ref: 'N.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿El caso ya fue presentado ante algún organismo internacional (CIDH, Corte IDH, ONU)? ¿Cuenta con medidas cautelares o provisionales?',
            en: 'Has the case already been submitted to an international body (IACHR, Inter-American Court, UN)? Does it have precautionary or provisional measures?',
          },
          help: {
            es: 'Así evitamos presentar el mismo caso ante dos instancias que no lo permiten al mismo tiempo.',
            en: 'This keeps us from submitting the same case to two bodies that do not allow it at the same time.',
          },
        },
      ],
    },
    {
      id: 'O',
      title: { es: 'Daños, impactos y expectativas de reparación', en: 'Harm, impact and expectations of reparation' },
      questions: [
        {
          id: 'detention.O.1',
          ref: 'O.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pérdidas materiales sufrió a raíz de la detención (empleo, ingresos, bienes confiscados, gastos de abogados, medicamentos, traslados)?',
            en: 'What material losses did you suffer because of the detention (employment, income, confiscated property, legal fees, medication, travel)?',
          },
        },
        {
          id: 'detention.O.2',
          ref: 'O.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Cómo afectó la detención a su familia, a sus estudios, a su comunidad de fe o a sus planes de vida?',
            en: 'How did the detention affect your family, your studies, your faith community or your life plans?',
          },
        },
        {
          id: 'detention.O.3',
          ref: 'O.3',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si algún día hubiera justicia, ¿qué sería lo más importante para usted?',
            en: 'If there were justice one day, what would matter most to you?',
          },
          choices: [
            ch(
              'restitution',
              'Recuperar lo que perdió (bienes, nacionalidad, empleo)',
              'Getting back what you lost (property, nationality, employment)',
            ),
            ch('compensation', 'Una compensación económica', 'Financial compensation'),
            ch('rehabilitation', 'Atención médica y psicológica', 'Medical and psychological care'),
            ch('public_truth', 'Que se reconozca públicamente la verdad', 'Public acknowledgment of the truth'),
            ch('sanction', 'Que se sancione a los responsables', 'Punishment of those responsible'),
            ch('non_repetition', 'Que no vuelva a ocurrir a otras personas', 'That it never happens to anyone else'),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
      ],
    },
    {
      id: 'P',
      title: { es: 'Cierre de la entrevista', en: 'Closing' },
      respondentTitle: { es: 'Para terminar', en: 'Before you finish' },
      questions: [
        {
          id: 'detention.P.1',
          ref: 'P.1',
          input: 'longText',
          prompt: {
            es: '¿Hay algo más que quiera agregar o que considere importante que sepamos?',
            en: 'Is there anything else you would like to add or that you think is important for us to know?',
          },
        },
        {
          id: 'detention.P.2',
          ref: 'P.2',
          input: 'longText',
          tags: ['health'],
          prompt: {
            es: '¿Cómo se siente ahora, después de contar lo ocurrido?',
            en: 'How do you feel now, after sharing what happened?',
          },
        },
        {
          id: 'detention.P.3',
          ref: 'P.3',
          input: 'multi',
          prompt: {
            es: '¿Necesita ahora alguno de estos apoyos?',
            en: 'Do you need any of these kinds of support right now?',
          },
          choices: [
            ch('medical', 'Atención médica', 'Medical care'),
            ch('psychological', 'Apoyo psicológico', 'Psychological support'),
            ch('legal', 'Asesoría jurídica', 'Legal advice'),
            ch('protection', 'Protección o seguridad', 'Protection or security'),
            ch('refuge_immigration', 'Refugio o trámites migratorios', 'Refugee status or immigration procedures'),
            ch('humanitarian', 'Ayuda humanitaria', 'Humanitarian aid'),
            ch('none', 'Ninguna', 'None', { exclusive: true }),
          ],
        },
        {
          id: 'detention.P.4',
          ref: 'P.4',
          input: 'single',
          prompt: {
            es: '¿Podemos contactarle de nuevo más adelante?',
            en: 'May we contact you again later?',
          },
          help: {
            es: 'El medio seguro y el horario para contactarle se guardan por separado, en la hoja de identificación.',
            en: 'The safe way and times to contact you are stored separately, on the identification sheet.',
          },
          choices: [
            ch('agreed', 'Sí, podemos acordar un medio seguro', 'Yes, we can agree on a safe way'),
            ch('no_contact', 'Prefiero que no me contacten', 'I prefer not to be contacted'),
          ],
        },
      ],
    },
    {
      id: 'Q',
      title: { es: 'Observaciones de la persona entrevistadora', en: 'Interviewer observations' },
      audience: 'staff',
      intro: {
        es: 'Registre solo hechos observados durante la entrevista, sin conclusiones sobre la veracidad del relato.',
        en: 'Record only facts observed during the interview, with no conclusions about the truthfulness of the account.',
      },
      questions: [
        {
          id: 'detention.Q.estado_emocional',
          ref: 'Q.estado_emocional',
          input: 'longText',
          prompt: {
            es: 'Estado emocional observado y reacciones durante el relato',
            en: 'Observed emotional state and reactions during the account',
          },
        },
        {
          id: 'detention.Q.lesiones_observadas',
          ref: 'Q.lesiones_observadas',
          input: 'longText',
          tags: ['health'],
          prompt: {
            es: 'Lesiones o cicatrices visibles observadas con autorización (ubicación y descripción)',
            en: 'Visible injuries or scars observed with authorization (location and description)',
          },
        },
        {
          id: 'detention.Q.vacios',
          ref: 'Q.vacios',
          input: 'longText',
          prompt: {
            es: 'Variaciones o vacíos en el relato que conviene aclarar en otra sesión',
            en: 'Variations or gaps in the account to clarify in another session',
          },
        },
        {
          id: 'detention.Q.verificacion',
          ref: 'Q.verificacion',
          input: 'longText',
          prompt: {
            es: 'Elementos que requieren verificación con otras fuentes',
            en: 'Elements that require verification with other sources',
          },
        },
        {
          id: 'detention.Q.mecanismos',
          ref: 'Q.mecanismos',
          input: 'longText',
          prompt: {
            es: 'Mecanismos internacionales que podrían ser pertinentes',
            en: 'International mechanisms that may be relevant',
          },
        },
        {
          id: 'detention.Q.seguimiento',
          ref: 'Q.seguimiento',
          input: 'longText',
          prompt: { es: 'Seguimiento pendiente y responsable', en: 'Pending follow-up and person responsible' },
        },
      ],
    },
  ],
  standardsMap: [
    {
      sections: ['B', 'C'],
      standard:
        'Folleto 26 del GTDA (identidad y actividad de la víctima); Protocolo de Estambul (historia psicosocial previa)',
      use: {
        es: 'Categorías II y V de detención arbitraria; línea de base forense',
        en: 'Categories II and V of arbitrary detention; forensic baseline',
      },
    },
    {
      sections: ['D', 'E'],
      standard: 'PIDCP art. 9; Conjunto de Principios de 1988; cuestionario del GTDA (fecha, lugar, fuerzas, orden, motivo)',
      use: { es: 'Categoría I; desaparición forzada', en: 'Category I; enforced disappearance' },
    },
    {
      sections: ['F'],
      standard: 'PIDCP arts. 9 y 14; Convención Americana arts. 7, 8 y 25',
      use: { es: 'Categoría III; agotamiento de recursos', en: 'Category III; exhaustion of remedies' },
    },
    {
      sections: ['G'],
      standard: 'Reglas Nelson Mandela (incluida la regla 44 sobre aislamiento); Reglas de Bangkok; PIDCP art. 10',
      use: { es: 'Tratos crueles, inhumanos o degradantes', en: 'Cruel, inhuman or degrading treatment' },
    },
    {
      sections: ['H'],
      standard: 'Convención contra la Tortura art. 1; Protocolo de Estambul (párr. 220–221)',
      use: {
        es: 'Calificación de tortura: gravedad, intención, finalidad y agente estatal',
        en: 'Legal qualification of torture: severity, intent, purpose and State agent',
      },
    },
    {
      sections: ['I', 'J'],
      standard: 'Protocolo de Estambul (capítulos IV a VI)',
      use: {
        es: 'Base para evaluación médica y psicológica',
        en: 'Basis for medical and psychological evaluation',
      },
    },
    {
      sections: ['K'],
      standard: 'Folleto 26 del GTDA; jurisprudencia interamericana sobre represión posterior',
      use: {
        es: 'Continuidad de la violación y riesgo actual',
        en: 'Continuing violation and current risk',
      },
    },
    {
      sections: ['L'],
      standard: 'Protocolo de Estambul párr. 220 c)',
      use: {
        es: 'Identificación de perpetradores y cadena de mando',
        en: 'Identification of perpetrators and chain of command',
      },
    },
    {
      sections: ['M', 'N'],
      standard: 'Protocolo de Estambul párr. 220 l) y m); requisitos de admisibilidad de los mecanismos',
      use: { es: 'Prueba y admisibilidad', en: 'Evidence and admissibility' },
    },
    {
      sections: ['O'],
      standard: 'Principios y directrices básicos (A/RES/60/147)',
      use: { es: 'Formulación de medidas de reparación', en: 'Defining reparation measures' },
    },
  ],
  mechanisms: [
    {
      name: {
        es: 'Grupo de Trabajo sobre la Detención Arbitraria (ONU)',
        en: 'UN Working Group on Arbitrary Detention',
      },
      does: {
        es: 'Si una privación de libertad es arbitraria (categorías I a V). Puede emitir opiniones y llamamientos urgentes.',
        en: 'Whether a deprivation of liberty is arbitrary (categories I to V). It can issue opinions and urgent appeals.',
      },
      notes: {
        es: 'No exige agotar los recursos internos. La comunicación no debe superar 20 páginas y requiere el consentimiento de la víctima o su familia. El procedimiento de acción urgente procede cuando la salud o la vida de la persona están en grave peligro.',
        en: 'Domestic remedies do not need to be exhausted. The communication must not exceed 20 pages and requires the consent of the victim or their family. The urgent action procedure applies when the person’s health or life is in serious danger.',
      },
    },
    {
      name: { es: 'Relator Especial sobre la tortura (ONU)', en: 'UN Special Rapporteur on torture' },
      does: {
        es: 'Denuncias de tortura y malos tratos; llamamientos urgentes al Estado.',
        en: 'Allegations of torture and ill-treatment; urgent appeals to the State.',
      },
      notes: {
        es: 'Procedimiento especial que no depende de la ratificación de un tratado específico.',
        en: 'A special procedure that does not depend on ratification of a specific treaty.',
      },
    },
    {
      name: { es: 'Comité de Derechos Humanos (ONU)', en: 'UN Human Rights Committee' },
      does: {
        es: 'Violaciones del PIDCP, incluidos los arts. 7, 9, 10 y 14.',
        en: 'Violations of the ICCPR, including articles 7, 9, 10 and 14.',
      },
      notes: {
        es: 'Nicaragua es parte del Primer Protocolo Facultativo desde 1980, y el Comité ha emitido dictámenes recientes contra el Estado. Exige agotar los recursos internos o justificar su ineficacia, y no examina un asunto que esté siendo examinado por otra instancia internacional.',
        en: 'Nicaragua has been party to the First Optional Protocol since 1980, and the Committee has issued recent views against the State. Domestic remedies must be exhausted or shown to be ineffective, and it does not examine a matter that is being examined by another international body.',
      },
    },
    {
      name: { es: 'Comité contra la Tortura (ONU)', en: 'UN Committee against Torture' },
      does: {
        es: 'Quejas individuales bajo el art. 22 de la Convención.',
        en: 'Individual complaints under article 22 of the Convention.',
      },
      notes: {
        es: 'No disponible: Nicaragua no ha aceptado la competencia del Comité para recibir quejas individuales. La información sí puede aportarse a sus exámenes periódicos.',
        en: 'Not available: Nicaragua has not accepted the Committee’s competence to receive individual complaints. Information can still be submitted for its periodic reviews.',
      },
    },
    {
      name: { es: 'Comisión Interamericana de Derechos Humanos', en: 'Inter-American Commission on Human Rights (IACHR)' },
      does: {
        es: 'Peticiones individuales y medidas cautelares por violaciones a la Convención Americana.',
        en: 'Individual petitions and precautionary measures for violations of the American Convention.',
      },
      notes: {
        es: 'La CIDH mantiene su competencia: Nicaragua denunció la Carta de la OEA, pero no la Convención Americana, cuyas obligaciones siguen vigentes.',
        en: 'The IACHR retains jurisdiction: Nicaragua denounced the OAS Charter but not the American Convention, whose obligations remain in force.',
      },
    },
    {
      name: {
        es: 'Grupo de Expertos en Derechos Humanos sobre Nicaragua (ONU)',
        en: 'UN Group of Human Rights Experts on Nicaragua (GHREN)',
      },
      does: {
        es: 'Investigación de violaciones desde 2018 y preservación de pruebas.',
        en: 'Investigation of violations since 2018 and preservation of evidence.',
      },
      notes: {
        es: 'Recibe testimonios para sus informes; útil para la memoria y la rendición de cuentas futura.',
        en: 'Receives testimonies for its reports; useful for memory and future accountability.',
      },
    },
  ],
  glossary: [
    {
      term: { es: 'Detención arbitraria', en: 'Arbitrary detention' },
      definition: {
        es: 'Cuando a una persona la privan de su libertad sin una base legal, por ejercer sus derechos (como expresarse, reunirse o practicar su fe), sin un juicio justo o por discriminación.',
        en: 'When a person is deprived of liberty without a legal basis, for exercising their rights (such as speaking out, gathering or practicing their faith), without a fair trial, or because of discrimination.',
      },
    },
    {
      term: { es: 'Tortura', en: 'Torture' },
      definition: {
        es: 'Cuando un funcionario del Estado, o alguien con su permiso, causa a propósito un dolor o sufrimiento grave, físico o mental, para obtener información o una confesión, castigar, intimidar o por discriminación.',
        en: 'When a State official, or someone with their permission, deliberately causes severe physical or mental pain or suffering to obtain information or a confession, to punish, to intimidate, or because of discrimination.',
      },
    },
    {
      term: { es: 'Tratos crueles, inhumanos o degradantes', en: 'Cruel, inhuman or degrading treatment' },
      definition: {
        es: 'Malos tratos que causan sufrimiento o humillación, aunque no lleguen a la gravedad o finalidad de la tortura.',
        en: 'Ill-treatment that causes suffering or humiliation, even if it does not reach the severity or purpose of torture.',
      },
    },
    {
      term: { es: 'Incomunicación', en: 'Incommunicado detention' },
      definition: {
        es: 'Cuando a una persona detenida no le permiten hablar con su familia ni con un abogado.',
        en: 'When a detained person is not allowed to speak with their family or a lawyer.',
      },
    },
    {
      term: { es: 'Desaparición forzada', en: 'Enforced disappearance' },
      definition: {
        es: 'Cuando el Estado detiene a una persona y luego niega la detención u oculta dónde está, dejándola fuera de la protección de la ley.',
        en: 'When the State detains a person and then denies the detention or hides where they are, placing them outside the protection of the law.',
      },
    },
    {
      term: { es: 'Consentimiento informado', en: 'Informed consent' },
      definition: {
        es: 'Su decisión libre de participar, después de entender para qué se usará su testimonio y qué riesgos puede tener.',
        en: 'Your free decision to take part, after understanding what your testimony will be used for and what risks it may carry.',
      },
    },
    {
      term: { es: 'Medidas cautelares', en: 'Precautionary measures' },
      definition: {
        es: 'Órdenes urgentes de la CIDH para que el Estado proteja a una persona en riesgo grave.',
        en: 'Urgent orders from the IACHR for the State to protect a person at serious risk.',
      },
    },
    {
      term: { es: 'Reparación', en: 'Reparation' },
      definition: {
        es: 'Las medidas para reconocer y compensar el daño sufrido: devolver lo perdido, indemnizar, dar atención médica y psicológica, reconocer la verdad y evitar que se repita.',
        en: 'The measures to acknowledge and make up for the harm suffered: returning what was lost, compensation, medical and psychological care, acknowledging the truth and preventing it from happening again.',
      },
    },
  ],
} satisfies Instrument;
