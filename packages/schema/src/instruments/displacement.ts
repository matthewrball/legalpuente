import type { Instrument } from '../instrument';
import { COMMON_CONSENT, YES_NO_UNKNOWN } from './common';

export const displacementInstrument = {
  id: 'displacement',
  version: '2026-12-03',
  title: {
    es: 'Desplazamiento forzado, exilio, destierro y represión transnacional',
    en: 'Forced displacement, exile, banishment and transnational repression',
  },
  summary: {
    es: 'Para quienes tuvieron que salir de su comunidad o de Nicaragua, fueron desterrados, perdieron la nacionalidad o sufren represalias estando fuera.',
    en: 'For people who had to leave their community or Nicaragua, were banished, lost their nationality, or face reprisals while abroad.',
  },
  source: {
    file: 'PDF2- Cuestionario de Desplazamiento forzado.pdf',
  },
  standards: [
    'Principios Rectores de los Desplazamientos Internos',
    'Convención de 1951 y Protocolo de 1967',
    'Declaración de Cartagena',
    'Principios Interamericanos (CIDH, Res. 04/19)',
    'Convenciones sobre apatridia',
    'Principios Pinheiro',
    'Convención Americana (arts. 20 y 22)',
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
        es: 'Envío a mecanismos de la ONU (Grupo de Expertos sobre Nicaragua, relatorías sobre migrantes, apatridia o defensores)',
        en: 'Submission to UN mechanisms (Group of Experts on Nicaragua, special rapporteurs on migrants, statelessness or human rights defenders)',
      },
    },
    {
      id: 'unhcr',
      label: {
        es: 'Compartir información con ACNUR para fines de protección',
        en: 'Share information with UNHCR for protection purposes',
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
          id: 'displacement.A.codigo',
          ref: 'A.codigo',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Código del testimonio', en: 'Testimony code' },
        },
        {
          id: 'displacement.A.alias_entrevistador',
          ref: 'A.alias_entrevistador',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Alias de la persona entrevistadora', en: "Interviewer's alias" },
        },
        {
          id: 'displacement.A.fecha_duracion',
          ref: 'A.fecha_duracion',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Fecha(s) y duración', en: 'Date(s) and duration' },
        },
        {
          id: 'displacement.A.modalidad',
          ref: 'A.modalidad',
          input: 'single',
          audience: 'staff',
          prompt: { es: 'Modalidad', en: 'Interview format' },
          choices: [
            { value: 'in_person', label: { es: 'Presencial', en: 'In person' } },
            { value: 'secure_video', label: { es: 'Videollamada segura', en: 'Secure video call' } },
            { value: 'phone', label: { es: 'Llamada', en: 'Phone call' } },
          ],
        },
        {
          id: 'displacement.A.lugar',
          ref: 'A.lugar',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'País y lugar general de la entrevista', en: 'Country and general location of the interview' },
        },
        {
          id: 'displacement.A.interprete',
          ref: 'A.interprete',
          input: 'single',
          audience: 'staff',
          prompt: { es: 'Idioma / intérprete', en: 'Language / interpreter' },
          choices: [
            { value: 'no', label: { es: 'No', en: 'No' } },
            { value: 'yes', label: { es: 'Sí — alias', en: 'Yes — alias' }, specify: true },
          ],
        },
        {
          id: 'displacement.A.relacion',
          ref: 'A.relacion',
          input: 'single',
          prompt: {
            es: '¿Cuál es su relación con los hechos que va a contar?',
            en: 'What is your relationship to the events you are going to describe?',
          },
          choices: [
            { value: 'directly_affected', label: { es: 'Persona afectada directa', en: 'Directly affected person' } },
            { value: 'family_member', label: { es: 'Familiar', en: 'Family member' } },
            { value: 'witness', label: { es: 'Testigo', en: 'Witness' } },
            { value: 'community_member', label: { es: 'Miembro de la comunidad', en: 'Community member' } },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'displacement.A.testimonio_previo',
          ref: 'A.testimonio_previo',
          input: 'single',
          prompt: {
            es: '¿Ha dado testimonio a otras organizaciones o mecanismos?',
            en: 'Have you given testimony to other organizations or mechanisms?',
          },
          choices: [
            { value: 'no', label: { es: 'No', en: 'No' } },
            { value: 'yes', label: { es: 'Sí — ¿cuáles?', en: 'Yes — which ones?' }, specify: true },
          ],
        },
      ],
    },
    {
      id: 'B',
      title: { es: 'Perfil de la persona entrevistada', en: 'Your profile' },
      respondentTitle: { es: 'Sobre usted', en: 'About you' },
      intro: {
        es: 'No escriba aquí su nombre ni sus datos de contacto; esos datos se guardan aparte.',
        en: 'Do not write your name or contact details here; those are stored separately.',
      },
      questions: [
        {
          id: 'displacement.B.1',
          ref: 'B.1',
          input: 'shortText',
          tags: ['sensitive'],
          prompt: {
            es: 'Su edad, sexo y, si desea indicarlo, su identidad de género.',
            en: 'Your age, sex and, if you wish to say, your gender identity.',
          },
        },
        {
          id: 'displacement.B.2',
          ref: 'B.2',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿Se identifica como parte de un pueblo indígena o afrodescendiente? ¿Cuál? ¿Qué idioma habla en casa?',
            en: 'Do you identify as part of an Indigenous or Afro-descendant people? Which one? What language do you speak at home?',
          },
        },
        {
          id: 'displacement.B.3',
          ref: 'B.3',
          input: 'shortText',
          prompt: {
            es: '¿De qué departamento o región es usted y dónde vivía cuando ocurrieron los hechos? (Sin dirección exacta.)',
            en: 'Which department or region are you from, and where were you living when the events happened? (No exact address.)',
          },
        },
        {
          id: 'displacement.B.4',
          ref: 'B.4',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su ocupación y nivel de estudios cuando ocurrieron los hechos?',
            en: 'What was your occupation and level of education when the events happened?',
          },
        },
        {
          id: 'displacement.B.5',
          ref: 'B.5',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Cumplía alguno de estos roles?', en: 'Did you have any of these roles?' },
          choices: [
            { value: 'faith_leader', label: { es: 'Líder o miembro activo de una comunidad de fe', en: 'Leader or active member of a faith community' } },
            { value: 'hr_defender', label: { es: 'Defensor(a) de derechos humanos', en: 'Human rights defender' } },
            { value: 'journalist', label: { es: 'Periodista', en: 'Journalist' } },
            { value: 'student', label: { es: 'Estudiante', en: 'Student' } },
            { value: 'political_activist', label: { es: 'Activista u opositor(a) político(a)', en: 'Activist or political opponent' } },
            { value: 'community_leader', label: { es: 'Líder comunitario(a), indígena o campesino(a)', en: 'Community, Indigenous or peasant leader' } },
            { value: 'banished_denationalized', label: { es: 'Persona desterrada o desnacionalizada', en: 'Banished person or person deprived of nationality' } },
            { value: 'relative_of_prisoner_exile', label: { es: 'Familiar de persona presa o exiliada', en: 'Relative of a prisoner or exile' } },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'displacement.B.6',
          ref: 'B.6',
          input: 'longText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Tiene alguna discapacidad, enfermedad o condición que deba considerarse?',
            en: 'Do you have any disability, illness or condition that should be taken into account?',
          },
        },
        {
          id: 'displacement.B.7',
          ref: 'B.7',
          input: 'shortText',
          prompt: {
            es: 'Si está fuera de Nicaragua, ¿en qué país vive ahora y cuál es su situación migratoria?',
            en: 'If you are outside Nicaragua, what country do you live in now and what is your immigration status?',
          },
        },
      ],
    },
    {
      id: 'C',
      title: { es: 'Situación previa al desplazamiento', en: 'Situation before displacement' },
      questions: [
        {
          id: 'displacement.C.1',
          ref: 'C.1',
          input: 'longText',
          prompt: {
            es: 'Cuéntenos cómo era su vida antes de salir de su comunidad o del país.',
            en: 'Tell us what your life was like before you left your community or the country.',
          },
        },
        {
          id: 'displacement.C.2',
          ref: 'C.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué situaciones de riesgo enfrentaba (amenazas, vigilancia, citaciones, detenciones, agresiones, procesos judiciales)? Indique fechas aproximadas.',
            en: 'What risks did you face (threats, surveillance, summonses, detentions, attacks, court proceedings)? Give approximate dates.',
          },
        },
        {
          id: 'displacement.C.3',
          ref: 'C.3',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Con qué motivo relaciona usted esos hechos?',
            en: 'What do you think those events were connected to?',
          },
          help: {
            es: 'Esto ayuda a mostrar por qué usted necesita protección internacional como persona refugiada.',
            en: 'This helps show why you need international protection as a refugee.',
          },
          choices: [
            { value: 'political_opinion', label: { es: 'Opinión política o activismo', en: 'Political opinion or activism' } },
            { value: 'religion', label: { es: 'Religión o actividad pastoral', en: 'Religion or pastoral work' } },
            { value: 'indigenous_afro', label: { es: 'Pertenencia a un pueblo indígena o afrodescendiente', en: 'Belonging to an Indigenous or Afro-descendant people' } },
            { value: 'journalism', label: { es: 'Periodismo', en: 'Journalism' } },
            { value: 'hr_defense', label: { es: 'Defensa de derechos humanos', en: 'Defending human rights' } },
            { value: 'family_link', label: { es: 'Vínculo familiar con persona perseguida', en: 'Family tie to a persecuted person' } },
            { value: 'sogi', label: { es: 'Orientación sexual o identidad de género', en: 'Sexual orientation or gender identity' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
      ],
    },
    {
      id: 'D',
      title: { es: 'Hechos que obligaron a salir', en: 'Events that forced you to leave' },
      questions: [
        {
          id: 'displacement.D.1',
          ref: 'D.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Describa el hecho o los hechos que le hicieron decidir salir. ¿Qué pensó que ocurriría si se quedaba?',
            en: 'Describe the event or events that made you decide to leave. What did you think would happen if you stayed?',
          },
        },
        {
          id: 'displacement.D.2',
          ref: 'D.2',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Salió por decisión propia ante el riesgo, fue expulsado(a), desterrado(a) o le impidieron regresar?',
            en: 'Did you leave on your own because of the danger, were you expelled or banished, or were you prevented from returning?',
          },
          choices: [
            { value: 'forced_by_risk', label: { es: 'Salida forzada por el riesgo', en: 'Forced to leave by the danger' } },
            { value: 'banishment', label: { es: 'Destierro o expulsión', en: 'Banishment or expulsion' } },
            { value: 'entry_ban', label: { es: 'Prohibición de ingreso estando fuera', en: 'Barred from entering while abroad' } },
            { value: 'internal', label: { es: 'Desplazamiento interno dentro de Nicaragua', en: 'Internal displacement within Nicaragua' } },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'displacement.D.3',
          ref: 'D.3',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿En qué fecha salió y hacia dónde?',
            en: 'When did you leave, and where did you go?',
          },
        },
        {
          id: 'displacement.D.4',
          ref: 'D.4',
          input: 'longText',
          prompt: {
            es: '¿Salió con otros miembros de su familia? ¿Quiénes quedaron en Nicaragua?',
            en: 'Did you leave with other family members? Who stayed in Nicaragua?',
          },
          help: {
            es: 'Puede describirlos por su relación con usted (por ejemplo, «mi madre») sin dar nombres.',
            en: 'You can describe them by their relationship to you (for example, "my mother") without giving names.',
          },
        },
      ],
    },
    {
      id: 'E',
      title: { es: 'Salida y tránsito', en: 'Departure and transit' },
      questions: [
        {
          id: 'displacement.E.1',
          ref: 'E.1',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Salió por un puesto fronterizo oficial o de forma irregular?',
            en: 'Did you leave through an official border crossing or irregularly?',
          },
          help: {
            es: 'No indique rutas ni nombres de personas que le ayudaron: eso podría ponerlas en riesgo.',
            en: 'Do not include routes or names of people who helped you: that could put them at risk.',
          },
          choices: [
            { value: 'official', label: { es: 'Puesto oficial', en: 'Official crossing' } },
            { value: 'irregular', label: { es: 'De forma irregular', en: 'Irregularly' } },
          ],
        },
        {
          id: 'displacement.E.2',
          ref: 'E.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Le retuvieron documentos, le negaron la salida o le interrogaron en migración?',
            en: 'Were your documents withheld, were you denied exit, or were you questioned by immigration?',
          },
        },
        {
          id: 'displacement.E.3',
          ref: 'E.3',
          input: 'longText',
          tags: ['legal', 'sensitive'],
          prompt: {
            es: '¿Sufrió extorsión, robo, violencia o abusos durante el tránsito?',
            en: 'Did you suffer extortion, robbery, violence or abuse while in transit?',
          },
        },
      ],
    },
    {
      id: 'F',
      title: { es: 'Nacionalidad, documentos e ingreso al país', en: 'Nationality, documents and entry to the country' },
      questions: [
        {
          id: 'displacement.F.1',
          ref: 'F.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Le despojaron de la nacionalidad? ¿Cómo se enteró (sentencia, publicación, lista, al intentar un trámite)?',
            en: 'Were you deprived of your nationality? How did you find out (court ruling, publication, list, when trying to do some paperwork)?',
          },
        },
        {
          id: 'displacement.F.2',
          ref: 'F.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Le negaron pasaporte, partida de nacimiento, cédula u otros documentos? ¿Eliminaron sus registros civiles, títulos o propiedades?',
            en: 'Were you denied a passport, birth certificate, ID card or other documents? Were your civil records, degrees or property records erased?',
          },
        },
        {
          id: 'displacement.F.3',
          ref: 'F.3',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Le han impedido ingresar a Nicaragua o le advirtieron que no podría regresar?',
            en: 'Have you been prevented from entering Nicaragua, or warned that you could not return?',
          },
          choices: [...YES_NO_UNKNOWN],
        },
        {
          id: 'displacement.F.4',
          ref: 'F.4',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Cuenta hoy con alguna nacionalidad y documento de identidad válido?',
            en: 'Do you currently have any nationality and a valid identity document?',
          },
          choices: [
            { value: 'yes', label: { es: 'Sí', en: 'Yes' } },
            { value: 'no', label: { es: 'No (apatridia de hecho)', en: 'No (de facto statelessness)' } },
            { value: 'pending', label: { es: 'En trámite', en: 'In process' } },
            { value: 'unknown', label: { es: 'No sabe', en: "Don't know" } },
          ],
        },
      ],
    },
    {
      id: 'G',
      title: { es: 'Situación en el país de acogida', en: 'Situation in the host country' },
      questions: [
        {
          id: 'displacement.G.1',
          ref: 'G.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Solicitó refugio, asilo u otra forma de protección? ¿En qué fecha y cuál es su situación actual?',
            en: 'Did you apply for refugee status, asylum or another form of protection? When, and what is your current status?',
          },
        },
        {
          id: 'displacement.G.2',
          ref: 'G.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Cuánto tiempo lleva esperando una resolución? ¿Tiene permiso de trabajo y documento vigente?',
            en: 'How long have you been waiting for a decision? Do you have a work permit and a valid document?',
          },
        },
        {
          id: 'displacement.G.3',
          ref: 'G.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Ha enfrentado obstáculos para acceder a trabajo, salud, educación, vivienda o servicios bancarios?',
            en: 'Have you faced obstacles in accessing work, health care, education, housing or banking services?',
          },
        },
        {
          id: 'displacement.G.4',
          ref: 'G.4',
          input: 'longText',
          tags: ['legal'],
          prompt: { es: '¿Ha sufrido discriminación o xenofobia?', en: 'Have you experienced discrimination or xenophobia?' },
        },
      ],
    },
    {
      id: 'H',
      title: {
        es: 'Represión transnacional y represalias contra familiares',
        en: 'Transnational repression and reprisals against relatives',
      },
      questions: [
        {
          id: 'displacement.H.1',
          ref: 'H.1',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Desde que salió, ¿ha sufrido alguna de estas situaciones?',
            en: 'Since you left, have you experienced any of these situations?',
          },
          choices: [
            { value: 'surveillance', label: { es: 'Vigilancia o seguimiento en el país de acogida', en: 'Surveillance or being followed in the host country' } },
            { value: 'online_phone_threats', label: { es: 'Amenazas por redes o teléfono', en: 'Threats via social media or phone' } },
            { value: 'physical_attacks', label: { es: 'Agresiones físicas', en: 'Physical attacks' } },
            { value: 'smear_campaigns', label: { es: 'Campañas de difamación', en: 'Smear campaigns' } },
            { value: 'document_cancellation', label: { es: 'Cancelación de documentos o registros', en: 'Cancellation of documents or records' } },
            { value: 'property_confiscation', label: { es: 'Confiscación de bienes en Nicaragua', en: 'Confiscation of property in Nicaragua' } },
            { value: 'trial_in_absentia', label: { es: 'Procesos penales en ausencia', en: 'Criminal proceedings in absentia' } },
            { value: 'pressure_on_relatives', label: { es: 'Presión sobre familiares', en: 'Pressure on relatives' } },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'displacement.H.2',
          ref: 'H.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Describa los hechos y quiénes cree que están detrás.',
            en: 'Describe what happened and who you believe is behind it.',
          },
        },
        {
          id: 'displacement.H.3',
          ref: 'H.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Sus familiares en Nicaragua han sido citados, detenidos, despedidos, amenazados o vigilados por su causa?',
            en: 'Have your relatives in Nicaragua been summoned, detained, fired, threatened or watched because of you?',
          },
        },
      ],
    },
    {
      id: 'I',
      title: { es: 'Bienes y patrimonio dejados en Nicaragua', en: 'Property and assets left in Nicaragua' },
      questions: [
        {
          id: 'displacement.I.1',
          ref: 'I.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué bienes dejó (vivienda, tierras, negocio, vehículos, cuentas, pensión)? ¿Quién los ocupa o administra hoy?',
            en: 'What property did you leave behind (home, land, business, vehicles, accounts, pension)? Who occupies or manages it today?',
          },
          help: {
            es: 'Las personas desplazadas tienen derecho a que se proteja y se les devuelva lo que dejaron. Si sus bienes fueron confiscados, también puede llenar el formulario sobre confiscaciones.',
            en: 'Displaced people have the right to have what they left behind protected and returned. If your property was confiscated, you can also fill out the confiscation form.',
          },
        },
        {
          id: 'displacement.I.2',
          ref: 'I.2',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Tiene documentos que acrediten la propiedad?',
            en: 'Do you have documents that prove ownership?',
          },
          choices: [...YES_NO_UNKNOWN],
        },
      ],
    },
    {
      id: 'J',
      title: { es: 'Soluciones duraderas y retorno', en: 'Durable solutions and return' },
      questions: [
        {
          id: 'displacement.J.1',
          ref: 'J.1',
          input: 'longText',
          prompt: {
            es: '¿Desea regresar a Nicaragua? ¿Qué condiciones necesitaría para hacerlo de forma segura y digna?',
            en: 'Do you wish to return to Nicaragua? What conditions would you need to do so safely and with dignity?',
          },
        },
        {
          id: 'displacement.J.2',
          ref: 'J.2',
          input: 'longText',
          prompt: {
            es: '¿Qué necesidades de protección tiene hoy usted o su familia?',
            en: 'What protection needs do you or your family have today?',
          },
        },
      ],
    },
    {
      id: 'K',
      title: { es: 'Caracterización de los presuntos responsables', en: 'Alleged perpetrators' },
      intro: {
        es: 'Indique si lo que cuenta lo vio o escuchó usted directamente o si lo supo por otras personas.',
        en: 'Say whether you saw or heard this yourself or learned it from other people.',
      },
      questions: [
        {
          id: 'displacement.K.responsables',
          ref: 'K.responsables',
          input: 'table',
          prompt: {
            es: '¿Quiénes cree que son responsables de lo ocurrido?',
            en: 'Who do you believe is responsible for what happened?',
          },
          rowNoun: { es: 'presunto responsable', en: 'alleged perpetrator' },
          columns: [
            { id: 'name', label: { es: 'Nombre, apodo, cargo o razón social', en: 'Name, nickname, position or company name' }, input: 'text' },
            { id: 'institution', label: { es: 'Institución, empresa o grupo', en: 'Institution, company or group' }, input: 'text' },
            { id: 'features', label: { es: 'Rasgos o señas de identificación', en: 'Identifying features or marks' }, input: 'text' },
            {
              id: 'role',
              label: { es: 'Rol', en: 'Role' },
              input: 'choice',
              choices: [
                { value: 'ordered', label: { es: 'Ordenó', en: 'Ordered' } },
                { value: 'carried_out', label: { es: 'Ejecutó', en: 'Carried out' } },
                { value: 'authorized', label: { es: 'Autorizó', en: 'Authorized' } },
                { value: 'tolerated', label: { es: 'Toleró', en: 'Tolerated' } },
                { value: 'benefited', label: { es: 'Se benefició', en: 'Benefited' } },
              ],
            },
            {
              id: 'source',
              label: { es: 'Fuente del conocimiento', en: 'How you know' },
              input: 'choice',
              choices: [
                { value: 'direct', label: { es: 'Lo vi o escuché directamente', en: 'I saw or heard it directly' } },
                { value: 'third_party', label: { es: 'Lo supe por otras personas', en: 'I learned it from others' } },
              ],
            },
          ],
        },
        {
          id: 'displacement.K.1',
          ref: 'K.1',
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
      id: 'L',
      title: { es: 'Pruebas, testigos y recursos internos', en: 'Evidence, witnesses and domestic remedies' },
      questions: [
        {
          id: 'displacement.L.1',
          ref: 'L.1',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pruebas o documentos existen?',
            en: 'What evidence or documents exist?',
          },
          choices: [
            { value: 'official_documents', label: { es: 'Documentos oficiales o judiciales', en: 'Official or court documents' } },
            { value: 'photos_videos', label: { es: 'Fotografías o videos', en: 'Photos or videos' } },
            { value: 'messages', label: { es: 'Mensajes o comunicaciones', en: 'Messages or communications' } },
            { value: 'medical_records', label: { es: 'Constancias médicas', en: 'Medical records' } },
            { value: 'media_posts', label: { es: 'Publicaciones en medios o redes', en: 'Media or social media posts' } },
            { value: 'witnesses', label: { es: 'Testigos', en: 'Witnesses' } },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
          ],
        },
        {
          id: 'displacement.L.2',
          ref: 'L.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay testigos que podrían declarar? Indique solo su relación con usted.',
            en: 'Are there witnesses who could give a statement? Only say their relationship to you.',
          },
        },
        {
          id: 'displacement.L.3',
          ref: 'L.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Se denunció ante alguna autoridad en Nicaragua? ¿Qué resultado tuvo?',
            en: 'Was it reported to any authority in Nicaragua? What was the outcome?',
          },
          help: {
            es: 'Esto ayuda a explicar ante organismos internacionales por qué no se pudo acudir a la justicia en Nicaragua.',
            en: 'This helps explain to international bodies why it was not possible to seek justice in Nicaragua.',
          },
        },
        {
          id: 'displacement.L.3_impedimento',
          ref: 'L.3_impedimento',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si no se denunció, ¿qué lo impidió?',
            en: 'If it was not reported, what prevented it?',
          },
          choices: [
            { value: 'fear_of_reprisals', label: { es: 'Miedo a represalias', en: 'Fear of reprisals' } },
            { value: 'distrust_institutions', label: { es: 'Desconfianza en las instituciones', en: 'Distrust of the institutions' } },
            { value: 'threatened_not_to_report', label: { es: 'Amenazas para no denunciar', en: 'Threats not to report' } },
            { value: 'outside_country', label: { es: 'Estaba fuera del país', en: 'I was outside the country' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'displacement.L.4',
          ref: 'L.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿El caso ya fue presentado ante algún organismo internacional? ¿Cuenta con medidas cautelares o provisionales?',
            en: 'Has the case already been submitted to an international body? Do you have precautionary or provisional measures?',
          },
        },
      ],
    },
    {
      id: 'M',
      title: { es: 'Daños, impactos y expectativas de reparación', en: 'Harm, impacts and expectations of reparation' },
      questions: [
        {
          id: 'displacement.M.1',
          ref: 'M.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pérdidas materiales sufrió (ingresos, empleo, bienes, gastos)?',
            en: 'What material losses did you suffer (income, employment, property, expenses)?',
          },
        },
        {
          id: 'displacement.M.2',
          ref: 'M.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Cómo afectaron los hechos su salud física y emocional, su familia, sus estudios, su comunidad o sus planes de vida?',
            en: 'How did the events affect your physical and emotional health, your family, your studies, your community or your life plans?',
          },
        },
        {
          id: 'displacement.M.3',
          ref: 'M.3',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si algún día hubiera justicia, ¿qué sería lo más importante para usted?',
            en: 'If there were justice one day, what would matter most to you?',
          },
          choices: [
            { value: 'restitution', label: { es: 'Recuperar lo perdido', en: 'Getting back what was lost' } },
            { value: 'compensation', label: { es: 'Compensación económica', en: 'Financial compensation' } },
            { value: 'rehabilitation', label: { es: 'Atención médica y psicológica', en: 'Medical and psychological care' } },
            { value: 'public_truth', label: { es: 'Reconocimiento público de la verdad', en: 'Public acknowledgment of the truth' } },
            { value: 'punishment', label: { es: 'Sanción a los responsables', en: 'Punishment of those responsible' } },
            { value: 'non_repetition', label: { es: 'Que no vuelva a ocurrir', en: 'That it never happens again' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
      ],
    },
    {
      id: 'N',
      title: { es: 'Cierre de la entrevista', en: 'Closing' },
      respondentTitle: { es: 'Para terminar', en: 'Before you finish' },
      questions: [
        {
          id: 'displacement.N.1',
          ref: 'N.1',
          input: 'longText',
          prompt: { es: '¿Hay algo más que quiera agregar?', en: 'Is there anything else you would like to add?' },
        },
        {
          id: 'displacement.N.2',
          ref: 'N.2',
          input: 'longText',
          prompt: { es: '¿Cómo se siente ahora, después de contar lo ocurrido?', en: 'How do you feel now, after sharing what happened?' },
        },
        {
          id: 'displacement.N.3',
          ref: 'N.3',
          input: 'multi',
          prompt: {
            es: '¿Necesita ahora alguno de estos apoyos?',
            en: 'Do you need any of these kinds of support right now?',
          },
          choices: [
            { value: 'medical', label: { es: 'Atención médica', en: 'Medical care' } },
            { value: 'psychological', label: { es: 'Apoyo psicológico', en: 'Psychological support' } },
            { value: 'legal', label: { es: 'Asesoría jurídica', en: 'Legal advice' } },
            { value: 'protection', label: { es: 'Protección', en: 'Protection' } },
            { value: 'immigration', label: { es: 'Trámites migratorios', en: 'Immigration procedures' } },
            { value: 'humanitarian', label: { es: 'Ayuda humanitaria', en: 'Humanitarian aid' } },
            { value: 'none', label: { es: 'Ninguna', en: 'None' }, exclusive: true },
          ],
        },
      ],
    },
    {
      id: 'O',
      title: { es: 'Observaciones de la persona entrevistadora', en: "Interviewer's observations" },
      audience: 'staff',
      intro: {
        es: 'Registre solo hechos observados, sin conclusiones sobre la veracidad del relato.',
        en: 'Record only observed facts, without conclusions about the truthfulness of the account.',
      },
      questions: [
        {
          id: 'displacement.O.estado_emocional',
          ref: 'O.estado_emocional',
          input: 'longText',
          prompt: { es: 'Estado emocional observado', en: 'Observed emotional state' },
        },
        {
          id: 'displacement.O.vacios',
          ref: 'O.vacios',
          input: 'longText',
          prompt: { es: 'Vacíos o variaciones del relato que conviene aclarar', en: 'Gaps or variations in the account to clarify' },
        },
        {
          id: 'displacement.O.verificacion',
          ref: 'O.verificacion',
          input: 'longText',
          prompt: { es: 'Elementos que requieren verificación con otras fuentes', en: 'Elements requiring verification with other sources' },
        },
        {
          id: 'displacement.O.mecanismos',
          ref: 'O.mecanismos',
          input: 'longText',
          prompt: { es: 'Mecanismos que podrían ser pertinentes', en: 'Mechanisms that may be relevant' },
        },
        {
          id: 'displacement.O.seguimiento',
          ref: 'O.seguimiento',
          input: 'longText',
          prompt: { es: 'Seguimiento pendiente y responsable', en: 'Pending follow-up and person responsible' },
        },
      ],
    },
  ],
  standardsMap: [
    {
      sections: ['C', 'D'],
      standard: 'Convención de 1951; Declaración de Cartagena; Principios Rectores',
      use: { es: 'Causas del desplazamiento y necesidad de protección', en: 'Causes of displacement and need for protection' },
    },
    {
      sections: ['E', 'F'],
      standard: 'Convención Americana arts. 20 y 22; PIDCP art. 12; Convenciones sobre apatridia',
      use: { es: 'Salida, nacionalidad y derecho a regresar', en: 'Departure, nationality and the right to return' },
    },
    {
      sections: ['G'],
      standard: 'CIDH, Principios Interamericanos (Res. 04/19)',
      use: { es: 'Protección en el país de acogida', en: 'Protection in the host country' },
    },
    {
      sections: ['H'],
      standard: 'Informes del GHREN sobre represión transnacional',
      use: { es: 'Persecución fuera de Nicaragua', en: 'Persecution outside Nicaragua' },
    },
    {
      sections: ['I', 'J'],
      standard: 'Principios Pinheiro; Principios Rectores principio 21',
      use: { es: 'Patrimonio, restitución y retorno', en: 'Property, restitution and return' },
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
      name: { es: 'ACNUR', en: 'UNHCR' },
      does: {
        es: 'Protección internacional y apoyo a soluciones duraderas.',
        en: 'International protection and support for durable solutions.',
      },
      notes: {
        es: 'No es un mecanismo de denuncia, pero puede orientar casos de riesgo y apatridia.',
        en: 'It is not a complaint mechanism, but it can provide guidance in cases of risk and statelessness.',
      },
    },
    {
      name: {
        es: 'Relatorías de la ONU (derechos de los migrantes, defensores, libertad de expresión)',
        en: 'UN Special Rapporteurs (human rights of migrants, human rights defenders, freedom of expression)',
      },
      does: { es: 'Comunicaciones y llamamientos urgentes.', en: 'Communications and urgent appeals.' },
      notes: {
        es: 'Útiles en casos de represión transnacional o riesgo inminente.',
        en: 'Useful in cases of transnational repression or imminent risk.',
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
        en: 'Nicaragua has been a party to the First Optional Protocol since 1980. Domestic remedies must be exhausted or shown to be ineffective, and it does not examine matters pending before another international body.',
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
      term: { es: 'Desplazamiento forzado', en: 'Forced displacement' },
      definition: {
        es: 'Cuando una persona tiene que dejar su hogar para protegerse de la violencia, la persecución o violaciones de derechos humanos.',
        en: 'When a person has to leave their home to protect themselves from violence, persecution or human rights violations.',
      },
    },
    {
      term: { es: 'Persona refugiada', en: 'Refugee' },
      definition: {
        es: 'Quien huye de su país por temor fundado de persecución o porque su vida, seguridad o libertad están amenazadas por violaciones masivas de derechos humanos.',
        en: 'Someone who flees their country because of a well-founded fear of persecution, or because their life, safety or freedom is threatened by massive human rights violations.',
      },
    },
    {
      term: { es: 'No devolución', en: 'Non-refoulement' },
      definition: {
        es: 'Prohibición de enviar a una persona a un lugar donde corre peligro.',
        en: 'The prohibition on sending a person to a place where they would be in danger.',
      },
    },
    {
      term: { es: 'Apatridia', en: 'Statelessness' },
      definition: {
        es: 'Situación de una persona que ningún Estado reconoce como nacional.',
        en: 'The situation of a person whom no State recognizes as a national.',
      },
    },
    {
      term: { es: 'Represión transnacional', en: 'Transnational repression' },
      definition: {
        es: 'Actos de un Estado para vigilar, amenazar o castigar a personas que viven fuera de su territorio.',
        en: 'Acts by a State to watch, threaten or punish people living outside its territory.',
      },
    },
  ],
} satisfies Instrument;
