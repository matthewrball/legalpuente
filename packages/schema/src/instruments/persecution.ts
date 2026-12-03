import type { Instrument } from '../instrument';
import { COMMON_CONSENT, YES_NO_UNKNOWN } from './common';

export const persecutionInstrument = {
  id: 'persecution',
  version: '2026-12-03',
  title: {
    es: 'Persecución política por parte del Estado de Nicaragua',
    en: 'Political persecution by the State of Nicaragua',
  },
  summary: {
    es: 'Para quienes sufrieron vigilancia, acoso, procesos penales, despidos, desnacionalización u otras represalias por sus ideas, su fe, su trabajo o su familia.',
    en: 'For people who suffered surveillance, harassment, criminal prosecution, dismissal, deprivation of nationality or other reprisals because of their views, faith, work or family.',
  },
  source: {
    file: 'PDF4- Cuestionario sobre persecución.pdf',
  },
  standards: [
    'Pacto Internacional de Derechos Civiles y Políticos (arts. 12, 17, 19, 21, 22, 25 y 26)',
    'Convención Americana sobre Derechos Humanos (arts. 13, 15, 16, 20, 22 y 23)',
    'Declaración de la ONU sobre los defensores de derechos humanos (1998)',
    'Convención de 1961 para reducir los casos de apatridia',
    'Categorías del Grupo de Trabajo sobre la Detención Arbitraria',
    'Estatuto de Roma (art. 7.1.h)',
  ],
  consent: [
    COMMON_CONSENT.internalUse,
    COMMON_CONSENT.anonymousPublic,
    {
      id: 'iachr',
      label: {
        es: 'Envío a la Comisión Interamericana (petición o medidas cautelares)',
        en: 'Submission to the Inter-American Commission on Human Rights (IACHR) (petition or precautionary measures)',
      },
    },
    {
      id: 'un_special_rapporteurs',
      label: {
        es: 'Envío a relatorías de la ONU (libertad de expresión, reunión y asociación, defensores, libertad de religión)',
        en: 'Submission to UN Special Rapporteurs (freedom of expression, peaceful assembly and association, human rights defenders, freedom of religion)',
      },
    },
    {
      id: 'un_hrc_wgad',
      label: {
        es: 'Envío al Comité de Derechos Humanos o al Grupo de Trabajo sobre la Detención Arbitraria',
        en: 'Submission to the UN Human Rights Committee or the Working Group on Arbitrary Detention',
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
          id: 'persecution.A.codigo',
          ref: 'A.codigo',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Código del testimonio', en: 'Testimony code' },
        },
        {
          id: 'persecution.A.entrevistador',
          ref: 'A.entrevistador',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Alias de la persona entrevistadora', en: "Interviewer's alias" },
        },
        {
          id: 'persecution.A.fecha_duracion',
          ref: 'A.fecha_duracion',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Fecha(s) y duración', en: 'Date(s) and duration' },
        },
        {
          id: 'persecution.A.modalidad',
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
          id: 'persecution.A.lugar',
          ref: 'A.lugar',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'País y lugar general de la entrevista', en: 'Country and general location of the interview' },
        },
        {
          id: 'persecution.A.interprete',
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
          id: 'persecution.A.relacion',
          ref: 'A.relacion',
          input: 'single',
          prompt: {
            es: '¿Cuál es su relación con los hechos?',
            en: 'What is your relationship to the events?',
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
          id: 'persecution.A.testimonio_previo',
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
        es: 'No escriba aquí su nombre ni sus datos de contacto; esos datos se guardan aparte.',
        en: 'Do not write your name or contact details here; those are stored separately.',
      },
      questions: [
        {
          id: 'persecution.B.1',
          ref: 'B.1',
          input: 'shortText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Cuál es su edad, su sexo y, si desea indicarlo, su identidad de género?',
            en: 'What is your age, your sex and, if you wish to say, your gender identity?',
          },
        },
        {
          id: 'persecution.B.2',
          ref: 'B.2',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿Se identifica como parte de un pueblo indígena o afrodescendiente? ¿Cuál? ¿Qué idioma habla en casa?',
            en: 'Do you identify as part of an Indigenous or Afro-descendant people? Which one? What language do you speak at home?',
          },
        },
        {
          id: 'persecution.B.3',
          ref: 'B.3',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su departamento o región de origen y de residencia al momento de los hechos?',
            en: 'What was your department or region of origin and of residence at the time of the events?',
          },
          help: { es: 'No indique la dirección exacta.', en: 'Do not give your exact address.' },
        },
        {
          id: 'persecution.B.4',
          ref: 'B.4',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su ocupación y su nivel de estudios al momento de los hechos?',
            en: 'What were your occupation and level of education at the time of the events?',
          },
        },
        {
          id: 'persecution.B.5',
          ref: 'B.5',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Cumplía alguno de estos roles?', en: 'Did you have any of these roles?' },
          choices: [
            { value: 'faith_leader', label: { es: 'Líder o miembro activo de una comunidad de fe', en: 'Leader or active member of a faith community' } },
            { value: 'hr_defender', label: { es: 'Defensor(a) de derechos humanos', en: 'Human rights defender' } },
            { value: 'journalist', label: { es: 'Periodista', en: 'Journalist' } },
            { value: 'student', label: { es: 'Estudiante', en: 'Student' } },
            { value: 'political_activist', label: { es: 'Activista u opositor(a) político(a)', en: 'Political activist or opposition member' } },
            { value: 'community_leader', label: { es: 'Líder comunitario(a), indígena o campesino(a)', en: 'Community, Indigenous or peasant leader' } },
            { value: 'public_official', label: { es: 'Funcionario(a) o exfuncionario(a) público(a)', en: 'Current or former public official' } },
            { value: 'lawyer', label: { es: 'Abogado(a)', en: 'Lawyer' } },
            { value: 'relative_of_detainee_or_exile', label: { es: 'Familiar de persona presa o exiliada', en: 'Relative of a detained or exiled person' } },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'persecution.B.6',
          ref: 'B.6',
          input: 'longText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Tiene alguna discapacidad, enfermedad o condición que deba considerarse?',
            en: 'Do you have any disability, illness or condition that should be taken into account?',
          },
        },
        {
          id: 'persecution.B.7',
          ref: 'B.7',
          input: 'shortText',
          prompt: {
            es: '¿En qué país vive actualmente y cuál es su situación migratoria, si está fuera de Nicaragua?',
            en: 'What country do you live in now, and what is your immigration status if you are outside Nicaragua?',
          },
        },
      ],
    },
    {
      id: 'C',
      title: { es: 'Trayectoria cívica, política o religiosa', en: 'Civic, political or religious background' },
      questions: [
        {
          id: 'persecution.C.1',
          ref: 'C.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Describa su participación cívica, política, religiosa, gremial, estudiantil o periodística antes de la persecución.',
            en: 'Describe your civic, political, religious, trade-union, student or journalistic involvement before the persecution.',
          },
        },
        {
          id: 'persecution.C.2',
          ref: 'C.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Pertenecía a alguna organización, partido, movimiento, iglesia o medio? ¿Cuál era su rol?',
            en: 'Did you belong to any organization, party, movement, church or media outlet? What was your role?',
          },
        },
        {
          id: 'persecution.C.3',
          ref: 'C.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Desde cuándo considera que comenzó la persecución y qué la desencadenó?',
            en: 'When do you consider the persecution began, and what triggered it?',
          },
        },
      ],
    },
    {
      id: 'D',
      title: { es: 'Cronología de actos de persecución', en: 'Timeline of acts of persecution' },
      questions: [
        {
          id: 'persecution.D.cronologia',
          ref: 'D.cronologia',
          input: 'table',
          prompt: {
            es: 'Registre cada hecho por separado, en orden cronológico.',
            en: 'Record each event separately, in chronological order.',
          },
          rowNoun: { es: 'hecho', en: 'event' },
          columns: [
            { id: 'date', label: { es: 'Fecha aproximada', en: 'Approximate date' }, input: 'date' },
            { id: 'type', label: { es: 'Tipo de hecho', en: 'Type of event' }, input: 'text' },
            { id: 'responsible', label: { es: 'Autoridad o grupo responsable', en: 'Responsible authority or group' }, input: 'text' },
            { id: 'description', label: { es: 'Descripción breve', en: 'Brief description' }, input: 'text' },
            { id: 'evidence', label: { es: '¿Hay prueba?', en: 'Is there evidence?' }, input: 'choice', choices: YES_NO_UNKNOWN },
          ],
        },
        {
          id: 'persecution.D.1',
          ref: 'D.1',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Qué tipos de actos de persecución sufrió?',
            en: 'What kinds of acts of persecution did you suffer?',
          },
          help: {
            es: 'Si estuvo detenido(a), existe un cuestionario específico sobre detención que también puede completar.',
            en: 'If you were detained, there is a specific questionnaire on detention that you can also complete.',
          },
          choices: [
            { value: 'surveillance', label: { es: 'Vigilancia o seguimiento', en: 'Surveillance or being followed' } },
            { value: 'police_siege_home', label: { es: 'Asedio policial a la vivienda', en: 'Police siege of your home' } },
            { value: 'summons_interrogation', label: { es: 'Citaciones o interrogatorios', en: 'Summonses or interrogations' } },
            { value: 'periodic_reporting', label: { es: 'Obligación de presentarse periódicamente', en: 'Obligation to report periodically' } },
            { value: 'detention', label: { es: 'Detención', en: 'Detention' } },
            { value: 'criminal_proceedings', label: { es: 'Proceso penal', en: 'Criminal proceedings' } },
            { value: 'dismissal', label: { es: 'Despido de empleo público o privado', en: 'Dismissal from public or private employment' } },
            { value: 'university_expulsion', label: { es: 'Expulsión de universidad o anulación de títulos', en: 'Expulsion from university or annulment of degrees' } },
            { value: 'organization_cancelled', label: { es: 'Cancelación de personería de su organización', en: "Cancellation of your organization's legal status" } },
            { value: 'confiscation', label: { es: 'Confiscación de bienes', en: 'Confiscation of property' } },
            { value: 'denationalization', label: { es: 'Desnacionalización', en: 'Deprivation of nationality' } },
            { value: 'civil_records_erased', label: { es: 'Eliminación de registros civiles', en: 'Erasure of civil records' } },
            { value: 'travel_ban', label: { es: 'Prohibición de salir o de ingresar al país', en: 'Ban on leaving or entering the country' } },
            { value: 'professional_disqualification', label: { es: 'Inhabilitación profesional', en: 'Professional disqualification' } },
            { value: 'stigmatization', label: { es: 'Campañas de estigmatización', en: 'Smear campaigns' } },
            { value: 'threats', label: { es: 'Amenazas', en: 'Threats' } },
            { value: 'physical_assault', label: { es: 'Agresiones físicas', en: 'Physical assaults' } },
            { value: 'digital_attacks', label: { es: 'Ataques digitales o vigilancia de comunicaciones', en: 'Digital attacks or surveillance of communications' } },
            { value: 'coerced_party_activity', label: { es: 'Coerción para participar en actividades partidarias', en: 'Coercion to take part in party activities' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
      ],
    },
    {
      id: 'E',
      title: { es: 'Restricciones a libertades fundamentales', en: 'Restrictions on fundamental freedoms' },
      questions: [
        {
          id: 'persecution.E.1',
          ref: 'E.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Expresión: ¿le sancionaron por publicaciones, declaraciones, sermones o mensajes? ¿Cerraron su medio o sus cuentas?',
            en: 'Expression: were you punished for publications, statements, sermons or messages? Was your media outlet or were your accounts shut down?',
          },
        },
        {
          id: 'persecution.E.2',
          ref: 'E.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Reunión y asociación: ¿le impidieron reunirse, protestar u organizarse? ¿Cancelaron su organización?',
            en: 'Assembly and association: were you prevented from meeting, protesting or organizing? Was your organization cancelled?',
          },
        },
        {
          id: 'persecution.E.3',
          ref: 'E.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Religión: ¿le prohibieron actividades religiosas o le vigilaron por su fe?',
            en: 'Religion: were you banned from religious activities or monitored because of your faith?',
          },
        },
        {
          id: 'persecution.E.4',
          ref: 'E.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Participación política: ¿le impidieron votar, ser candidato(a) o ejercer un cargo?',
            en: 'Political participation: were you prevented from voting, running as a candidate or holding office?',
          },
        },
      ],
    },
    {
      id: 'F',
      title: { es: 'Marco legal invocado por las autoridades', en: 'Legal framework invoked by the authorities' },
      questions: [
        {
          id: 'persecution.F.1',
          ref: 'F.1',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Qué leyes o acusaciones invocaron las autoridades?',
            en: 'What laws or charges did the authorities invoke?',
          },
          choices: [
            { value: 'law_1055', label: { es: 'Ley 1055 (traición a la patria)', en: 'Law 1055 (treason)' } },
            { value: 'cybercrime_law', label: { es: 'Ley Especial de Ciberdelitos', en: 'Special Cybercrime Law' } },
            { value: 'foreign_agents_law', label: { es: 'Ley de Regulación de Agentes Extranjeros', en: 'Foreign Agents Regulation Law' } },
            { value: 'money_laundering_laws', label: { es: 'Leyes contra el lavado de activos', en: 'Anti-money-laundering laws' } },
            { value: 'constitutional_reform_2025', label: { es: 'Reforma constitucional de 2025 sobre nacionalidad', en: '2025 constitutional reform on nationality' } },
            { value: 'common_crimes', label: { es: 'Delitos comunes', en: 'Ordinary crimes' } },
            { value: 'not_informed', label: { es: 'No le informaron', en: 'You were not told' }, exclusive: true },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'persecution.F.2',
          ref: 'F.2',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Tiene copia de alguna resolución, acusación, sentencia o notificación?',
            en: 'Do you have a copy of any resolution, indictment, judgment or notice?',
          },
          choices: YES_NO_UNKNOWN,
        },
      ],
    },
    {
      id: 'G',
      title: { es: 'Desnacionalización y «muerte civil»', en: 'Deprivation of nationality and «civil death»' },
      questions: [
        {
          id: 'persecution.G.1',
          ref: 'G.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Cómo se le privó de la nacionalidad (sentencia, lista pública, acto administrativo, de hecho)? ¿En qué fecha?',
            en: 'How were you deprived of your nationality (court judgment, public list, administrative act, de facto)? On what date?',
          },
        },
        {
          id: 'persecution.G.2',
          ref: 'G.2',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Qué consecuencias ha tenido?', en: 'What consequences has it had?' },
          choices: [
            { value: 'records_erased', label: { es: 'Eliminación de partida de nacimiento o cédula', en: 'Erasure of birth certificate or national ID' } },
            { value: 'pension_lost', label: { es: 'Pérdida de pensión', en: 'Loss of pension' } },
            { value: 'degrees_annulled', label: { es: 'Anulación de títulos académicos o profesionales', en: 'Annulment of academic or professional degrees' } },
            { value: 'property_lost', label: { es: 'Pérdida de propiedades', en: 'Loss of property' } },
            { value: 'cannot_register_children_marriage', label: { es: 'Imposibilidad de registrar hijos o matrimonio', en: 'Unable to register children or marriage' } },
            { value: 'de_facto_statelessness', label: { es: 'Apatridia de hecho', en: 'De facto statelessness' } },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
      ],
    },
    {
      id: 'H',
      title: { es: 'Persecución contra familiares', en: 'Persecution of family members' },
      questions: [
        {
          id: 'persecution.H.1',
          ref: 'H.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Sus familiares han sufrido despidos, citaciones, detenciones, amenazas, vigilancia o impedimentos para salir o entrar al país por su causa?',
            en: 'Have your family members suffered dismissals, summonses, detentions, threats, surveillance or bans on leaving or entering the country because of you?',
          },
        },
      ],
    },
    {
      id: 'I',
      title: { es: 'Caracterización de los presuntos responsables', en: 'Description of the alleged perpetrators' },
      intro: {
        es: 'Distinga lo que usted vio o escuchó directamente de lo que supo por otras personas.',
        en: 'Distinguish what you saw or heard directly from what you learned from others.',
      },
      questions: [
        {
          id: 'persecution.I.responsables',
          ref: 'I.responsables',
          input: 'table',
          prompt: {
            es: '¿Quiénes son las personas que considera responsables?',
            en: 'Who are the people you consider responsible?',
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
                { value: 'executed', label: { es: 'Ejecutó', en: 'Carried out' } },
                { value: 'authorized', label: { es: 'Autorizó', en: 'Authorized' } },
                { value: 'tolerated', label: { es: 'Toleró', en: 'Tolerated' } },
                { value: 'benefited', label: { es: 'Se benefició', en: 'Benefited' } },
              ],
            },
            {
              id: 'source',
              label: { es: 'Fuente del conocimiento', en: 'Source of knowledge' },
              input: 'choice',
              choices: [
                { value: 'direct', label: { es: 'Lo vio o escuchó directamente', en: 'Saw or heard it directly' } },
                { value: 'third_party', label: { es: 'Lo supo por otras personas', en: 'Learned it from others' } },
              ],
            },
          ],
        },
        {
          id: 'persecution.I.1',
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
          id: 'persecution.J.1',
          ref: 'J.1',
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
          id: 'persecution.J.2',
          ref: 'J.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay testigos que podrían declarar? Indique solo su relación con usted, no sus nombres.',
            en: 'Are there witnesses who could give a statement? Give only their relationship to you, not their names.',
          },
        },
        {
          id: 'persecution.J.3',
          ref: 'J.3',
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
          id: 'persecution.J.3.impedimentos',
          ref: 'J.3.impedimentos',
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
            { value: 'outside_country', label: { es: 'Estaba fuera del país', en: 'You were outside the country' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'persecution.J.4',
          ref: 'J.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿El caso ya fue presentado ante algún organismo internacional? ¿Cuenta con medidas cautelares o provisionales?',
            en: 'Has the case already been filed with any international body? Do you have precautionary or provisional measures?',
          },
        },
      ],
    },
    {
      id: 'K',
      title: { es: 'Daños, impactos y expectativas de reparación', en: 'Harm, impacts and expectations of reparation' },
      questions: [
        {
          id: 'persecution.K.1',
          ref: 'K.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pérdidas materiales sufrió (ingresos, empleo, bienes, gastos)?',
            en: 'What material losses did you suffer (income, employment, property, expenses)?',
          },
        },
        {
          id: 'persecution.K.2',
          ref: 'K.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Cómo afectaron los hechos su salud física y emocional, su familia, sus estudios, su comunidad o sus planes de vida?',
            en: 'How did the events affect your physical and emotional health, your family, your studies, your community or your life plans?',
          },
        },
        {
          id: 'persecution.K.3',
          ref: 'K.3',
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
      id: 'L',
      title: { es: 'Cierre de la entrevista', en: 'Closing' },
      respondentTitle: { es: 'Para terminar', en: 'Before you finish' },
      questions: [
        {
          id: 'persecution.L.1',
          ref: 'L.1',
          input: 'longText',
          prompt: { es: '¿Hay algo más que quiera agregar?', en: 'Is there anything else you would like to add?' },
        },
        {
          id: 'persecution.L.2',
          ref: 'L.2',
          input: 'longText',
          prompt: { es: '¿Cómo se siente ahora, después de contar lo ocurrido?', en: 'How do you feel now, after telling what happened?' },
        },
        {
          id: 'persecution.L.3',
          ref: 'L.3',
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
            { value: 'migration', label: { es: 'Trámites migratorios', en: 'Immigration procedures' } },
            { value: 'humanitarian', label: { es: 'Ayuda humanitaria', en: 'Humanitarian aid' } },
            { value: 'none', label: { es: 'Ninguna', en: 'None' }, exclusive: true },
          ],
        },
      ],
    },
    {
      id: 'M',
      title: { es: 'Observaciones de la persona entrevistadora', en: "Interviewer's observations" },
      intro: {
        es: 'Registre solo hechos observados, sin conclusiones sobre la veracidad del relato.',
        en: 'Record only observed facts, with no conclusions about the truthfulness of the account.',
      },
      audience: 'staff',
      questions: [
        {
          id: 'persecution.M.estado_emocional',
          ref: 'M.estado_emocional',
          input: 'longText',
          prompt: { es: 'Estado emocional observado', en: 'Observed emotional state' },
        },
        {
          id: 'persecution.M.vacios',
          ref: 'M.vacios',
          input: 'longText',
          prompt: { es: 'Vacíos o variaciones del relato que conviene aclarar', en: 'Gaps or variations in the account that should be clarified' },
        },
        {
          id: 'persecution.M.verificacion',
          ref: 'M.verificacion',
          input: 'longText',
          prompt: { es: 'Elementos que requieren verificación con otras fuentes', en: 'Elements requiring verification with other sources' },
        },
        {
          id: 'persecution.M.mecanismos',
          ref: 'M.mecanismos',
          input: 'longText',
          prompt: { es: 'Mecanismos que podrían ser pertinentes', en: 'Mechanisms that could be relevant' },
        },
        {
          id: 'persecution.M.seguimiento',
          ref: 'M.seguimiento',
          input: 'longText',
          prompt: { es: 'Seguimiento pendiente y responsable', en: 'Pending follow-up and person responsible' },
        },
      ],
    },
  ],
  standardsMap: [
    {
      sections: ['C', 'D'],
      standard: 'PIDCP arts. 19, 21, 22, 25 y 26; Estatuto de Roma art. 7.1.h',
      use: { es: 'Patrón de persecución por motivos políticos', en: 'Pattern of persecution on political grounds' },
    },
    {
      sections: ['E'],
      standard: 'PIDCP arts. 18, 19, 21, 22 y 25; Convención Americana arts. 12, 13, 15, 16 y 23',
      use: { es: 'Restricciones a libertades', en: 'Restrictions on freedoms' },
    },
    {
      sections: ['F'],
      standard: 'Principio de legalidad (PIDCP art. 15; Convención Americana art. 9)',
      use: { es: 'Uso del derecho penal como herramienta de persecución', en: 'Use of criminal law as a tool of persecution' },
    },
    {
      sections: ['G'],
      standard: 'Convención Americana art. 20; Convención de 1961',
      use: { es: 'Privación arbitraria de la nacionalidad', en: 'Arbitrary deprivation of nationality' },
    },
    {
      sections: ['H'],
      standard: 'Declaración sobre defensores (1998)',
      use: { es: 'Represalias contra familiares', en: 'Reprisals against family members' },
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
      name: { es: 'Grupo de Trabajo sobre la Detención Arbitraria (ONU)', en: 'UN Working Group on Arbitrary Detention' },
      does: {
        es: 'Detenciones arbitrarias, incluida la categoría II por ejercicio de derechos.',
        en: 'Arbitrary detentions, including category II (detention for exercising fundamental rights).',
      },
      notes: { es: 'No exige agotar recursos internos.', en: 'Exhaustion of domestic remedies is not required.' },
    },
    {
      name: {
        es: 'Relatorías de la ONU (libertad de expresión; reunión pacífica y asociación; defensores; libertad de religión)',
        en: 'UN Special Rapporteurs (freedom of expression; peaceful assembly and association; human rights defenders; freedom of religion)',
      },
      does: { es: 'Comunicaciones y llamamientos urgentes.', en: 'Communications and urgent appeals.' },
      notes: {
        es: 'No dependen de la ratificación de un tratado específico.',
        en: 'They do not depend on ratification of a specific treaty.',
      },
    },
    {
      name: {
        es: 'Grupo de Expertos en Derechos Humanos sobre Nicaragua (ONU)',
        en: 'UN Group of Human Rights Experts on Nicaragua',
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
    {
      name: { es: 'Jurisdicción universal (Argentina)', en: 'Universal jurisdiction (Argentina)' },
      does: {
        es: 'Investigación penal de crímenes de lesa humanidad cometidos en Nicaragua desde 2018.',
        en: 'Criminal investigation of crimes against humanity committed in Nicaragua since 2018.',
      },
      notes: {
        es: 'Causa abierta en 2022; los testimonios pueden aportarse con asesoría jurídica.',
        en: 'Case opened in 2022; testimonies can be submitted with legal advice.',
      },
    },
  ],
  glossary: [
    {
      term: { es: 'Persecución política', en: 'Political persecution' },
      definition: {
        es: 'Privación grave de derechos a una persona o grupo por sus ideas u opiniones políticas, reales o atribuidas.',
        en: 'Severe deprivation of the rights of a person or group because of their political ideas or opinions, real or attributed.',
      },
    },
    {
      term: { es: 'Desnacionalización', en: 'Deprivation of nationality' },
      definition: {
        es: 'Cuando el Estado quita la nacionalidad a una persona.',
        en: 'When the State takes away a person’s nationality.',
      },
    },
    {
      term: { es: 'Muerte civil', en: 'Civil death' },
      definition: {
        es: 'Situación en la que el Estado borra los registros de una persona y le impide ejercer sus derechos civiles.',
        en: 'A situation in which the State erases a person’s records and prevents them from exercising their civil rights.',
      },
    },
    {
      term: { es: 'Principio de legalidad', en: 'Principle of legality' },
      definition: {
        es: 'Nadie puede ser castigado por algo que la ley no define con claridad como delito.',
        en: 'No one can be punished for something the law does not clearly define as a crime.',
      },
    },
  ],
} satisfies Instrument;
