import type { Instrument } from '../instrument';
import { COMMON_CONSENT, YES_NO_UNKNOWN } from './common';

export const confiscationInstrument = {
  id: 'confiscation',
  version: '2026-12-03',
  title: {
    es: 'Confiscaciones y privación arbitraria de la propiedad',
    en: 'Confiscations and arbitrary deprivation of property',
  },
  summary: {
    es: 'Para quien perdió una vivienda, tierra, negocio, cuenta, pensión u otro bien que el Estado ocupó, confiscó o permitió que otros tomaran.',
    en: 'For anyone who lost a home, land, business, account, pension or other property that the State occupied, confiscated or allowed others to take.',
  },
  source: {
    file: 'PDF6- Cuestionario sobre Confiscación.pdf',
  },
  standards: [
    'Convención Americana sobre Derechos Humanos (arts. 8, 16, 21 y 25)',
    'Declaración Universal de Derechos Humanos (art. 17)',
    'Jurisprudencia de la Corte IDH sobre el art. 21',
    'Principios Pinheiro',
    'Principios Rectores de los Desplazamientos Internos (principio 21)',
    'Convenio 169 de la OIT',
    'Principios 60/147',
  ],
  consent: [
    COMMON_CONSENT.internalUse,
    COMMON_CONSENT.anonymousPublic,
    {
      id: 'iachr',
      label: {
        es: 'Envío a la Comisión Interamericana (petición por el art. 21 de la Convención Americana)',
        en: 'Submission to the Inter-American Commission on Human Rights (IACHR) (petition under Article 21 of the American Convention)',
      },
    },
    {
      id: 'un_mechanisms',
      label: {
        es: 'Envío a mecanismos de la ONU (Grupo de Expertos sobre Nicaragua, relatorías)',
        en: 'Submission to UN mechanisms (Group of Experts on Nicaragua, Special Rapporteurs)',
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
          id: 'confiscation.A.codigo',
          ref: 'A.codigo',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Código del testimonio', en: 'Testimony code' },
        },
        {
          id: 'confiscation.A.alias_entrevistador',
          ref: 'A.alias_entrevistador',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Alias de la persona entrevistadora', en: 'Interviewer alias' },
        },
        {
          id: 'confiscation.A.fecha_duracion',
          ref: 'A.fecha_duracion',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Fecha(s) y duración', en: 'Date(s) and duration' },
        },
        {
          id: 'confiscation.A.modalidad',
          ref: 'A.modalidad',
          input: 'single',
          audience: 'staff',
          prompt: { es: 'Modalidad', en: 'Format' },
          choices: [
            { value: 'in_person', label: { es: 'Presencial', en: 'In person' } },
            { value: 'secure_video', label: { es: 'Videollamada segura', en: 'Secure video call' } },
            { value: 'phone', label: { es: 'Llamada', en: 'Phone call' } },
          ],
        },
        {
          id: 'confiscation.A.lugar',
          ref: 'A.lugar',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'País y lugar general de la entrevista', en: 'Country and general location of the interview' },
        },
        {
          id: 'confiscation.A.interprete',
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
          id: 'confiscation.A.relacion',
          ref: 'A.relacion',
          input: 'single',
          prompt: {
            es: '¿Cuál es su relación con los hechos que va a contar?',
            en: 'What is your relationship to the events you are going to describe?',
          },
          choices: [
            { value: 'directly_affected', label: { es: 'Persona afectada directa', en: 'Directly affected person' } },
            { value: 'family', label: { es: 'Familiar', en: 'Family member' } },
            { value: 'witness', label: { es: 'Testigo', en: 'Witness' } },
            { value: 'community_member', label: { es: 'Miembro de la comunidad', en: 'Community member' } },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'confiscation.A.testimonio_previo',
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
      title: { es: 'Perfil de la persona entrevistada', en: 'Profile of the person interviewed' },
      respondentTitle: { es: 'Sobre usted', en: 'About you' },
      intro: {
        es: 'No escriba aquí su nombre ni sus datos de contacto; esos se piden aparte y se guardan por separado.',
        en: 'Do not write your name or contact details here; those are requested separately and stored apart.',
      },
      questions: [
        {
          id: 'confiscation.B.1',
          ref: 'B.1',
          input: 'shortText',
          tags: ['sensitive'],
          prompt: {
            es: 'Su edad, sexo y, si desea indicarlo, su identidad de género.',
            en: 'Your age, sex and, if you wish to say, your gender identity.',
          },
        },
        {
          id: 'confiscation.B.2',
          ref: 'B.2',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿Se identifica como parte de un pueblo indígena o afrodescendiente? ¿Cuál? ¿Qué idioma habla en casa?',
            en: 'Do you identify as part of an Indigenous or Afro-descendant people? Which one? What language do you speak at home?',
          },
        },
        {
          id: 'confiscation.B.3',
          ref: 'B.3',
          input: 'shortText',
          prompt: {
            es: '¿En qué departamento o región nació y en cuál vivía al momento de los hechos? (sin dirección exacta)',
            en: 'In which department or region were you born, and where were you living at the time of the events? (no exact address)',
          },
        },
        {
          id: 'confiscation.B.4',
          ref: 'B.4',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su ocupación y su nivel de estudios al momento de los hechos?',
            en: 'What was your occupation and level of education at the time of the events?',
          },
        },
        {
          id: 'confiscation.B.5',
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
            { value: 'business_owner', label: { es: 'Empresario(a) o productor(a)', en: 'Business owner or producer' } },
            { value: 'institution_representative', label: { es: 'Representante de ONG, universidad o medio de comunicación', en: 'Representative of an NGO, university or media outlet' } },
            { value: 'church_representative', label: { es: 'Representante de iglesia o comunidad religiosa', en: 'Representative of a church or religious community' } },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'confiscation.B.6',
          ref: 'B.6',
          input: 'longText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Tiene alguna discapacidad, enfermedad o condición que deba considerarse?',
            en: 'Do you have any disability, illness or condition that should be taken into account?',
          },
        },
        {
          id: 'confiscation.B.7',
          ref: 'B.7',
          input: 'shortText',
          prompt: {
            es: '¿En qué país vive ahora y, si está fuera de Nicaragua, cuál es su situación migratoria?',
            en: 'What country do you live in now and, if you are outside Nicaragua, what is your immigration status?',
          },
        },
      ],
    },
    {
      id: 'C',
      title: { es: 'Descripción del bien', en: 'Description of the property' },
      questions: [
        {
          id: 'confiscation.C.1',
          ref: 'C.1',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Qué tipo de bien era?', en: 'What type of property was it?' },
          choices: [
            { value: 'home', label: { es: 'Vivienda', en: 'Home' } },
            { value: 'land', label: { es: 'Terreno o finca', en: 'Land or farm' } },
            { value: 'business', label: { es: 'Empresa o negocio', en: 'Company or business' } },
            { value: 'vehicle', label: { es: 'Vehículo', en: 'Vehicle' } },
            { value: 'bank_accounts', label: { es: 'Cuentas bancarias o inversiones', en: 'Bank accounts or investments' } },
            { value: 'pension', label: { es: 'Pensión o prestación social', en: 'Pension or social benefit' } },
            { value: 'ngo_assets', label: { es: 'Bienes de una ONG o fundación', en: 'Assets of an NGO or foundation' } },
            { value: 'religious_property', label: { es: 'Templo o bienes religiosos', en: 'Place of worship or religious property' } },
            { value: 'media_outlet', label: { es: 'Medio de comunicación', en: 'Media outlet' } },
            { value: 'educational_institution', label: { es: 'Universidad o centro educativo', en: 'University or educational institution' } },
            { value: 'communal_land', label: { es: 'Tierras comunales', en: 'Communal lands' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'confiscation.C.titular',
          ref: 'C.titular',
          input: 'single',
          prompt: { es: '¿A quién pertenecía el bien?', en: 'Who owned the property?' },
          choices: [
            { value: 'individual', label: { es: 'Persona', en: 'An individual' } },
            { value: 'family_co_owners', label: { es: 'Familia o copropietarios', en: 'A family or co-owners' } },
            { value: 'organization', label: { es: 'Organización', en: 'An organization' } },
            { value: 'church', label: { es: 'Iglesia', en: 'A church' } },
            { value: 'community', label: { es: 'Comunidad', en: 'A community' } },
          ],
        },
        {
          id: 'confiscation.C.ubicacion',
          ref: 'C.ubicacion',
          input: 'shortText',
          prompt: {
            es: '¿Dónde está el bien, en general? (departamento y municipio)',
            en: 'Where is the property, in general terms? (department and municipality)',
          },
        },
        {
          id: 'confiscation.C.descripcion',
          ref: 'C.descripcion',
          input: 'longText',
          prompt: {
            es: 'Describa el bien: tamaño, construcción y uso.',
            en: 'Describe the property: size, construction and use.',
          },
        },
        {
          id: 'confiscation.C.valor',
          ref: 'C.valor',
          input: 'longText',
          prompt: {
            es: '¿Cuánto calcula que vale el bien y en qué se basa esa estimación?',
            en: 'How much do you estimate the property is worth, and what is that estimate based on?',
          },
        },
        {
          id: 'confiscation.C.documentos',
          ref: 'C.documentos',
          input: 'multi',
          prompt: {
            es: '¿Qué documentos acreditan la propiedad o posesión del bien?',
            en: 'What documents prove ownership or possession of the property?',
          },
          choices: [
            { value: 'deed', label: { es: 'Escritura', en: 'Deed' } },
            { value: 'registry_entry', label: { es: 'Inscripción registral', en: 'Property registry entry' } },
            { value: 'communal_title', label: { es: 'Título comunal', en: 'Communal title' } },
            { value: 'invoices', label: { es: 'Facturas', en: 'Invoices' } },
            { value: 'other', label: { es: 'Otros', en: 'Others' }, specify: true },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
          ],
        },
        {
          id: 'confiscation.C.documentos_ubicacion',
          ref: 'C.documentos_ubicacion',
          input: 'shortText',
          prompt: { es: '¿Dónde están hoy esos documentos?', en: 'Where are those documents today?' },
        },
      ],
    },
    {
      id: 'D',
      title: { es: 'Hechos de la privación', en: 'How the property was taken' },
      questions: [
        {
          id: 'confiscation.D.1',
          ref: 'D.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Cuénteme cómo perdió el uso o la propiedad del bien: qué pasó, cuándo y quiénes participaron.',
            en: 'Tell me how you lost the use or ownership of the property: what happened, when, and who was involved.',
          },
        },
        {
          id: 'confiscation.D.2',
          ref: 'D.2',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿De qué forma se produjo?', en: 'How did it happen?' },
          choices: [
            { value: 'occupation_by_authorities', label: { es: 'Ocupación de hecho por policía u otras autoridades', en: 'De facto occupation by police or other authorities' } },
            { value: 'court_ruling', label: { es: 'Resolución judicial', en: 'Court ruling' } },
            { value: 'attorney_general_order', label: { es: 'Orden de la Procuraduría General de la República', en: 'Order of the Office of the Attorney General (Procuraduría General de la República)' } },
            { value: 'transfer_after_deregistration', label: { es: 'Traspaso al Estado tras cancelar la personería', en: "Transfer to the State after the organization's legal status was cancelled" } },
            { value: 'criminal_seizure', label: { es: 'Incautación en un proceso penal', en: 'Seizure in criminal proceedings' } },
            { value: 'account_freeze', label: { es: 'Inmovilización o congelamiento de cuentas', en: 'Freezing of accounts' } },
            { value: 'pension_suspension', label: { es: 'Suspensión de pensión', en: 'Suspension of pension' } },
            { value: 'third_party_occupation', label: { es: 'Ocupación por terceros tolerada por el Estado', en: 'Occupation by third parties tolerated by the State' } },
            { value: 'after_denationalization_exile', label: { es: 'Tras la desnacionalización o el destierro', en: 'After deprivation of nationality or forced exile' } },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'confiscation.D.3',
          ref: 'D.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Quién ocupa o usa hoy el bien y para qué?',
            en: 'Who occupies or uses the property today, and for what?',
          },
        },
      ],
    },
    {
      id: 'E',
      title: { es: 'Garantías y debido proceso', en: 'Guarantees and due process' },
      questions: [
        {
          id: 'confiscation.E.1',
          ref: 'E.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Recibió alguna notificación, resolución o acta? ¿Qué decía y quién la firmaba?',
            en: 'Did you receive any notice, ruling or official record? What did it say and who signed it?',
          },
        },
        {
          id: 'confiscation.E.2',
          ref: 'E.2',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Tuvo oportunidad de defenderse, presentar pruebas o recurrir la decisión?',
            en: 'Did you have the opportunity to defend yourself, present evidence or appeal the decision?',
          },
          choices: [...YES_NO_UNKNOWN],
        },
        {
          id: 'confiscation.E.3',
          ref: 'E.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué razón legal dieron para quitarle el bien (utilidad pública, lavado de activos, abandono, otra)?',
            en: 'What legal grounds did they give for taking the property (public interest, money laundering, abandonment, other)?',
          },
          help: {
            es: 'Según la Convención Americana, el Estado solo puede quitar un bien por utilidad pública o interés social, si la ley lo permite y pagando una indemnización justa.',
            en: 'Under the American Convention, the State may only take property for public use or social interest, when the law allows it, and with fair compensation.',
          },
        },
        {
          id: 'confiscation.E.4',
          ref: 'E.4',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Le ofrecieron o pagaron alguna indemnización?',
            en: 'Were you offered or paid any compensation?',
          },
          choices: [...YES_NO_UNKNOWN],
        },
      ],
    },
    {
      id: 'F',
      title: { es: 'Relación con la persecución', en: 'Link to persecution' },
      questions: [
        {
          id: 'confiscation.F.1',
          ref: 'F.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿La privación coincidió con otros actos de persecución contra usted, su familia, su iglesia o su organización (detención, destierro, cancelación, desnacionalización)?',
            en: 'Did the loss of the property coincide with other acts of persecution against you, your family, your church or your organization (detention, forced exile, cancellation of legal status, deprivation of nationality)?',
          },
        },
        {
          id: 'confiscation.F.2',
          ref: 'F.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Conoce otros casos similares en su comunidad o sector?',
            en: 'Do you know of other similar cases in your community or sector?',
          },
        },
      ],
    },
    {
      id: 'G',
      title: { es: 'Situación registral y documental actual', en: 'Current registry and documentary status' },
      questions: [
        {
          id: 'confiscation.G.1',
          ref: 'G.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Sabe si el bien fue inscrito a nombre del Estado o de terceros? ¿Cómo lo supo?',
            en: 'Do you know whether the property was registered in the name of the State or of third parties? How did you find out?',
          },
        },
        {
          id: 'confiscation.G.2',
          ref: 'G.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Se perdieron archivos, documentos, obras, objetos religiosos o bienes de valor personal o histórico?',
            en: 'Were any archives, documents, works, religious objects or items of personal or historical value lost?',
          },
        },
      ],
    },
    {
      id: 'H',
      title: { es: 'Caracterización de los presuntos responsables', en: 'Alleged perpetrators' },
      intro: {
        es: 'Indique qué vio o escuchó usted directamente y qué supo por otras personas.',
        en: 'Please indicate what you saw or heard yourself and what you learned from others.',
      },
      questions: [
        {
          id: 'confiscation.H.responsables',
          ref: 'H.responsables',
          input: 'table',
          prompt: {
            es: '¿Quiénes participaron en quitarle el bien?',
            en: 'Who took part in taking the property?',
          },
          rowNoun: { es: 'presunto responsable', en: 'alleged perpetrator' },
          columns: [
            { id: 'name', label: { es: 'Nombre, apodo, cargo o razón social', en: 'Name, nickname, position or company name' }, input: 'text' },
            { id: 'institution', label: { es: 'Institución, empresa o grupo', en: 'Institution, company or group' }, input: 'text' },
            { id: 'identifying_features', label: { es: 'Rasgos o señas de identificación', en: 'Identifying features' }, input: 'text' },
            {
              id: 'role',
              label: { es: 'Rol', en: 'Role' },
              input: 'choice',
              choices: [
                { value: 'ordered', label: { es: 'Ordenó', en: 'Ordered' } },
                { value: 'executed', label: { es: 'Ejecutó', en: 'Carried out' } },
                { value: 'authorized', label: { es: 'Autorizó', en: 'Authorized' } },
                { value: 'tolerated', label: { es: 'Toleró', en: 'Tolerated' } },
                { value: 'benefited', label: { es: 'Se benefició', en: 'Benefited' } },
              ],
            },
            { id: 'source', label: { es: 'Fuente del conocimiento', en: 'How you know' }, input: 'text' },
          ],
        },
        {
          id: 'confiscation.H.1',
          ref: 'H.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Sabe quién daba las órdenes o qué autoridad respaldaba lo ocurrido?',
            en: 'Do you know who gave the orders or which authority was behind what happened?',
          },
        },
      ],
    },
    {
      id: 'I',
      title: { es: 'Pruebas, testigos y recursos internos', en: 'Evidence, witnesses and domestic remedies' },
      questions: [
        {
          id: 'confiscation.I.1',
          ref: 'I.1',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Qué pruebas o documentos existen?', en: 'What evidence or documents exist?' },
          choices: [
            { value: 'official_documents', label: { es: 'Documentos oficiales o judiciales', en: 'Official or court documents' } },
            { value: 'photos_videos', label: { es: 'Fotografías o videos', en: 'Photographs or videos' } },
            { value: 'messages', label: { es: 'Mensajes o comunicaciones', en: 'Messages or communications' } },
            { value: 'medical_records', label: { es: 'Constancias médicas', en: 'Medical records' } },
            { value: 'media_posts', label: { es: 'Publicaciones en medios o redes', en: 'Media or social media posts' } },
            { value: 'witnesses', label: { es: 'Testigos', en: 'Witnesses' } },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
          ],
        },
        {
          id: 'confiscation.I.2',
          ref: 'I.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay testigos que podrían declarar? Indique solo la relación que tienen con usted, sin nombres.',
            en: 'Are there witnesses who could give a statement? Only describe their relationship to you, without names.',
          },
        },
        {
          id: 'confiscation.I.3',
          ref: 'I.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Se denunció ante alguna autoridad en Nicaragua? ¿Qué resultado tuvo?',
            en: 'Was it reported to any authority in Nicaragua? What was the result?',
          },
        },
        {
          id: 'confiscation.I.3_impedimentos',
          ref: 'I.3.impedimentos',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si no se denunció, ¿qué lo impidió?',
            en: 'If it was not reported, what prevented it?',
          },
          help: {
            es: 'Esto ayuda a explicar ante organismos internacionales por qué no se pudo acudir a la justicia en Nicaragua.',
            en: 'This helps explain to international bodies why it was not possible to seek justice in Nicaragua.',
          },
          choices: [
            { value: 'fear_of_reprisals', label: { es: 'Miedo a represalias', en: 'Fear of reprisals' } },
            { value: 'distrust_institutions', label: { es: 'Desconfianza en las instituciones', en: 'Distrust of the institutions' } },
            { value: 'threatened', label: { es: 'Amenazas para no denunciar', en: 'Threats not to report' } },
            { value: 'outside_country', label: { es: 'Estaba fuera del país', en: 'Was outside the country' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'confiscation.I.4',
          ref: 'I.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿El caso ya fue presentado ante algún organismo internacional? ¿Cuenta con medidas cautelares o provisionales?',
            en: 'Has the case already been submitted to any international body? Do you have precautionary or provisional measures?',
          },
        },
      ],
    },
    {
      id: 'J',
      title: { es: 'Daños, impactos y expectativas de reparación', en: 'Harm, impacts and expectations of reparation' },
      questions: [
        {
          id: 'confiscation.J.1',
          ref: 'J.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pérdidas materiales sufrió (ingresos, empleo, bienes, gastos)?',
            en: 'What material losses did you suffer (income, employment, property, expenses)?',
          },
        },
        {
          id: 'confiscation.J.2',
          ref: 'J.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Cómo afectaron los hechos su salud física y emocional, su familia, sus estudios, su comunidad o sus planes de vida?',
            en: 'How did the events affect your physical and emotional health, your family, your studies, your community or your life plans?',
          },
        },
        {
          id: 'confiscation.J.3',
          ref: 'J.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Estime las pérdidas económicas: valor del bien, ingresos dejados de percibir, deudas generadas y otros gastos.',
            en: 'Estimate the economic losses: value of the property, lost income, debts incurred and other expenses.',
          },
        },
        {
          id: 'confiscation.J.4',
          ref: 'J.4',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Desea la devolución del bien, una indemnización o ambas?',
            en: 'Do you want the property returned, compensation, or both?',
          },
          choices: [
            { value: 'restitution', label: { es: 'Devolución', en: 'Return of the property' } },
            { value: 'compensation', label: { es: 'Indemnización', en: 'Compensation' } },
            { value: 'both', label: { es: 'Ambas', en: 'Both' } },
            { value: 'unknown', label: { es: 'No sabe', en: "Don't know" } },
          ],
        },
        {
          id: 'confiscation.J.5',
          ref: 'J.5',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si algún día hubiera justicia, ¿qué sería lo más importante para usted?',
            en: 'If there were justice one day, what would matter most to you?',
          },
          choices: [
            { value: 'recover_losses', label: { es: 'Recuperar lo perdido', en: 'Recovering what was lost' } },
            { value: 'financial_compensation', label: { es: 'Compensación económica', en: 'Financial compensation' } },
            { value: 'medical_psychological_care', label: { es: 'Atención médica y psicológica', en: 'Medical and psychological care' } },
            { value: 'public_acknowledgment', label: { es: 'Reconocimiento público de la verdad', en: 'Public acknowledgment of the truth' } },
            { value: 'punish_perpetrators', label: { es: 'Sanción a los responsables', en: 'Punishment of those responsible' } },
            { value: 'non_repetition', label: { es: 'Que no vuelva a ocurrir', en: 'That it never happens again' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
      ],
    },
    {
      id: 'K',
      title: { es: 'Cierre de la entrevista', en: 'Closing' },
      respondentTitle: { es: 'Para terminar', en: 'Before you finish' },
      questions: [
        {
          id: 'confiscation.K.1',
          ref: 'K.1',
          input: 'longText',
          prompt: { es: '¿Hay algo más que quiera agregar?', en: 'Is there anything else you would like to add?' },
        },
        {
          id: 'confiscation.K.2',
          ref: 'K.2',
          input: 'longText',
          prompt: {
            es: '¿Cómo se siente ahora, después de contar lo ocurrido?',
            en: 'How do you feel now, after sharing what happened?',
          },
        },
        {
          id: 'confiscation.K.3',
          ref: 'K.3',
          input: 'multi',
          prompt: {
            es: '¿Necesita ahora alguno de estos apoyos?',
            en: 'Do you need any of these kinds of support right now?',
          },
          choices: [
            { value: 'medical_care', label: { es: 'Atención médica', en: 'Medical care' } },
            { value: 'psychological_support', label: { es: 'Apoyo psicológico', en: 'Psychological support' } },
            { value: 'legal_advice', label: { es: 'Asesoría jurídica', en: 'Legal advice' } },
            { value: 'protection', label: { es: 'Protección', en: 'Protection' } },
            { value: 'migration_procedures', label: { es: 'Trámites migratorios', en: 'Immigration procedures' } },
            { value: 'humanitarian_aid', label: { es: 'Ayuda humanitaria', en: 'Humanitarian aid' } },
            { value: 'none', label: { es: 'Ninguna', en: 'None' }, exclusive: true },
          ],
        },
      ],
    },
    {
      id: 'L',
      title: { es: 'Observaciones de la persona entrevistadora', en: "Interviewer's observations" },
      intro: {
        es: 'Registre solo hechos observados, sin conclusiones sobre la veracidad del relato.',
        en: 'Record only observed facts, without conclusions about the truthfulness of the account.',
      },
      audience: 'staff',
      questions: [
        {
          id: 'confiscation.L.estado_emocional',
          ref: 'L.estado_emocional',
          input: 'longText',
          prompt: { es: 'Estado emocional observado', en: 'Observed emotional state' },
        },
        {
          id: 'confiscation.L.vacios',
          ref: 'L.vacios',
          input: 'longText',
          prompt: { es: 'Vacíos o variaciones del relato que conviene aclarar', en: 'Gaps or variations in the account to clarify' },
        },
        {
          id: 'confiscation.L.verificacion',
          ref: 'L.verificacion',
          input: 'longText',
          prompt: { es: 'Elementos que requieren verificación con otras fuentes', en: 'Elements requiring verification with other sources' },
        },
        {
          id: 'confiscation.L.mecanismos',
          ref: 'L.mecanismos',
          input: 'longText',
          prompt: { es: 'Mecanismos que podrían ser pertinentes', en: 'Mechanisms that may be relevant' },
        },
        {
          id: 'confiscation.L.seguimiento',
          ref: 'L.seguimiento',
          input: 'longText',
          prompt: { es: 'Seguimiento pendiente y responsable', en: 'Pending follow-up and person responsible' },
        },
      ],
    },
  ],
  standardsMap: [
    {
      sections: ['C'],
      standard: 'Convención Americana art. 21; Convenio 169',
      use: { es: 'Existencia y titularidad del bien', en: 'Existence and ownership of the property' },
    },
    {
      sections: ['D', 'E'],
      standard: 'Convención Americana arts. 8, 21 y 25',
      use: { es: 'Arbitrariedad de la privación', en: 'Arbitrariness of the deprivation' },
    },
    {
      sections: ['F'],
      standard: 'GHREN; Convención Americana arts. 16 y 24',
      use: { es: 'Vínculo con la persecución y discriminación', en: 'Link to persecution and discrimination' },
    },
    {
      sections: ['G'],
      standard: 'Principios Pinheiro',
      use: { es: 'Preservación de pruebas para la restitución', en: 'Preservation of evidence for restitution' },
    },
    {
      sections: ['J'],
      standard: 'Principios 60/147',
      use: { es: 'Restitución e indemnización', en: 'Restitution and compensation' },
    },
  ],
  mechanisms: [
    {
      name: { es: 'Comisión Interamericana de Derechos Humanos', en: 'Inter-American Commission on Human Rights (IACHR)' },
      does: {
        es: 'Peticiones por violación del derecho de propiedad (art. 21) y de las garantías judiciales.',
        en: 'Petitions for violations of the right to property (Article 21) and of judicial guarantees.',
      },
      notes: {
        es: 'Es la vía principal, porque el Pacto Internacional de Derechos Civiles y Políticos no reconoce el derecho de propiedad. Nicaragua sigue siendo parte de la Convención Americana.',
        en: 'This is the main route, because the International Covenant on Civil and Political Rights does not recognize the right to property. Nicaragua remains a party to the American Convention.',
      },
    },
    {
      name: { es: 'Comité de Derechos Humanos (ONU)', en: 'UN Human Rights Committee' },
      does: {
        es: 'Solo si la privación implica discriminación (art. 26) o violaciones al debido proceso (art. 14).',
        en: 'Only if the deprivation involves discrimination (Article 26) or due process violations (Article 14).',
      },
      notes: {
        es: 'Nicaragua es parte del Primer Protocolo Facultativo; no puede presentarse el mismo caso de forma simultánea ante la CIDH.',
        en: 'Nicaragua is a party to the First Optional Protocol; the same case cannot be submitted simultaneously to the IACHR.',
      },
    },
    {
      name: {
        es: 'Grupo de Expertos en Derechos Humanos sobre Nicaragua (ONU)',
        en: 'UN Group of Human Rights Experts on Nicaragua (GHREN)',
      },
      does: {
        es: 'Investigación de violaciones desde 2018 y preservación de pruebas.',
        en: 'Investigates violations since 2018 and preserves evidence.',
      },
      notes: {
        es: 'Recibe testimonios para sus informes; útil para la rendición de cuentas futura.',
        en: 'Receives testimonies for its reports; useful for future accountability.',
      },
    },
  ],
  glossary: [
    {
      term: { es: 'Confiscación', en: 'Confiscation' },
      definition: {
        es: 'Cuando el Estado se apropia de bienes de una persona sin seguir los requisitos legales ni pagar indemnización.',
        en: "When the State takes a person's property without following legal requirements or paying compensation.",
      },
    },
    {
      term: { es: 'Expropiación', en: 'Expropriation' },
      definition: {
        es: 'Privación de bienes permitida solo por utilidad pública o interés social, conforme a la ley y con pago de indemnización justa.',
        en: 'Taking of property allowed only for public use or social interest, in accordance with the law and with payment of fair compensation.',
      },
    },
    {
      term: { es: 'Restitución', en: 'Restitution' },
      definition: {
        es: 'Devolver a la víctima los bienes o derechos que perdió.',
        en: 'Returning to the victim the property or rights they lost.',
      },
    },
    {
      term: { es: 'Indemnización', en: 'Compensation' },
      definition: {
        es: 'Pago para compensar los daños materiales y morales sufridos.',
        en: 'Payment to make up for the material and moral harm suffered.',
      },
    },
  ],
} satisfies Instrument;
