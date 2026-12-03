import type { Choice, Instrument } from '../instrument';
import { COMMON_CONSENT, YES_NO_UNKNOWN } from './common';

const DISCRIMINATION_GROUNDS: readonly Choice[] = [
  { value: 'party_affiliation', label: { es: 'Afiliación o simpatía partidaria', en: 'Party affiliation or sympathy' } },
  { value: 'political_opinion', label: { es: 'Opinión política', en: 'Political opinion' } },
  { value: 'religion', label: { es: 'Religión', en: 'Religion' } },
  {
    value: 'indigenous_afro',
    label: { es: 'Pertenencia a pueblo indígena o afro', en: 'Belonging to an Indigenous or Afro-descendant people' },
  },
  { value: 'gender', label: { es: 'Género', en: 'Gender' } },
  { value: 'age', label: { es: 'Edad', en: 'Age' } },
  { value: 'disability', label: { es: 'Discapacidad', en: 'Disability' } },
  { value: 'none', label: { es: 'Ninguna', en: 'None' }, exclusive: true },
];

export const descaInstrument = {
  id: 'desca',
  version: '2026-12-03',
  title: {
    es: 'Derechos económicos, sociales, culturales y ambientales (DESCA)',
    en: 'Economic, social, cultural and environmental rights (ESCER)',
  },
  summary: {
    es: 'Para quienes han perdido o no logran acceder a trabajo, salud, educación, alimentación, agua, vivienda, seguridad social o cultura en Nicaragua, incluso por discriminación política o religiosa.',
    en: 'For people who have lost or cannot access work, health care, education, food, water, housing, social security or culture in Nicaragua, including because of political or religious discrimination.',
  },
  source: { file: 'PDF7- Cuestionario sobre DESC.pdf' },
  standards: [
    'Protocolo de San Salvador',
    'Convención Americana sobre Derechos Humanos, artículo 26',
    'Indicadores de progreso del Grupo de Trabajo del Protocolo de San Salvador',
    'Lineamientos de la CIDH sobre indicadores DESC',
    'Corte IDH, Lagos del Campo vs. Perú',
  ],
  consent: [
    COMMON_CONSENT.internalUse,
    COMMON_CONSENT.anonymousPublic,
    {
      id: 'iachr_redesca',
      label: {
        es: 'Envío a la Comisión Interamericana y a su Relatoría Especial DESCA (REDESCA)',
        en: 'Sending to the Inter-American Commission (IACHR) and its Special Rapporteurship on ESCER (REDESCA)',
      },
    },
    {
      id: 'pss_working_group',
      label: {
        es: 'Envío al Grupo de Trabajo del Protocolo de San Salvador como información de la sociedad civil',
        en: 'Sending to the Working Group of the Protocol of San Salvador as civil society information',
      },
    },
    {
      id: 'un_special_rapporteurs',
      label: {
        es: 'Envío a relatorías de la ONU (alimentación, salud, educación, vivienda, pobreza extrema)',
        en: 'Sending to UN Special Rapporteurs (food, health, education, housing, extreme poverty)',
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
        { id: 'desca.A.codigo', ref: 'A.codigo', input: 'shortText', audience: 'staff', prompt: { es: 'Código del testimonio', en: 'Testimony code' } },
        { id: 'desca.A.alias_entrevistador', ref: 'A.alias_entrevistador', input: 'shortText', audience: 'staff', prompt: { es: 'Alias de la persona entrevistadora', en: 'Interviewer alias' } },
        { id: 'desca.A.fecha_duracion', ref: 'A.fecha_duracion', input: 'shortText', audience: 'staff', prompt: { es: 'Fecha(s) y duración', en: 'Date(s) and duration' } },
        {
          id: 'desca.A.modalidad',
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
        { id: 'desca.A.lugar', ref: 'A.lugar', input: 'shortText', audience: 'staff', prompt: { es: 'País y lugar general de la entrevista', en: 'Country and general location of the interview' } },
        {
          id: 'desca.A.interprete',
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
          id: 'desca.A.relacion',
          ref: 'A.relacion',
          input: 'single',
          prompt: { es: '¿Cuál es su relación con los hechos?', en: 'What is your relationship to the events?' },
          choices: [
            { value: 'directly_affected', label: { es: 'Persona afectada directa', en: 'Directly affected person' } },
            { value: 'relative', label: { es: 'Familiar', en: 'Relative' } },
            { value: 'witness', label: { es: 'Testigo', en: 'Witness' } },
            { value: 'community_member', label: { es: 'Miembro de la comunidad', en: 'Community member' } },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'desca.A.testimonio_previo',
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
        es: 'No escriba aquí su nombre ni datos de contacto; esos se guardan aparte, en la hoja de identificación reservada.',
        en: 'Do not write your name or contact details here; those are stored separately, on the confidential identification sheet.',
      },
      questions: [
        {
          id: 'desca.B.1',
          ref: 'B.1',
          input: 'shortText',
          tags: ['sensitive'],
          prompt: {
            es: 'Su edad, sexo y, si desea indicarlo, su identidad de género.',
            en: 'Your age, sex and, if you wish to say, your gender identity.',
          },
        },
        {
          id: 'desca.B.2',
          ref: 'B.2',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿Se identifica como parte de un pueblo indígena o afrodescendiente? ¿Cuál? ¿Qué idioma habla en casa?',
            en: 'Do you identify as part of an Indigenous or Afro-descendant people? Which one? What language do you speak at home?',
          },
        },
        {
          id: 'desca.B.3',
          ref: 'B.3',
          input: 'shortText',
          prompt: {
            es: '¿Cuál es su departamento o región de origen y dónde vivía al momento de los hechos? (sin dirección exacta)',
            en: 'What is your department or region of origin, and where were you living at the time of the events? (no exact address)',
          },
        },
        {
          id: 'desca.B.4',
          ref: 'B.4',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su ocupación y su nivel de estudios al momento de los hechos?',
            en: 'What was your occupation and level of education at the time of the events?',
          },
        },
        {
          id: 'desca.B.5',
          ref: 'B.5',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Cumplía alguno de estos roles?', en: 'Did you have any of these roles?' },
          choices: [
            { value: 'faith_leader', label: { es: 'Líder o miembro activo de una comunidad de fe', en: 'Leader or active member of a faith community' } },
            { value: 'hrd', label: { es: 'Defensor(a) de derechos humanos', en: 'Human rights defender' } },
            { value: 'journalist', label: { es: 'Periodista', en: 'Journalist' } },
            { value: 'student', label: { es: 'Estudiante', en: 'Student' } },
            { value: 'political_activist', label: { es: 'Activista u opositor(a) político(a)', en: 'Activist or political opponent' } },
            {
              value: 'community_leader',
              label: { es: 'Líder comunitario(a), indígena o campesino(a)', en: 'Community, Indigenous or peasant leader' },
            },
            { value: 'public_sector_worker', label: { es: 'Trabajador(a) del sector público', en: 'Public sector worker' } },
            { value: 'informal_worker', label: { es: 'Trabajador(a) informal o por cuenta propia', en: 'Informal or self-employed worker' } },
            { value: 'teacher_health_worker', label: { es: 'Docente o personal de salud', en: 'Teacher or health worker' } },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'desca.B.6',
          ref: 'B.6',
          input: 'longText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Tiene alguna discapacidad, enfermedad o condición que debamos tener en cuenta?',
            en: 'Do you have any disability, illness or condition we should take into account?',
          },
        },
        {
          id: 'desca.B.7',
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
      title: { es: 'Trabajo y condiciones laborales', en: 'Work and working conditions' },
      intro: { es: 'Protocolo de San Salvador, artículos 6 y 7.', en: 'Protocol of San Salvador, articles 6 and 7.' },
      questions: [
        {
          id: 'desca.C.1',
          ref: 'C.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Cuál es su situación laboral actual y cuál ha sido en los últimos tres años (empleo formal, informal, desempleo, despido)?',
            en: 'What is your current work situation, and what has it been over the last three years (formal job, informal work, unemployment, dismissal)?',
          },
        },
        {
          id: 'desca.C.2',
          ref: 'C.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Ha perdido un empleo o le han negado uno por razones políticas, religiosas u otras? Describa lo ocurrido.',
            en: 'Have you lost a job or been denied one for political, religious or other reasons? Describe what happened.',
          },
        },
        {
          id: 'desca.C.2.motivos',
          ref: 'C.2.motivos',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Por cuál de estos motivos cree que ocurrió?',
            en: 'For which of these reasons do you think it happened?',
          },
          choices: DISCRIMINATION_GROUNDS,
        },
        {
          id: 'desca.C.3',
          ref: 'C.3',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Le han exigido participar en actividades partidarias, marchas o aportes como condición para conservar el empleo?',
            en: 'Have you been required to take part in party activities, marches or contributions as a condition for keeping your job?',
          },
          choices: [...YES_NO_UNKNOWN],
        },
        {
          id: 'desca.C.4',
          ref: 'C.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'En su trabajo, ¿se cumplen el salario, la jornada y las condiciones de seguridad? ¿Le alcanza el ingreso para la canasta básica?',
            en: 'At your job, are wages, working hours and safety conditions respected? Is your income enough to cover the basic food basket?',
          },
        },
      ],
    },
    {
      id: 'D',
      title: { es: 'Derechos sindicales', en: 'Trade union rights' },
      intro: {
        es: 'Protocolo de San Salvador, artículo 8. Este derecho puede reclamarse directamente ante la Comisión Interamericana.',
        en: 'Protocol of San Salvador, article 8. This right can be claimed directly before the Inter-American Commission.',
      },
      questions: [
        {
          id: 'desca.D.1',
          ref: 'D.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Puede afiliarse libremente a un sindicato independiente? ¿Ha sufrido represalias por actividad sindical o gremial?',
            en: 'Can you freely join an independent trade union? Have you suffered reprisals for union or professional association activity?',
          },
        },
      ],
    },
    {
      id: 'E',
      title: { es: 'Seguridad social', en: 'Social security' },
      intro: { es: 'Protocolo de San Salvador, artículo 9.', en: 'Protocol of San Salvador, article 9.' },
      questions: [
        {
          id: 'desca.E.1',
          ref: 'E.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Está afiliado(a) al seguro social? ¿Ha perdido o le han suspendido una pensión o prestación? ¿Qué motivo le dieron?',
            en: 'Are you enrolled in social security? Have you lost a pension or benefit, or had one suspended? What reason were you given?',
          },
        },
        {
          id: 'desca.E.2',
          ref: 'E.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Han cambiado las cotizaciones, requisitos o montos de las pensiones en los últimos años? ¿Cómo le afectó?',
            en: 'Have pension contributions, requirements or amounts changed in recent years? How did this affect you?',
          },
          help: {
            es: 'Esto ayuda a mostrar si el Estado ha retrocedido en derechos que antes garantizaba.',
            en: 'This helps show whether the State has gone backwards on rights it used to guarantee.',
          },
        },
      ],
    },
    {
      id: 'F',
      title: { es: 'Salud', en: 'Health' },
      intro: { es: 'Protocolo de San Salvador, artículo 10.', en: 'Protocol of San Salvador, article 10.' },
      questions: [
        {
          id: 'desca.F.1',
          ref: 'F.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay un centro de salud cerca de donde vive? ¿Cuenta con personal, medicamentos y equipos?',
            en: 'Is there a health center near where you live? Does it have staff, medicines and equipment?',
          },
        },
        {
          id: 'desca.F.2',
          ref: 'F.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué tan fácil es llegar y ser atendido(a)? Cuéntenos sobre la distancia, el costo del transporte, los tiempos de espera y cualquier cobro indebido.',
            en: 'How easy is it to get there and be seen? Tell us about the distance, transport costs, waiting times and any improper charges.',
          },
        },
        {
          id: 'desca.F.3',
          ref: 'F.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Le han negado atención o medicamentos? ¿Le pidieron carné partidario o aval de estructuras locales?',
            en: 'Have you been denied care or medicines? Were you asked for a party membership card or approval from local party structures?',
          },
        },
        {
          id: 'desca.F.3.motivos',
          ref: 'F.3.motivos',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Por cuál de estos motivos cree que le negaron la atención?',
            en: 'For which of these reasons do you think you were denied care?',
          },
          choices: DISCRIMINATION_GROUNDS,
        },
        {
          id: 'desca.F.4',
          ref: 'F.4',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: 'Cuéntenos un ejemplo concreto reciente: fecha, lugar y qué ocurrió.',
            en: 'Tell us about a specific recent example: date, place and what happened.',
          },
        },
      ],
    },
    {
      id: 'G',
      title: { es: 'Alimentación y agua', en: 'Food and water' },
      intro: { es: 'Protocolo de San Salvador, artículo 12.', en: 'Protocol of San Salvador, article 12.' },
      questions: [
        {
          id: 'desca.G.1',
          ref: 'G.1',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: 'En los últimos tres meses, ¿algún miembro de su hogar dejó de comer o redujo comidas por falta de dinero?',
            en: 'In the last three months, did anyone in your household skip or cut back on meals for lack of money?',
          },
          choices: [
            { value: 'never', label: { es: 'Nunca', en: 'Never' } },
            { value: 'sometimes', label: { es: 'A veces', en: 'Sometimes' } },
            { value: 'often', label: { es: 'Con frecuencia', en: 'Often' } },
          ],
        },
        {
          id: 'desca.G.2',
          ref: 'G.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Sobre el agua: ¿cuántos días u horas tiene servicio? ¿Es potable? ¿Cuánto paga?',
            en: 'About water: how many days or hours do you have service? Is it safe to drink? How much do you pay?',
          },
        },
        {
          id: 'desca.G.3',
          ref: 'G.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Recibe o le han negado programas alimentarios o sociales? ¿Con qué criterios se entregan?',
            en: 'Do you receive food or social programs, or have you been denied them? On what criteria are they handed out?',
          },
        },
        {
          id: 'desca.G.3.motivos',
          ref: 'G.3.motivos',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si le negaron un programa, ¿por cuál de estos motivos cree que fue?',
            en: 'If you were denied a program, for which of these reasons do you think it was?',
          },
          choices: DISCRIMINATION_GROUNDS,
        },
      ],
    },
    {
      id: 'H',
      title: { es: 'Educación', en: 'Education' },
      intro: {
        es: 'Protocolo de San Salvador, artículo 13. Este derecho puede reclamarse directamente ante la Comisión Interamericana.',
        en: 'Protocol of San Salvador, article 13. This right can be claimed directly before the Inter-American Commission.',
      },
      questions: [
        {
          id: 'desca.H.1',
          ref: 'H.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay niños, niñas o jóvenes en su hogar que estén fuera del sistema educativo? ¿Por qué razones?',
            en: 'Are there children or young people in your household who are out of school? For what reasons?',
          },
        },
        {
          id: 'desca.H.2',
          ref: 'H.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Cómo son la disponibilidad y la calidad de la educación: docentes, libros, infraestructura y contenidos?',
            en: 'What are the availability and quality of education like: teachers, books, buildings and content?',
          },
        },
        {
          id: 'desca.H.3',
          ref: 'H.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Ha observado adoctrinamiento político, imposición de contenidos partidarios u obligación de asistir a actividades partidarias en escuelas o universidades?',
            en: 'Have you seen political indoctrination, imposed party content, or students being required to attend party activities in schools or universities?',
          },
        },
        {
          id: 'desca.H.4',
          ref: 'H.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Alguien de su hogar fue expulsado de una universidad, le negaron títulos o perdió su centro de estudios por cierre o confiscación?',
            en: 'Was anyone in your household expelled from a university, denied their degree, or did they lose their school or university because it was closed or confiscated?',
          },
        },
      ],
    },
    {
      id: 'I',
      title: { es: 'Vivienda y servicios básicos', en: 'Housing and basic services' },
      intro: {
        es: 'Protegidos mediante el artículo 26 de la Convención Americana.',
        en: 'Protected under article 26 of the American Convention.',
      },
      questions: [
        {
          id: 'desca.I.1',
          ref: 'I.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Cómo es su vivienda y qué acceso tiene a electricidad, saneamiento y recolección de basura? Indique cortes o fallas recientes con fechas.',
            en: 'What is your housing like, and what access do you have to electricity, sanitation and garbage collection? Mention recent outages or failures, with dates.',
          },
        },
        {
          id: 'desca.I.2',
          ref: 'I.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Ha enfrentado desalojos, amenazas de desalojo o pérdida de vivienda?',
            en: 'Have you faced evictions, threats of eviction or loss of your home?',
          },
        },
      ],
    },
    {
      id: 'J',
      title: { es: 'Cultura y medio ambiente', en: 'Culture and environment' },
      intro: { es: 'Protocolo de San Salvador, artículos 11 y 14.', en: 'Protocol of San Salvador, articles 11 and 14.' },
      questions: [
        {
          id: 'desca.J.1',
          ref: 'J.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Se han restringido actividades culturales, religiosas o tradicionales en su comunidad (fiestas patronales, procesiones, expresiones artísticas)?',
            en: 'Have cultural, religious or traditional activities been restricted in your community (patron saint festivities, processions, artistic expression)?',
          },
        },
        {
          id: 'desca.J.2',
          ref: 'J.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay problemas ambientales que afecten su salud o sus medios de vida?',
            en: 'Are there environmental problems affecting your health or your livelihood?',
          },
          help: {
            es: 'Si es así, también puede completar el formulario sobre derechos ambientales.',
            en: 'If so, you can also fill in the environmental rights form.',
          },
        },
      ],
    },
    {
      id: 'K',
      title: { es: 'Principios transversales', en: 'Cross-cutting principles' },
      intro: {
        es: 'Estas preguntas se refieren a todos los derechos anteriores.',
        en: 'These questions apply to all the rights above.',
      },
      questions: [
        {
          id: 'desca.K.1',
          ref: 'K.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Puede obtener información sobre servicios, presupuestos, requisitos de programas o estadísticas oficiales?',
            en: 'Can you obtain information about services, budgets, program requirements or official statistics?',
          },
        },
        {
          id: 'desca.K.2',
          ref: 'K.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Existen espacios para que la comunidad opine sobre los servicios públicos sin temor a represalias?',
            en: 'Are there spaces where the community can give its views on public services without fear of reprisals?',
          },
        },
        {
          id: 'desca.K.3',
          ref: 'K.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Ha presentado quejas porque le negaron un servicio o un derecho? ¿Ante quién y con qué resultado? Si no lo hizo, ¿qué se lo impidió?',
            en: 'Have you filed complaints because you were denied a service or a right? With whom, and with what result? If you did not, what prevented you?',
          },
        },
        {
          id: 'desca.K.4',
          ref: 'K.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Percibe diferencias en el acceso a servicios según la afiliación política, la zona (urbana o rural), el origen étnico u otros factores? Dé ejemplos.',
            en: 'Do you see differences in access to services depending on political affiliation, area (urban or rural), ethnic origin or other factors? Give examples.',
          },
        },
        {
          id: 'desca.K.5',
          ref: 'K.5',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: 'Comparado con hace cinco años, ¿el acceso y la calidad de estos servicios mejoraron, siguen igual o empeoraron?',
            en: 'Compared with five years ago, have access to and quality of these services improved, stayed the same or worsened?',
          },
          help: {
            es: 'El Estado no puede recortar estos derechos sin una justificación válida.',
            en: 'The State may not cut back these rights without valid justification.',
          },
          choices: [
            { value: 'improved', label: { es: 'Mejoraron', en: 'Improved' } },
            { value: 'same', label: { es: 'Igual', en: 'Same' } },
            { value: 'worsened', label: { es: 'Empeoraron', en: 'Worsened' } },
            { value: 'unknown', label: { es: 'No sabe', en: "Don't know" } },
          ],
        },
      ],
    },
    {
      id: 'L',
      title: { es: 'Ficha de observación comunitaria (opcional)', en: 'Community observation sheet (optional)' },
      intro: {
        es: 'Para completar por la persona documentadora mediante observación directa verificada.',
        en: 'To be completed by the documenter through verified direct observation.',
      },
      audience: 'staff',
      questions: [
        {
          id: 'desca.L.servicios',
          ref: 'L.servicios',
          input: 'table',
          audience: 'staff',
          prompt: { es: 'Servicios observados en la comunidad', en: 'Services observed in the community' },
          rowNoun: { es: 'servicio', en: 'service' },
          columns: [
            { id: 'service', label: { es: 'Servicio', en: 'Service' }, input: 'text' },
            {
              id: 'exists',
              label: { es: 'Existe en la comunidad', en: 'Exists in the community' },
              input: 'choice',
              choices: [
                { value: 'yes', label: { es: 'Sí', en: 'Yes' } },
                { value: 'no', label: { es: 'No', en: 'No' } },
              ],
            },
            { id: 'distance', label: { es: 'Distancia aproximada', en: 'Approximate distance' }, input: 'text' },
            { id: 'functioning', label: { es: 'Funcionamiento observado', en: 'Observed functioning' }, input: 'text' },
            { id: 'observed_on', label: { es: 'Fecha de observación', en: 'Date of observation' }, input: 'date' },
          ],
        },
      ],
    },
    {
      id: 'M',
      title: { es: 'Pruebas, testigos y recursos internos', en: 'Evidence, witnesses and domestic remedies' },
      questions: [
        {
          id: 'desca.M.1',
          ref: 'M.1',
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
          id: 'desca.M.2',
          ref: 'M.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay testigos que podrían declarar? Indique solo su relación con usted, no sus nombres.',
            en: 'Are there witnesses who could give a statement? Only say how they are related to you, not their names.',
          },
        },
        {
          id: 'desca.M.3',
          ref: 'M.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Se denunció ante alguna autoridad en Nicaragua? ¿Qué resultado tuvo?',
            en: 'Was this reported to any authority in Nicaragua? What was the result?',
          },
          help: {
            es: 'Esto ayuda a explicar ante organismos internacionales por qué no se pudo acudir a la justicia en Nicaragua.',
            en: 'This helps explain to international bodies why it was not possible to seek justice in Nicaragua.',
          },
        },
        {
          id: 'desca.M.3.impedimentos',
          ref: 'M.3.impedimentos',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: 'Si no se denunció, ¿qué lo impidió?', en: 'If it was not reported, what prevented it?' },
          choices: [
            { value: 'fear_reprisals', label: { es: 'Miedo a represalias', en: 'Fear of reprisals' } },
            { value: 'distrust_institutions', label: { es: 'Desconfianza en las instituciones', en: 'Distrust of institutions' } },
            { value: 'threatened', label: { es: 'Amenazas para no denunciar', en: 'Threats not to report' } },
            { value: 'abroad', label: { es: 'Estaba fuera del país', en: 'Was outside the country' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'desca.M.4',
          ref: 'M.4',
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
      id: 'N',
      title: { es: 'Daños, impactos y expectativas de reparación', en: 'Harm, impacts and expectations of reparation' },
      questions: [
        {
          id: 'desca.N.1',
          ref: 'N.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pérdidas materiales sufrió (ingresos, empleo, bienes, gastos)?',
            en: 'What material losses did you suffer (income, employment, property, expenses)?',
          },
        },
        {
          id: 'desca.N.2',
          ref: 'N.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Cómo afectaron los hechos su salud física y emocional, su familia, sus estudios, su comunidad o sus planes de vida?',
            en: 'How did the events affect your physical and emotional health, your family, your studies, your community or your life plans?',
          },
        },
        {
          id: 'desca.N.3',
          ref: 'N.3',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si algún día hubiera justicia, ¿qué sería lo más importante para usted?',
            en: 'If there were justice one day, what would matter most to you?',
          },
          choices: [
            { value: 'restitution', label: { es: 'Recuperar lo perdido', en: 'Recovering what was lost' } },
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
      id: 'O',
      title: { es: 'Cierre de la entrevista', en: 'Closing' },
      respondentTitle: { es: 'Para terminar', en: 'Before you finish' },
      questions: [
        { id: 'desca.O.1', ref: 'O.1', input: 'longText', prompt: { es: '¿Hay algo más que quiera agregar?', en: 'Is there anything else you would like to add?' } },
        {
          id: 'desca.O.2',
          ref: 'O.2',
          input: 'longText',
          prompt: { es: '¿Cómo se siente ahora, después de contar esto?', en: 'How do you feel now, after sharing this?' },
        },
        {
          id: 'desca.O.3',
          ref: 'O.3',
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
      id: 'P',
      title: { es: 'Observaciones de la persona entrevistadora', en: "Interviewer's observations" },
      intro: {
        es: 'Registre solo hechos observados, sin conclusiones sobre la veracidad del relato.',
        en: 'Record only observed facts, without conclusions about the truthfulness of the account.',
      },
      audience: 'staff',
      questions: [
        { id: 'desca.P.estado_emocional', ref: 'P.estado_emocional', input: 'longText', audience: 'staff', prompt: { es: 'Estado emocional observado', en: 'Observed emotional state' } },
        { id: 'desca.P.vacios', ref: 'P.vacios', input: 'longText', audience: 'staff', prompt: { es: 'Vacíos o variaciones del relato que conviene aclarar', en: 'Gaps or variations in the account that should be clarified' } },
        { id: 'desca.P.verificacion', ref: 'P.verificacion', input: 'longText', audience: 'staff', prompt: { es: 'Elementos que requieren verificación con otras fuentes', en: 'Elements requiring verification with other sources' } },
        { id: 'desca.P.mecanismos', ref: 'P.mecanismos', input: 'longText', audience: 'staff', prompt: { es: 'Mecanismos que podrían ser pertinentes', en: 'Mechanisms that may be relevant' } },
        { id: 'desca.P.seguimiento', ref: 'P.seguimiento', input: 'longText', audience: 'staff', prompt: { es: 'Seguimiento pendiente y responsable', en: 'Pending follow-up and person responsible' } },
      ],
    },
  ],
  standardsMap: [
    {
      sections: ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
      standard: 'Protocolo de San Salvador arts. 6 a 14; Convención Americana art. 26',
      use: { es: 'Contenido de cada derecho y elementos esenciales', en: 'Content of each right and its essential elements' },
    },
    {
      sections: ['K'],
      standard: 'Indicadores de progreso: principios transversales',
      use: { es: 'Igualdad, acceso a la justicia, información y participación', en: 'Equality, access to justice, information and participation' },
    },
    {
      sections: ['K'],
      standard: 'Protocolo de San Salvador arts. 1 y 19; prohibición de regresividad',
      use: { es: 'Comparación en el tiempo (progresividad)', en: 'Comparison over time (progressive realization)' },
    },
    {
      sections: ['L'],
      standard: 'Indicadores de resultado',
      use: { es: 'Observación verificada de servicios', en: 'Verified observation of services' },
    },
  ],
  mechanisms: [
    {
      name: { es: 'Comisión Interamericana y REDESCA', en: 'Inter-American Commission (IACHR) and REDESCA' },
      does: {
        es: 'Peticiones (art. 26 de la Convención Americana y arts. 8.1.a y 13 del Protocolo), audiencias temáticas e informes.',
        en: 'Petitions (art. 26 of the American Convention and arts. 8.1.a and 13 of the Protocol), thematic hearings and reports.',
      },
      notes: {
        es: 'Nicaragua es parte del Protocolo de San Salvador y de la Convención Americana.',
        en: 'Nicaragua is a party to the Protocol of San Salvador and the American Convention.',
      },
    },
    {
      name: { es: 'Grupo de Trabajo del Protocolo de San Salvador (GTPSS)', en: 'Working Group of the Protocol of San Salvador (WGPSS)' },
      does: {
        es: 'Análisis de los informes periódicos de los Estados mediante indicadores de progreso.',
        en: "Review of States' periodic reports using progress indicators.",
      },
      notes: {
        es: 'La información de la sociedad civil puede contrastar el informe estatal; verificar el ciclo de informes vigente.',
        en: "Civil society information can counter the State's report; check the current reporting cycle.",
      },
    },
    {
      name: { es: 'Comité de Derechos Económicos, Sociales y Culturales (ONU)', en: 'UN Committee on Economic, Social and Cultural Rights' },
      does: { es: 'Examen periódico del Estado.', en: 'Periodic review of the State.' },
      notes: {
        es: 'No recibe quejas individuales sobre Nicaragua, que no ha ratificado el Protocolo Facultativo; sí recibe informes alternativos.',
        en: 'It does not receive individual complaints about Nicaragua, which has not ratified the Optional Protocol; it does receive shadow reports.',
      },
    },
    {
      name: {
        es: 'Relatorías de la ONU (alimentación, salud, educación, vivienda, pobreza extrema)',
        en: 'UN Special Rapporteurs (food, health, education, housing, extreme poverty)',
      },
      does: { es: 'Comunicaciones y pronunciamientos.', en: 'Communications and public statements.' },
      notes: {
        es: 'No dependen de la ratificación de un tratado específico.',
        en: 'They do not depend on ratification of a specific treaty.',
      },
    },
  ],
  glossary: [
    {
      term: { es: 'DESCA', en: 'ESCER' },
      definition: {
        es: 'Derechos económicos, sociales, culturales y ambientales, como el trabajo, la salud, la educación, la alimentación, el agua, la vivienda y la cultura.',
        en: 'Economic, social, cultural and environmental rights, such as work, health, education, food, water, housing and culture.',
      },
    },
    {
      term: { es: 'Progresividad', en: 'Progressive realization' },
      definition: {
        es: 'Obligación del Estado de avanzar en la garantía de estos derechos y de no retroceder sin justificación.',
        en: 'The State’s obligation to keep advancing in guaranteeing these rights and not to go backwards without justification.',
      },
    },
    {
      term: { es: 'Indicador', en: 'Indicator' },
      definition: {
        es: 'Dato que permite medir si el Estado cumple sus obligaciones; puede ser estructural (leyes), de proceso (políticas y servicios) o de resultado (situación real de las personas).',
        en: 'A piece of data used to measure whether the State meets its obligations; it can be structural (laws), process (policies and services) or outcome (people’s actual situation).',
      },
    },
    {
      term: { es: 'Disponibilidad y accesibilidad', en: 'Availability and accessibility' },
      definition: {
        es: 'Que el servicio exista en cantidad suficiente y que todas las personas puedan usarlo sin barreras físicas, económicas ni discriminación.',
        en: 'That the service exists in sufficient quantity and that everyone can use it without physical or economic barriers or discrimination.',
      },
    },
  ],
} satisfies Instrument;
