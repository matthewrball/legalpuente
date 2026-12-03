import type { Choice, Instrument } from '../instrument';
import { COMMON_CONSENT, YES_NO_UNKNOWN } from './common';

const ch = (value: string, es: string, en: string, extra?: { specify?: true; exclusive?: true }): Choice => ({
  value,
  label: { es, en },
  ...extra,
});

const specializedHelp = (es: string, en: string) => ({
  es: `Si marca alguno de estos, más adelante podremos pedirle completar el formulario especializado de ${es}.`,
  en: `If you select any of these, we may later ask you to complete the specialized form on ${en}.`,
});

export const generalInstrument = {
  id: 'general',
  version: '2026-12-03',
  title: {
    es: 'Registro general de violaciones a derechos humanos',
    en: 'General record of human rights violations',
  },
  summary: {
    es: 'Para cualquier hecho que le afectó a usted o a otras personas, cuando no sabe qué tipo de caso es o vivió hechos de varios tipos.',
    en: 'For any event that affected you or others, when you are not sure what kind of case it is or you went through several kinds of events.',
  },
  source: { file: 'PDF5- Violaciones a DDHH.pdf' },
  standards: [
    'Manual de capacitación en monitoreo de derechos humanos de la OACNUDH',
    'Metodología de eventos (acto, víctima, responsable)',
    'Protocolo de Estambul (principios de entrevista)',
    'Pacto Internacional de Derechos Civiles y Políticos',
    'Protocolo de San Salvador',
    'Convención Americana sobre Derechos Humanos',
  ],
  consent: [
    COMMON_CONSENT.internalUse,
    COMMON_CONSENT.anonymousPublic,
    {
      id: 'iachr',
      label: {
        es: 'Envío a la Comisión Interamericana (petición o medidas cautelares)',
        en: 'Submission to the Inter-American Commission on Human Rights (petition or precautionary measures)',
      },
    },
    {
      id: 'un_mechanisms',
      label: {
        es: 'Envío a mecanismos de la ONU (Grupo de Expertos, relatorías, Comité de Derechos Humanos)',
        en: 'Submission to UN mechanisms (Group of Experts, special rapporteurs, Human Rights Committee)',
      },
    },
    COMMON_CONSENT.revealNameConfidentially,
    COMMON_CONSENT.recordAudio,
    COMMON_CONSENT.receiveEvidence,
    COMMON_CONSENT.recontact,
  ],
  sections: [
    {
      id: 'A',
      title: { es: 'Datos de control de la entrevista', en: 'Interview control data' },
      respondentTitle: { es: 'Sobre su relato', en: 'About your account' },
      questions: [
        {
          id: 'general.A.codigo',
          ref: 'A.codigo',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Código del testimonio', en: 'Testimony code' },
        },
        {
          id: 'general.A.alias_entrevistador',
          ref: 'A.alias_entrevistador',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Alias de la persona entrevistadora', en: 'Interviewer alias' },
        },
        {
          id: 'general.A.fecha_duracion',
          ref: 'A.fecha_duracion',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Fecha(s) y duración', en: 'Date(s) and duration' },
        },
        {
          id: 'general.A.modalidad',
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
          id: 'general.A.lugar',
          ref: 'A.lugar',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'País y lugar general de la entrevista', en: 'Country and general location of the interview' },
        },
        {
          id: 'general.A.interprete',
          ref: 'A.interprete',
          input: 'single',
          audience: 'staff',
          prompt: { es: 'Idioma / intérprete', en: 'Language / interpreter' },
          choices: [
            ch('no', 'No', 'No'),
            ch('yes', 'Sí — alias', 'Yes — alias', { specify: true }),
          ],
        },
        {
          id: 'general.A.relacion',
          ref: 'A.relacion',
          input: 'single',
          prompt: {
            es: '¿Cuál es su relación con los hechos que va a contar?',
            en: 'What is your relationship to the events you are going to describe?',
          },
          choices: [
            ch('directly_affected', 'Persona afectada directa', 'Directly affected person'),
            ch('family', 'Familiar', 'Family member'),
            ch('witness', 'Testigo', 'Witness'),
            ch('community_member', 'Miembro de la comunidad', 'Community member'),
            ch('other', 'Otra', 'Other', { specify: true }),
          ],
        },
        {
          id: 'general.A.testimonio_previo',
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
          choices: [ch('no', 'No', 'No'), ch('yes', 'Sí — ¿cuáles?', 'Yes — which ones?', { specify: true })],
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
          id: 'general.B.1',
          ref: 'B.1',
          input: 'shortText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Cuál es su edad, su sexo y, si desea indicarlo, su identidad de género?',
            en: 'What is your age, your sex and, if you wish to say, your gender identity?',
          },
        },
        {
          id: 'general.B.2',
          ref: 'B.2',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿Se identifica como parte de un pueblo indígena o afrodescendiente? ¿Cuál? ¿Qué idioma habla en casa?',
            en: 'Do you identify as part of an Indigenous or Afro-descendant people? Which one? What language do you speak at home?',
          },
        },
        {
          id: 'general.B.3',
          ref: 'B.3',
          input: 'shortText',
          prompt: {
            es: '¿Cuál es su departamento o región de origen y dónde vivía al momento de los hechos?',
            en: 'What is your department or region of origin, and where were you living when the events happened?',
          },
          help: { es: 'Sin dirección exacta.', en: 'No exact address.' },
        },
        {
          id: 'general.B.4',
          ref: 'B.4',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su ocupación y su nivel de estudios al momento de los hechos?',
            en: 'What was your occupation and level of education when the events happened?',
          },
        },
        {
          id: 'general.B.5',
          ref: 'B.5',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Cumplía alguno de estos roles?', en: 'Did you have any of these roles?' },
          choices: [
            ch('faith_leader', 'Líder o miembro activo de una comunidad de fe', 'Leader or active member of a faith community'),
            ch('human_rights_defender', 'Defensor(a) de derechos humanos', 'Human rights defender'),
            ch('journalist', 'Periodista', 'Journalist'),
            ch('student', 'Estudiante', 'Student'),
            ch('political_activist', 'Activista u opositor(a) político(a)', 'Activist or political opponent'),
            ch(
              'community_leader',
              'Líder comunitario(a), indígena o campesino(a)',
              'Community, Indigenous or peasant leader',
            ),
            ch('none', 'Ninguno', 'None', { exclusive: true }),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
        {
          id: 'general.B.6',
          ref: 'B.6',
          input: 'longText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Tiene alguna discapacidad, enfermedad o condición que debamos tener en cuenta?',
            en: 'Do you have any disability, illness or condition we should take into account?',
          },
        },
        {
          id: 'general.B.7',
          ref: 'B.7',
          input: 'shortText',
          prompt: {
            es: 'Si está fuera de Nicaragua, ¿en qué país vive ahora y cuál es su situación migratoria?',
            en: 'If you are outside Nicaragua, which country do you live in now and what is your immigration status?',
          },
        },
      ],
    },
    {
      id: 'C',
      title: { es: 'Fuente de la información', en: 'Source of the information' },
      questions: [
        {
          id: 'general.C.1',
          ref: 'C.1',
          input: 'single',
          tags: ['legal'],
          prompt: { es: '¿Cómo conoce usted el hecho?', en: 'How do you know about the event?' },
          help: {
            es: 'Lo que usted vivió o vio directamente tiene más peso como prueba; lo que supo por otras personas habrá que confirmarlo con otras fuentes.',
            en: 'What you lived through or saw yourself carries more weight as evidence; what you heard from others will need to be confirmed with other sources.',
          },
          choices: [
            ch('direct_victim', 'Soy víctima directa', 'I am a direct victim'),
            ch('family', 'Soy familiar', 'I am a family member'),
            ch('eyewitness', 'Lo presencié', 'I witnessed it'),
            ch('heard_from_others', 'Supe por otras personas', 'I heard from other people'),
            ch('document', 'Por un documento o publicación', 'From a document or publication'),
          ],
        },
        {
          id: 'general.C.2',
          ref: 'C.2',
          input: 'longText',
          prompt: {
            es: 'Si no presenció los hechos, ¿cómo se enteró?',
            en: 'If you did not witness the events, how did you find out?',
          },
        },
      ],
    },
    {
      id: 'D',
      title: { es: 'Descripción del hecho', en: 'What happened' },
      questions: [
        {
          id: 'general.D.1',
          ref: 'D.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Cuénteme qué ocurrió, con el mayor detalle que recuerde.',
            en: 'Tell us what happened, in as much detail as you remember.',
          },
        },
        {
          id: 'general.D.fecha',
          ref: 'D.fecha',
          input: 'date',
          prompt: { es: '¿En qué fecha o período ocurrió?', en: 'On what date or during what period did it happen?' },
        },
        {
          id: 'general.D.lugar',
          ref: 'D.lugar',
          input: 'shortText',
          prompt: {
            es: '¿En qué departamento, municipio o región ocurrió?',
            en: 'In which department, municipality or region did it happen?',
          },
        },
        {
          id: 'general.D.tipo_lugar',
          ref: 'D.tipo_lugar',
          input: 'shortText',
          prompt: { es: '¿En qué tipo de lugar ocurrió?', en: 'What kind of place did it happen in?' },
          help: {
            es: 'Por ejemplo: vivienda, calle, templo, institución, centro de detención o en línea.',
            en: 'For example: a home, the street, a place of worship, an institution, a detention center, or online.',
          },
        },
        {
          id: 'general.D.continua',
          ref: 'D.continua',
          input: 'single',
          prompt: { es: '¿El hecho continúa?', en: 'Is it still happening?' },
          choices: [...YES_NO_UNKNOWN],
        },
      ],
    },
    {
      id: 'E',
      title: { es: 'Derechos afectados', en: 'Rights affected' },
      intro: {
        es: 'Según lo que contó, marque los derechos que cree que fueron afectados. Puede marcar varios.',
        en: 'Based on what you described, select the rights you believe were affected. You can select several.',
      },
      questions: [
        {
          id: 'general.E.vida_integridad',
          ref: 'E.vida_integridad',
          input: 'multi',
          prompt: { es: 'Vida e integridad', en: 'Life and personal integrity' },
          help: specializedHelp('detención y tortura', 'detention and torture'),
          choices: [
            ch('life', 'Vida', 'Life'),
            ch('personal_integrity', 'Integridad personal', 'Personal integrity'),
            ch('torture', 'Tortura o malos tratos', 'Torture or ill-treatment'),
            ch('enforced_disappearance', 'Desaparición forzada', 'Enforced disappearance'),
          ],
        },
        {
          id: 'general.E.libertad_justicia',
          ref: 'E.libertad_justicia',
          input: 'multi',
          prompt: { es: 'Libertad y justicia', en: 'Liberty and justice' },
          help: specializedHelp('detención y tortura', 'detention and torture'),
          choices: [
            ch('personal_liberty', 'Libertad personal', 'Personal liberty'),
            ch('due_process', 'Debido proceso', 'Due process'),
            ch('judicial_protection', 'Protección judicial', 'Judicial protection'),
          ],
        },
        {
          id: 'general.E.libertades',
          ref: 'E.libertades',
          input: 'multi',
          prompt: { es: 'Libertades', en: 'Freedoms' },
          help: specializedHelp('persecución política', 'political persecution'),
          choices: [
            ch('expression', 'Expresión', 'Expression'),
            ch('assembly', 'Reunión', 'Assembly'),
            ch('association', 'Asociación', 'Association'),
            ch('religion', 'Religión', 'Religion'),
            ch('political_participation', 'Participación política', 'Political participation'),
            ch('movement', 'Circulación', 'Freedom of movement'),
          ],
        },
        {
          id: 'general.E.nacionalidad_personalidad',
          ref: 'E.nacionalidad_personalidad',
          input: 'multi',
          prompt: { es: 'Nacionalidad y personalidad', en: 'Nationality and legal personality' },
          help: specializedHelp('persecución política', 'political persecution'),
          choices: [
            ch('nationality', 'Nacionalidad', 'Nationality'),
            ch(
              'legal_personality',
              'Reconocimiento de la personalidad jurídica',
              'Recognition of legal personality',
            ),
            ch('identity', 'Identidad', 'Identity'),
          ],
        },
        {
          id: 'general.E.movilidad',
          ref: 'E.movilidad',
          input: 'multi',
          prompt: { es: 'Movilidad', en: 'Mobility' },
          help: specializedHelp('desplazamiento forzado', 'forced displacement'),
          choices: [
            ch('forced_displacement', 'Desplazamiento forzado', 'Forced displacement'),
            ch('banishment', 'Destierro', 'Banishment'),
            ch('transnational_repression', 'Represión transnacional', 'Transnational repression'),
          ],
        },
        {
          id: 'general.E.genero',
          ref: 'E.genero',
          input: 'multi',
          prompt: { es: 'Género', en: 'Gender' },
          help: specializedHelp('violencia de género', 'gender-based violence'),
          choices: [
            ch('sexual_violence', 'Violencia sexual', 'Sexual violence'),
            ch('gender_violence', 'Violencia de género', 'Gender-based violence'),
            ch('discrimination', 'Discriminación', 'Discrimination'),
          ],
        },
        {
          id: 'general.E.propiedad',
          ref: 'E.propiedad',
          input: 'multi',
          prompt: { es: 'Propiedad', en: 'Property' },
          help: specializedHelp('confiscaciones', 'confiscations'),
          choices: [
            ch('private_property', 'Propiedad privada', 'Private property'),
            ch('collective_property', 'Propiedad colectiva', 'Collective property'),
            ch('organization_assets', 'Bienes de organizaciones', 'Assets of organizations'),
          ],
        },
        {
          id: 'general.E.ambiente_territorio',
          ref: 'E.ambiente_territorio',
          input: 'multi',
          prompt: { es: 'Ambiente y territorio', en: 'Environment and territory' },
          help: specializedHelp('derechos ambientales', 'environmental rights'),
          choices: [
            ch('healthy_environment', 'Medio ambiente sano', 'Healthy environment'),
            ch('prior_consultation', 'Consulta previa', 'Prior consultation'),
            ch('environmental_defenders', 'Defensores ambientales', 'Environmental defenders'),
          ],
        },
        {
          id: 'general.E.desca',
          ref: 'E.desca',
          input: 'multi',
          prompt: {
            es: 'Derechos económicos, sociales, culturales y ambientales (DESCA)',
            en: 'Economic, social, cultural and environmental rights (ESCER)',
          },
          help: specializedHelp('DESCA', 'economic, social, cultural and environmental rights'),
          choices: [
            ch('work', 'Trabajo', 'Work'),
            ch('health', 'Salud', 'Health'),
            ch('education', 'Educación', 'Education'),
            ch('social_security', 'Seguridad social', 'Social security'),
            ch('food', 'Alimentación', 'Food'),
            ch('housing', 'Vivienda', 'Housing'),
            ch('water', 'Agua', 'Water'),
          ],
        },
        {
          id: 'general.E.grupos_especificos',
          ref: 'E.grupos_especificos',
          input: 'multi',
          prompt: { es: 'Grupos específicos', en: 'Specific groups' },
          help: {
            es: 'El formulario especializado que corresponda dependerá de su caso.',
            en: 'Which specialized form applies will depend on your case.',
          },
          choices: [
            ch('children', 'Niñez', 'Children'),
            ch('indigenous_afro', 'Pueblos indígenas y afrodescendientes', 'Indigenous and Afro-descendant peoples'),
            ch('older_persons', 'Personas mayores', 'Older persons'),
            ch('persons_with_disabilities', 'Personas con discapacidad', 'Persons with disabilities'),
          ],
        },
      ],
    },
    {
      id: 'F',
      title: { es: 'Víctimas', en: 'Victims' },
      questions: [
        {
          id: 'general.F.victimas',
          ref: 'F.victimas',
          input: 'table',
          prompt: {
            es: '¿Quiénes fueron afectados por el hecho? Agregue una fila por cada persona.',
            en: 'Who was affected by the event? Add one row per person.',
          },
          help: {
            es: 'No escriba nombres; el sistema asigna un código a cada víctima.',
            en: 'Do not write names; the system assigns a code to each victim.',
          },
          rowNoun: { es: 'víctima', en: 'victim' },
          columns: [
            { id: 'sex_age', label: { es: 'Sexo / edad', en: 'Sex / age' }, input: 'text' },
            {
              id: 'group_role',
              label: {
                es: 'Grupo o rol (religioso, estudiante, indígena, otro)',
                en: 'Group or role (religious, student, Indigenous, other)',
              },
              input: 'text',
            },
            { id: 'harm', label: { es: 'Tipo de afectación', en: 'Type of harm' }, input: 'text' },
            { id: 'current_status', label: { es: 'Situación actual', en: 'Current situation' }, input: 'text' },
          ],
        },
      ],
    },
    {
      id: 'G',
      title: { es: 'Contexto y patrón', en: 'Context and pattern' },
      questions: [
        {
          id: 'general.G.1',
          ref: 'G.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Sabe de otros hechos similares en su comunidad, iglesia, organización o zona en el mismo período?',
            en: 'Do you know of other similar events in your community, church, organization or area during the same period?',
          },
          help: {
            es: 'Cuando se repiten hechos parecidos, se puede mostrar que no son casos aislados.',
            en: 'When similar events happen repeatedly, it can show they are not isolated cases.',
          },
        },
        {
          id: 'general.G.2',
          ref: 'G.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hubo anuncios, discursos oficiales o normas que precedieron o justificaron el hecho?',
            en: 'Were there announcements, official speeches or rules that came before or justified the event?',
          },
        },
      ],
    },
    {
      id: 'H',
      title: { es: 'Riesgo actual y urgencia', en: 'Current risk and urgency' },
      questions: [
        {
          id: 'general.H.1',
          ref: 'H.1',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Usted, la víctima o su familia están hoy en riesgo?',
            en: 'Are you, the victim or their family at risk today?',
          },
          help: {
            es: 'Si hay un riesgo inmediato, podemos pedir protección urgente a la Comisión Interamericana o a la ONU.',
            en: 'If there is an immediate risk, we can request urgent protection from the Inter-American Commission or the UN.',
          },
          choices: [
            ch('immediate', 'Riesgo inmediato (vida o integridad)', 'Immediate risk (life or physical safety)'),
            ch('high', 'Riesgo alto', 'High risk'),
            ch('moderate', 'Riesgo moderado', 'Moderate risk'),
            ch('none', 'Sin riesgo actual', 'No current risk'),
          ],
        },
        {
          id: 'general.H.2',
          ref: 'H.2',
          input: 'single',
          audience: 'staff',
          prompt: {
            es: 'Instrumento especializado al que se deriva el caso',
            en: 'Specialized instrument the case is referred to',
          },
          choices: [
            ch('detention', 'Detención y tortura', 'Detention and torture'),
            ch('displacement', 'Desplazamiento forzado', 'Forced displacement'),
            ch('gender', 'Violencia de género', 'Gender-based violence'),
            ch('persecution', 'Persecución política', 'Political persecution'),
            ch('confiscation', 'Confiscaciones', 'Confiscations'),
            ch('environmental', 'Derechos ambientales', 'Environmental rights'),
            ch('desca', 'DESCA', 'Economic, social, cultural and environmental rights'),
            ch('none', 'Ninguno', 'None'),
          ],
        },
      ],
    },
    {
      id: 'I',
      title: { es: 'Caracterización de los presuntos responsables', en: 'Alleged perpetrators' },
      intro: {
        es: 'Indique qué vio o escuchó usted directamente y qué supo por otras personas.',
        en: 'Indicate what you saw or heard yourself and what you learned from other people.',
      },
      questions: [
        {
          id: 'general.I.responsables',
          ref: 'I.responsables',
          input: 'table',
          prompt: {
            es: '¿Quiénes cree que son responsables de lo ocurrido? Agregue una fila por cada persona o grupo.',
            en: 'Who do you believe is responsible for what happened? Add one row per person or group.',
          },
          rowNoun: { es: 'presunto responsable', en: 'alleged perpetrator' },
          columns: [
            {
              id: 'name',
              label: { es: 'Nombre, apodo, cargo o razón social', en: 'Name, nickname, position or company name' },
              input: 'text',
            },
            { id: 'institution', label: { es: 'Institución, empresa o grupo', en: 'Institution, company or group' }, input: 'text' },
            { id: 'features', label: { es: 'Rasgos o señas de identificación', en: 'Identifying features or marks' }, input: 'text' },
            {
              id: 'role',
              label: { es: 'Rol', en: 'Role' },
              input: 'choice',
              choices: [
                ch('ordered', 'Ordenó', 'Ordered'),
                ch('executed', 'Ejecutó', 'Carried out'),
                ch('authorized', 'Autorizó', 'Authorized'),
                ch('tolerated', 'Toleró', 'Tolerated'),
                ch('benefited', 'Se benefició', 'Benefited'),
              ],
            },
            {
              id: 'source',
              label: { es: '¿Cómo lo sabe?', en: 'How do you know?' },
              input: 'choice',
              choices: [
                ch('direct', 'Lo vi o escuché directamente', 'I saw or heard it myself'),
                ch('third_party', 'Lo supe por otras personas', 'I learned it from others'),
              ],
            },
          ],
        },
        {
          id: 'general.I.1',
          ref: 'I.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Sabe quién daba las órdenes o qué autoridad respaldaba lo ocurrido?',
            en: 'Do you know who gave the orders or which authority backed what happened?',
          },
        },
      ],
    },
    {
      id: 'J',
      title: { es: 'Pruebas, testigos y recursos internos', en: 'Evidence, witnesses and domestic remedies' },
      questions: [
        {
          id: 'general.J.1',
          ref: 'J.1',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Qué pruebas o documentos existen?', en: 'What evidence or documents exist?' },
          help: {
            es: 'Si puede entregarlas, las registraremos de forma segura.',
            en: 'If you can share them, we will log them securely.',
          },
          choices: [
            ch('official_documents', 'Documentos oficiales o judiciales', 'Official or court documents'),
            ch('photos_videos', 'Fotografías o videos', 'Photographs or videos'),
            ch('messages', 'Mensajes o comunicaciones', 'Messages or communications'),
            ch('medical_records', 'Constancias médicas', 'Medical records'),
            ch('media', 'Publicaciones en medios o redes', 'Media or social media posts'),
            ch('witnesses', 'Testigos', 'Witnesses'),
            ch('none', 'Ninguno', 'None', { exclusive: true }),
          ],
        },
        {
          id: 'general.J.2',
          ref: 'J.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay testigos que podrían declarar? Indique solo su relación con usted, sin nombres.',
            en: 'Are there witnesses who could give a statement? Give only their relationship to you, no names.',
          },
        },
        {
          id: 'general.J.3',
          ref: 'J.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Se denunció ante alguna autoridad en Nicaragua? ¿Qué resultado tuvo?',
            en: 'Was it reported to any authority in Nicaragua? What was the outcome?',
          },
        },
        {
          id: 'general.J.3.impedimento',
          ref: 'J.3.impedimento',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: 'Si no se denunció, ¿qué lo impidió?', en: 'If it was not reported, what prevented it?' },
          help: {
            es: 'Esto ayuda a explicar ante organismos internacionales por qué no se pudo acudir a la justicia en Nicaragua.',
            en: 'This helps explain to international bodies why it was not possible to seek justice in Nicaragua.',
          },
          choices: [
            ch('fear_reprisals', 'Miedo a represalias', 'Fear of reprisals'),
            ch('distrust', 'Desconfianza en las instituciones', 'Distrust of the institutions'),
            ch('threats', 'Amenazas para no denunciar', 'Threats not to report'),
            ch('abroad', 'Estaba fuera del país', 'Was outside the country'),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
        {
          id: 'general.J.4',
          ref: 'J.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿El caso ya fue presentado ante algún organismo internacional? ¿Cuenta con medidas cautelares o provisionales?',
            en: 'Has the case already been submitted to an international body? Does it have precautionary or provisional measures?',
          },
        },
      ],
    },
    {
      id: 'K',
      title: { es: 'Daños, impactos y expectativas de reparación', en: 'Harm, impact and expectations of reparation' },
      questions: [
        {
          id: 'general.K.1',
          ref: 'K.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pérdidas materiales sufrió (ingresos, empleo, bienes, gastos)?',
            en: 'What material losses did you suffer (income, employment, property, expenses)?',
          },
        },
        {
          id: 'general.K.2',
          ref: 'K.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Cómo afectaron los hechos su salud física y emocional, su familia, sus estudios, su comunidad o sus planes de vida?',
            en: 'How did the events affect your physical and emotional health, your family, your studies, your community or your life plans?',
          },
        },
        {
          id: 'general.K.3',
          ref: 'K.3',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si algún día hubiera justicia, ¿qué sería lo más importante para usted?',
            en: 'If there were justice one day, what would matter most to you?',
          },
          choices: [
            ch('restitution', 'Recuperar lo perdido', 'Getting back what was lost'),
            ch('compensation', 'Compensación económica', 'Financial compensation'),
            ch('rehabilitation', 'Atención médica y psicológica', 'Medical and psychological care'),
            ch('public_truth', 'Reconocimiento público de la verdad', 'Public acknowledgment of the truth'),
            ch('sanction', 'Sanción a los responsables', 'Punishment of those responsible'),
            ch('non_repetition', 'Que no vuelva a ocurrir', 'That it never happens again'),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
      ],
    },
    {
      id: 'L',
      title: { es: 'Cierre de la entrevista', en: 'Closing' },
      respondentTitle: { es: 'Para terminar', en: 'Before you finish' },
      questions: [
        {
          id: 'general.L.1',
          ref: 'L.1',
          input: 'longText',
          prompt: { es: '¿Hay algo más que quiera agregar?', en: 'Is there anything else you would like to add?' },
        },
        {
          id: 'general.L.2',
          ref: 'L.2',
          input: 'longText',
          prompt: {
            es: '¿Cómo se siente ahora, después de contar lo ocurrido?',
            en: 'How do you feel now, after sharing what happened?',
          },
        },
        {
          id: 'general.L.3',
          ref: 'L.3',
          input: 'multi',
          prompt: {
            es: '¿Necesita ahora alguno de estos apoyos?',
            en: 'Do you need any of these kinds of support right now?',
          },
          choices: [
            ch('medical', 'Atención médica', 'Medical care'),
            ch('psychological', 'Apoyo psicológico', 'Psychological support'),
            ch('legal', 'Asesoría jurídica', 'Legal advice'),
            ch('protection', 'Protección', 'Protection'),
            ch('immigration', 'Trámites migratorios', 'Immigration procedures'),
            ch('humanitarian', 'Ayuda humanitaria', 'Humanitarian aid'),
            ch('none', 'Ninguna', 'None', { exclusive: true }),
          ],
        },
      ],
    },
    {
      id: 'M',
      title: { es: 'Observaciones de la persona entrevistadora', en: 'Interviewer observations' },
      audience: 'staff',
      intro: {
        es: 'Registre solo hechos observados, sin conclusiones sobre la veracidad del relato.',
        en: 'Record only observed facts, with no conclusions about the truthfulness of the account.',
      },
      questions: [
        {
          id: 'general.M.estado_emocional',
          ref: 'M.estado_emocional',
          input: 'longText',
          prompt: { es: 'Estado emocional observado', en: 'Observed emotional state' },
        },
        {
          id: 'general.M.vacios',
          ref: 'M.vacios',
          input: 'longText',
          prompt: {
            es: 'Vacíos o variaciones del relato que conviene aclarar',
            en: 'Gaps or variations in the account that should be clarified',
          },
        },
        {
          id: 'general.M.verificacion',
          ref: 'M.verificacion',
          input: 'longText',
          prompt: {
            es: 'Elementos que requieren verificación con otras fuentes',
            en: 'Elements that require verification with other sources',
          },
        },
        {
          id: 'general.M.mecanismos',
          ref: 'M.mecanismos',
          input: 'longText',
          prompt: { es: 'Mecanismos que podrían ser pertinentes', en: 'Mechanisms that may be relevant' },
        },
        {
          id: 'general.M.seguimiento',
          ref: 'M.seguimiento',
          input: 'longText',
          prompt: { es: 'Seguimiento pendiente y responsable', en: 'Pending follow-up and person responsible' },
        },
      ],
    },
  ],
  standardsMap: [
    {
      sections: ['C'],
      standard: 'Manual de monitoreo de la OACNUDH',
      use: { es: 'Valoración de la fuente', en: 'Assessment of the source' },
    },
    {
      sections: ['D', 'E'],
      standard: 'Metodología de eventos; tratados de derechos humanos',
      use: {
        es: 'Clasificación del hecho y del derecho afectado',
        en: 'Classification of the event and of the right affected',
      },
    },
    {
      sections: ['F', 'I'],
      standard: 'Metodología de eventos',
      use: { es: 'Registro de víctimas y responsables', en: 'Record of victims and perpetrators' },
    },
    {
      sections: ['G', 'H'],
      standard: 'GHREN; criterios de medidas cautelares',
      use: { es: 'Patrones y urgencia', en: 'Patterns and urgency' },
    },
  ],
  mechanisms: [
    {
      name: { es: 'Comisión Interamericana de Derechos Humanos', en: 'Inter-American Commission on Human Rights (IACHR)' },
      does: {
        es: 'Peticiones individuales, medidas cautelares, audiencias temáticas e informes.',
        en: 'Individual petitions, precautionary measures, thematic hearings and reports.',
      },
      notes: {
        es: 'Mantiene su competencia: Nicaragua denunció la Carta de la OEA, pero no la Convención Americana, cuyas obligaciones siguen vigentes.',
        en: 'It retains jurisdiction: Nicaragua denounced the OAS Charter but not the American Convention, whose obligations remain in force.',
      },
    },
    {
      name: { es: 'Comité de Derechos Humanos (ONU)', en: 'UN Human Rights Committee' },
      does: {
        es: 'Comunicaciones individuales por violaciones del Pacto Internacional de Derechos Civiles y Políticos.',
        en: 'Individual communications on violations of the International Covenant on Civil and Political Rights.',
      },
      notes: {
        es: 'Nicaragua es parte del Primer Protocolo Facultativo desde 1980. Exige agotar recursos internos o justificar su ineficacia y no examina asuntos pendientes ante otra instancia internacional.',
        en: 'Nicaragua has been party to the First Optional Protocol since 1980. Domestic remedies must be exhausted or shown to be ineffective, and it does not examine matters pending before another international body.',
      },
    },
    {
      name: { es: 'Procedimientos especiales de la ONU', en: 'UN Special Procedures' },
      does: {
        es: 'Comunicaciones y llamamientos urgentes según el tema.',
        en: 'Communications and urgent appeals by theme.',
      },
      notes: {
        es: 'No dependen de la ratificación de un tratado específico.',
        en: 'They do not depend on ratification of a specific treaty.',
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
        es: 'Recibe testimonios para sus informes; útil para la rendición de cuentas futura.',
        en: 'Receives testimonies for its reports; useful for future accountability.',
      },
    },
  ],
  glossary: [
    {
      term: { es: 'Violación de derechos humanos', en: 'Human rights violation' },
      definition: {
        es: 'Acción u omisión del Estado, o de terceros con su apoyo o tolerancia, que afecta derechos reconocidos en tratados.',
        en: 'An act or omission by the State, or by others with its support or tolerance, that affects rights recognized in treaties.',
      },
    },
    {
      term: { es: 'Patrón', en: 'Pattern' },
      definition: {
        es: 'Repetición de hechos similares que muestra que no son casos aislados.',
        en: 'Repetition of similar events showing they are not isolated cases.',
      },
    },
    {
      term: { es: 'Corroboración', en: 'Corroboration' },
      definition: {
        es: 'Confirmar un hecho con fuentes distintas e independientes.',
        en: 'Confirming an event with different, independent sources.',
      },
    },
    {
      term: { es: 'Medidas cautelares', en: 'Precautionary measures' },
      definition: {
        es: 'Órdenes urgentes de la CIDH para proteger a una persona en riesgo grave.',
        en: 'Urgent orders from the IACHR to protect a person at serious risk.',
      },
    },
  ],
} satisfies Instrument;
