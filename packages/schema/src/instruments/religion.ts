import type { Choice, Instrument, Question } from '../instrument';
import { COMMON_CONSENT, YES_NO, YES_WHICH_NO, ageSexGenderQuestions, indigenousQuestions } from './common';

const ch = (value: string, es: string, en: string, extra?: { specify?: true; exclusive?: true }): Choice => ({
  value,
  label: { es, en },
  ...extra,
});

/** Section E: one checklist per area ("ámbito") of the typology in Annex F. */
const typology = (key: string, es: string, en: string, choices: readonly Choice[]): Question => ({
  id: `religion.E.${key}`,
  ref: `E.${key}`,
  input: 'multi',
  tags: ['legal'],
  prompt: {
    es: `¿Ocurrió alguna de estas cosas? ${es}`,
    en: `Did any of these things happen? ${en}`,
  },
  help: {
    es: 'Marque todo lo que ocurrió. Puede dejarla en blanco.',
    en: 'Select everything that happened. You can leave it blank.',
  },
  choices,
});

export const religionInstrument = {
  id: 'religion',
  version: '2026-12-03.2',
  title: {
    es: 'Violaciones a la libertad de religión o de creencias',
    en: 'Violations of freedom of religion or belief',
  },
  summary: {
    es: 'Para líderes religiosos, miembros de comunidades de fe y testigos: prohibición de cultos, vigilancia de la predicación, control de donaciones, cierre de iglesias u obras sociales, destierro u otras presiones por su fe.',
    en: 'For religious leaders, members of faith communities and witnesses: bans on worship, surveillance of preaching, control of donations, closure of churches or social works, banishment or other pressure because of their faith.',
  },
  source: { file: '8- Cuestionario Libertad religiosa.pdf' },
  standards: [
    'Pacto Internacional de Derechos Civiles y Políticos (art. 18)',
    'Observación General 22 del Comité de Derechos Humanos',
    'Declaración de 1981 sobre la eliminación de todas las formas de intolerancia y discriminación fundadas en la religión o las convicciones',
    'Declaración Universal de Derechos Humanos (art. 18)',
    'Convención Americana sobre Derechos Humanos (arts. 12 y 16)',
  ],
  consent: [
    COMMON_CONSENT.internalUse,
    COMMON_CONSENT.anonymousPublic,
    {
      id: 'un_sr_religion',
      label: {
        es: 'Envío al Relator Especial de la ONU sobre la libertad de religión o de creencias',
        en: 'Submission to the UN Special Rapporteur on freedom of religion or belief',
      },
    },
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
        es: 'Envío al Grupo de Expertos de la ONU sobre Nicaragua u otros mecanismos de la ONU',
        en: 'Submission to the UN Group of Experts on Nicaragua or other UN mechanisms',
      },
    },
    {
      id: 'uscirf',
      label: {
        es: 'Envío a la Comisión de Libertad Religiosa Internacional de Estados Unidos (USCIRF) u organismos similares',
        en: 'Submission to the US Commission on International Religious Freedom (USCIRF) or similar bodies',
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
          id: 'religion.A.codigo',
          ref: 'A.codigo',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Código del testimonio', en: 'Testimony code' },
        },
        {
          id: 'religion.A.entrevistador',
          ref: 'A.entrevistador',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Alias de la persona entrevistadora', en: 'Interviewer alias' },
        },
        {
          id: 'religion.A.fecha_duracion',
          ref: 'A.fecha_duracion',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Fecha(s) y duración', en: 'Date(s) and duration' },
        },
        {
          id: 'religion.A.modalidad',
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
          id: 'religion.A.lugar',
          ref: 'A.lugar',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'País y lugar general de la entrevista', en: 'Country and general location of the interview' },
        },
        {
          id: 'religion.A.interprete',
          ref: 'A.interprete',
          input: 'single',
          audience: 'staff',
          prompt: { es: 'Idioma / intérprete', en: 'Language / interpreter' },
          choices: [ch('no', 'No', 'No'), ch('yes', 'Sí — alias', 'Yes — alias', { specify: true })],
        },
        {
          id: 'religion.A.relacion',
          ref: 'A.relacion',
          input: 'single',
          declinable: false,
          prompt: {
            es: '¿Cuál es su relación con los hechos que va a contar?',
            en: 'What is your relationship to the events you are going to describe?',
          },
          choices: [
            ch('directly_affected', 'Persona afectada directa', 'Directly affected person'),
            ch('family_member', 'Familiar', 'Family member'),
            ch('witness', 'Testigo', 'Witness'),
            ch('community_member', 'Miembro de la comunidad', 'Community member'),
            ch('other', 'Otra', 'Other', { specify: true }),
          ],
        },
        {
          id: 'religion.A.testimonio_previo',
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
      title: { es: 'Perfil de la persona entrevistada', en: 'Profile of the person interviewed' },
      respondentTitle: { es: 'Sobre usted', en: 'About you' },
      intro: {
        es: 'No escriba aquí su nombre ni sus datos de contacto; esos datos se guardan aparte.',
        en: 'Do not write your name or contact details here; those are stored separately.',
      },
      questions: [
        ...ageSexGenderQuestions('religion', 'B.1', ['sensitive']),
        ...indigenousQuestions('religion', 'B.2', ['legal']),
        {
          id: 'religion.B.3',
          ref: 'B.3',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su departamento o región de origen y de residencia al momento de los hechos?',
            en: 'What was your department or region of origin and of residence at the time of the events?',
          },
          help: { es: 'No indique la dirección exacta.', en: 'Do not give your exact address.' },
        },
        {
          id: 'religion.B.4',
          ref: 'B.4',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su ocupación y su nivel de estudios al momento de los hechos?',
            en: 'What were your occupation and level of education at the time of the events?',
          },
        },
        {
          id: 'religion.B.5',
          ref: 'B.5',
          input: 'multi',
          declinable: false,
          tags: ['legal'],
          prompt: { es: '¿Cumplía alguno de estos roles?', en: 'Did you have any of these roles?' },
          help: { es: 'Marque todos los que apliquen.', en: 'Select all that apply.' },
          choices: [
            ch('faith_leader', 'Líder o miembro activo de una comunidad de fe', 'Leader or active member of a faith community'),
            ch('hr_defender', 'Defensor(a) de derechos humanos', 'Human rights defender'),
            ch('journalist', 'Periodista', 'Journalist'),
            ch('student', 'Estudiante', 'Student'),
            ch('political_activist', 'Activista u opositor(a) político(a)', 'Political activist or opposition member'),
            ch('community_leader', 'Líder comunitario(a), indígena o campesino(a)', 'Community, Indigenous or peasant leader'),
            ch('clergy', 'Sacerdote, pastor(a), religiosa(o) o diácono', 'Priest, pastor, nun or monk, or deacon'),
            ch('lay_pastoral', 'Laico(a) con responsabilidad pastoral o catequista', 'Lay person with pastoral duties, or catechist'),
            ch(
              'religious_social_work',
              'Miembro de obra social o educativa religiosa',
              'Member of a religious social or educational work',
            ),
            ch('none', 'Ninguno', 'None', { exclusive: true }),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
        {
          id: 'religion.B.6',
          ref: 'B.6',
          input: 'single',
          choices: YES_WHICH_NO,
          tags: ['sensitive'],
          prompt: {
            es: '¿Tiene alguna discapacidad, enfermedad o condición que deba considerarse?',
            en: 'Do you have any disability, illness or condition that should be taken into account?',
          },
        },
        {
          id: 'religion.B.7',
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
      title: { es: 'Comunidad de fe y función de la persona', en: 'Faith community and your role in it' },
      questions: [
        {
          id: 'religion.C.1',
          ref: 'C.1',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Cuál es su denominación o filiación religiosa?',
            en: 'What is your religious denomination or affiliation?',
          },
          choices: [
            ch('catholic', 'Católica Romana', 'Roman Catholic'),
            {
              value: 'evangelical_protestant',
              label: { es: 'Evangélica o protestante', en: 'Evangelical or Protestant' },
              specify: true,
              specifyLabel: { es: '¿Qué iglesia o denominación?', en: 'Which church or denomination?' },
            },
            ch('moravian', 'Morava', 'Moravian'),
            ch('jehovahs_witness', 'Testigos de Jehová', 'Jehovah’s Witnesses'),
            ch('adventist', 'Adventista', 'Adventist'),
            ch('other', 'Otra', 'Other', { specify: true }),
          ],
        },
        {
          id: 'religion.C.2',
          ref: 'C.2',
          input: 'shortText',
          prompt: {
            es: '¿Cuál es el nombre de su parroquia, iglesia, congregación o grupo?',
            en: 'What is the name of your parish, church, congregation or group?',
          },
          help: {
            es: 'Escríbalo solo si autoriza que lo registremos. Puede dejarlo en blanco.',
            en: 'Write it only if you authorize us to record it. You can leave it blank.',
          },
        },
        {
          id: 'religion.C.3',
          ref: 'C.3',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué cargo o función tiene dentro de la comunidad y desde cuándo la ejerce?',
            en: 'What position or role do you have in the community, and since when?',
          },
        },
        {
          id: 'religion.C.4',
          ref: 'C.4',
          input: 'longText',
          prompt: {
            es: 'Describa las actividades pastorales y sociales de la comunidad: cultos, comunidades rurales atendidas, obras sociales, educación, medios.',
            en: 'Describe the community’s pastoral and social activities: services, rural communities served, social works, education, media.',
          },
          help: {
            es: 'Use las palabras de su tradición (parroquia, congregación, célula, misión, culto, misa).',
            en: 'Use the words of your own tradition (parish, congregation, cell group, mission, service, mass).',
          },
        },
      ],
    },
    {
      id: 'D',
      title: { es: 'Descripción de los hechos', en: 'What happened' },
      questions: [
        {
          id: 'religion.D.1',
          ref: 'D.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Cuéntenos qué ocurrió, desde el primer hecho que recuerde hasta hoy.',
            en: 'Tell us what happened, from the first event you remember until today.',
          },
          help: {
            es: 'Cuéntelo libremente. Si lo ocurrido incluye detención, malos tratos, tortura o desaparición, también puede completar el cuestionario sobre detención; si incluye confiscación de bienes, el de confiscaciones.',
            en: 'Tell it freely. If what happened includes detention, ill-treatment, torture or disappearance, you can also complete the detention questionnaire; if it includes confiscation of property, the confiscation one.',
          },
        },
        {
          id: 'religion.D.fecha',
          ref: 'D.fecha',
          input: 'date',
          prompt: { es: '¿En qué fecha ocurrió el hecho principal?', en: 'On what date did the main event happen?' },
        },
        {
          id: 'religion.D.continuo',
          ref: 'D.continuo',
          input: 'single',
          prompt: { es: '¿El hostigamiento es continuo?', en: 'Is the harassment ongoing?' },
          help: {
            es: 'Muchas restricciones se prolongan en el tiempo; nos interesa todo el periodo, no solo el último incidente.',
            en: 'Many restrictions go on over time; we are interested in the whole period, not only the latest incident.',
          },
          choices: YES_NO,
        },
        {
          id: 'religion.D.inicio',
          ref: 'D.inicio',
          input: 'date',
          showIf: { question: 'religion.D.continuo', is: 'yes' },
          prompt: { es: '¿Desde cuándo, aproximadamente?', en: 'Since about when?' },
        },
        {
          id: 'religion.D.frecuencia',
          ref: 'D.frecuencia',
          input: 'single',
          prompt: { es: '¿Con qué frecuencia ocurren los hechos?', en: 'How often do the events happen?' },
          choices: [
            ch('daily', 'Diaria', 'Daily'),
            ch('weekly', 'Semanal', 'Weekly'),
            ch('monthly', 'Mensual', 'Monthly'),
            ch('sporadic', 'Esporádica', 'Sporadically'),
          ],
        },
        {
          id: 'religion.D.lugar',
          ref: 'D.lugar',
          input: 'shortText',
          prompt: {
            es: '¿En qué departamento o región y municipio ocurrió?',
            en: 'In which department or region, and municipality, did it happen?',
          },
        },
        {
          id: 'religion.D.tipo_lugar',
          ref: 'D.tipo_lugar',
          input: 'single',
          prompt: { es: '¿En qué tipo de lugar?', en: 'In what kind of place?' },
          choices: [
            ch('temple', 'Templo', 'Place of worship'),
            ch('parish_house', 'Casa pastoral o cural', 'Pastor’s or parish house'),
            ch('home', 'Vivienda', 'Home'),
            ch('road_checkpoint', 'Camino o retén', 'Road or checkpoint'),
            ch('police_station', 'Estación policial', 'Police station'),
            ch('public_space', 'Espacio público', 'Public space'),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
      ],
    },
    {
      id: 'E',
      title: { es: 'Tipología de la violación', en: 'Type of violation' },
      respondentTitle: { es: 'Qué tipo de hechos fueron', en: 'What kind of events they were' },
      intro: {
        es: 'Marque lo que le ocurrió a usted o a su comunidad. Un mismo hecho puede tener varias formas.',
        en: 'Select what happened to you or your community. A single event can take several forms.',
      },
      questions: [
        typology('libertad', 'Libertad e integridad personal', 'Personal liberty and integrity', [
          ch('arbitrary_detention', 'Detención arbitraria', 'Arbitrary detention'),
          ch('precautionary_measures', 'Imposición de medidas cautelares', 'Imposition of precautionary measures'),
          ch(
            'measures_changed_or_tightened',
            'Cambio o agravamiento de medida cautelar',
            'Change or tightening of a precautionary measure',
          ),
          ch('threats', 'Amenazas', 'Threats'),
          ch('siege_surveillance', 'Asedio o vigilancia', 'Siege or surveillance'),
          ch(
            'assault_torture_disappearance',
            'Agresión física, tortura o desaparición',
            'Physical assault, torture or disappearance',
          ),
        ]),
        typology('culto', 'Culto y manifestación de la fe', 'Worship and expression of faith', [
          ch(
            'activities_banned',
            'Prohibición o cancelación de actividades religiosas',
            'Religious activities banned or cancelled',
          ),
          ch('worship_outside_temple_restricted', 'Restricción del culto fuera del templo', 'Worship outside the place of worship restricted'),
          ch('preaching_surveilled_censored', 'Vigilancia o censura de la predicación', 'Preaching monitored or censored'),
          ch(
            'symbols_materials_restricted',
            'Restricción de símbolos o materiales religiosos',
            'Religious symbols or materials restricted',
          ),
          ch('worship_place_attacked', 'Ataque o profanación de lugares de culto', 'Places of worship attacked or desecrated'),
        ]),
        typology('organizacion', 'Organización, bienes y recursos', 'Organization, property and resources', [
          ch('legal_status_cancelled', 'Cancelación de personería jurídica', 'Cancellation of legal status'),
          ch('property_confiscated', 'Confiscación u ocupación de bienes', 'Confiscation or occupation of property'),
          ch(
            'donations_controlled',
            'Control de donaciones, remesas y contabilidad',
            'Control of donations, remittances and accounts',
          ),
          ch('social_works_closed', 'Cierre o restricción de obras sociales', 'Social works closed or restricted'),
        ]),
        typology('liderazgo', 'Liderazgo y movilidad', 'Leadership and movement', [
          ch('banishment_expulsion', 'Destierro o expulsión', 'Banishment or expulsion'),
          ch('entry_denied', 'Prohibición de ingreso al país', 'Barred from entering the country'),
          ch('denationalization', 'Desnacionalización', 'Deprivation of nationality'),
          ch(
            'leader_training_restricted',
            'Restricción para formar o nombrar líderes',
            'Restrictions on training or appointing leaders',
          ),
        ]),
        typology('discriminacion', 'Discriminación y coerción', 'Discrimination and coercion', [
          ch('pressure_to_align', 'Presión para alinearse con el partido de gobierno', 'Pressure to align with the ruling party'),
          ch(
            'structure_infiltrated',
            'Imposición o infiltración en la estructura religiosa',
            'Imposition on or infiltration of the religious structure',
          ),
          ch('pressure_on_faithful', 'Presión sobre los fieles', 'Pressure on the faithful'),
          ch('public_stigmatization', 'Estigmatización pública', 'Public stigmatization'),
        ]),
      ],
    },
    {
      id: 'F',
      title: { es: 'Detalle de las restricciones impuestas', en: 'Details of the restrictions imposed' },
      questions: [
        {
          id: 'religion.F.1',
          ref: 'F.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Si le impusieron medidas cautelares: ¿cuáles, desde cuándo, con qué frecuencia debe presentarse, ante qué unidad y quién las impuso?',
            en: 'If precautionary measures were imposed on you: which ones, since when, how often must you report, to which unit, and who imposed them?',
          },
        },
        {
          id: 'religion.F.2',
          ref: 'F.2',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Las medidas fueron ordenadas por un juez o impuestas directamente por la policía?',
            en: 'Were the measures ordered by a judge or imposed directly by the police?',
          },
          help: {
            es: 'Esto es clave para valorar si las restricciones fueron legales.',
            en: 'This is key to assessing whether the restrictions were lawful.',
          },
          choices: [
            ch('court_order', 'Orden judicial', 'Court order'),
            ch('police_without_written_order', 'Policía sin orden escrita', 'Police without a written order'),
            ch('other_authority', 'Otra autoridad', 'Another authority', { specify: true }),
          ],
        },
        {
          id: 'religion.F.2.documento',
          ref: 'F.2.documento',
          input: 'single',
          tags: ['legal'],
          prompt: { es: '¿Recibió algún documento escrito?', en: 'Did you receive any written document?' },
          choices: YES_NO,
        },
        {
          id: 'religion.F.3',
          ref: 'F.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Si le exigieron controlar donaciones, remesas o contabilidad: ¿qué datos debe reportar (nombres de donantes, país, montos), con qué frecuencia y ante quién?',
            en: 'If you were required to control donations, remittances or accounts: what data must you report (donor names, country, amounts), how often, and to whom?',
          },
          help: {
            es: 'Pedir y recibir contribuciones voluntarias es parte de la libertad religiosa (Declaración de 1981, art. 6 f).',
            en: 'Requesting and receiving voluntary contributions is part of freedom of religion (1981 Declaration, art. 6(f)).',
          },
        },
        {
          id: 'religion.F.4',
          ref: 'F.4',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Sobre qué temas le preguntaron en los interrogatorios?',
            en: 'What topics were you asked about in interrogations?',
          },
          help: { es: 'Marque todos los que apliquen.', en: 'Select all that apply.' },
          choices: [
            ch('sermon_content', 'Contenido de sermones', 'Content of sermons'),
            ch('service_attendees', 'Asistentes a los cultos', 'Who attends services'),
            ch('remittances_donations', 'Remesas y donaciones', 'Remittances and donations'),
            ch('links_exiles_prisoners', 'Vínculos con personas exiliadas o presas', 'Links with exiled or imprisoned people'),
            ch('protests_2018', 'Participación en las protestas de 2018', 'Taking part in the 2018 protests'),
            ch('activities_outside_temple', 'Actividades fuera del templo', 'Activities outside the place of worship'),
            ch('religious_symbols_materials', 'Símbolos o materiales religiosos', 'Religious symbols or materials'),
            ch(
              'links_other_churches_abroad',
              'Vínculos con otras iglesias o con el extranjero',
              'Links with other churches or abroad',
            ),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
      ],
    },
    {
      id: 'G',
      title: { es: 'Fundamento invocado por las autoridades', en: 'Grounds invoked by the authorities' },
      questions: [
        {
          id: 'religion.G.1',
          ref: 'G.1',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Las autoridades citaron alguna ley o acusación? ¿Cuál?',
            en: 'Did the authorities cite any law or charge? Which one?',
          },
          choices: [
            ch('money_laundering_laws', 'Leyes contra el lavado de activos', 'Anti-money-laundering laws'),
            ch('foreign_agents_law', 'Ley de Regulación de Agentes Extranjeros', 'Foreign Agents Regulation Law'),
            ch('law_1055', 'Ley 1055 (traición a la patria)', 'Law 1055 (treason)'),
            ch('cybercrime_law', 'Ley Especial de Ciberdelitos', 'Special Cybercrime Law'),
            ch('no_law_cited', 'No citaron ninguna ley', 'They did not cite any law', { exclusive: true }),
            ch('other', 'Otra', 'Other', { specify: true }),
          ],
        },
        {
          id: 'religion.G.2',
          ref: 'G.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Le dieron alguna razón de seguridad, orden o salud pública para la restricción?',
            en: 'Were you given any reason of public safety, order or health for the restriction?',
          },
          help: {
            es: 'Una restricción a la libertad religiosa solo es válida si está prevista en la ley, persigue uno de esos fines y es necesaria y proporcional.',
            en: 'A restriction on freedom of religion is only valid if it is set out in law, pursues one of those aims, and is necessary and proportionate.',
          },
        },
      ],
    },
    {
      id: 'H',
      title: { es: 'Impacto en la comunidad de fe', en: 'Impact on the faith community' },
      questions: [
        {
          id: 'religion.H.1',
          ref: 'H.1',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Cómo afectaron los hechos a la comunidad?',
            en: 'How did the events affect the community?',
          },
          help: { es: 'Marque todos los que apliquen.', en: 'Select all that apply.' },
          choices: [
            ch('attendance_declined', 'Disminución de la asistencia', 'Lower attendance'),
            ch('services_suspended', 'Suspensión de cultos o sacramentos', 'Services or sacraments suspended'),
            ch('rural_without_pastoral_care', 'Comunidades rurales sin atención pastoral', 'Rural communities left without pastoral care'),
            ch('social_works_closed', 'Cierre de obras sociales', 'Social works closed'),
            ch('self_censorship', 'Autocensura en la predicación', 'Self-censorship in preaching'),
            ch('fear_among_faithful', 'Miedo de los fieles', 'Fear among the faithful'),
            ch('members_left_country', 'Salida del país de líderes o miembros', 'Leaders or members left the country'),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
        {
          id: 'religion.H.1.descripcion',
          ref: 'H.1.descripcion',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Describa cómo afectaron los hechos a la comunidad.',
            en: 'Describe how the events affected the community.',
          },
        },
        {
          id: 'religion.H.2',
          ref: 'H.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Se han visto afectadas otras iglesias o comunidades de fe de la misma zona? ¿Cuáles y de qué forma?',
            en: 'Have other churches or faith communities in the same area been affected? Which ones, and how?',
          },
        },
      ],
    },
    {
      id: 'I',
      title: { es: 'Riesgo actual', en: 'Current risk' },
      questions: [
        {
          id: 'religion.I.1',
          ref: 'I.1',
          input: 'single',
          tags: ['legal'],
          prompt: { es: '¿Cómo describiría el riesgo hoy?', en: 'How would you describe the risk today?' },
          choices: [
            ch(
              'active_threat',
              'Amenaza activa: siguen las medidas, la vigilancia, las citaciones o las amenazas',
              'Active threat: the measures, surveillance, summonses or threats continue',
            ),
            ch(
              'intermittent_threat',
              'Amenaza intermitente: los hechos se repiten de vez en cuando, con periodos sin incidentes',
              'Intermittent threat: the events recur now and then, with periods without incidents',
            ),
            ch(
              'one_off',
              'Hecho puntual: ocurrió una vez y no hay señales de que continúe',
              'One-off event: it happened once and there are no signs it will continue',
            ),
            ch(
              'undetermined',
              'Indeterminada: no hay información suficiente para valorarlo',
              'Undetermined: there is not enough information to judge',
            ),
          ],
        },
        {
          id: 'religion.I.2',
          ref: 'I.2',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Cuál es la fuente principal de la información que nos da?',
            en: 'What is the main source of the information you are giving us?',
          },
          choices: [
            ch('affected_person', 'Persona afectada', 'The affected person'),
            ch('faith_community_member', 'Integrante de la comunidad de fe', 'A member of the faith community'),
            ch('external_religious_source', 'Fuente religiosa externa', 'An outside religious source'),
            ch('other', 'Otra', 'Other', { specify: true }),
          ],
        },
      ],
    },
    {
      id: 'J',
      title: { es: 'Caracterización de los presuntos responsables', en: 'Description of the alleged perpetrators' },
      intro: {
        es: 'Distinga lo que usted vio o escuchó directamente de lo que supo por otras personas.',
        en: 'Distinguish what you saw or heard directly from what you learned from others.',
      },
      questions: [
        {
          id: 'religion.J.responsables',
          ref: 'J.responsables',
          input: 'table',
          prompt: {
            es: '¿Quiénes son las personas que considera responsables?',
            en: 'Who are the people you consider responsible?',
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
              label: { es: 'Fuente del conocimiento', en: 'Source of knowledge' },
              input: 'choice',
              choices: [
                ch('direct', 'Lo vio o escuchó directamente', 'Saw or heard it directly'),
                ch('third_party', 'Lo supo por otras personas', 'Learned it from others'),
              ],
            },
          ],
        },
        {
          id: 'religion.J.1',
          ref: 'J.1',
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
      id: 'K',
      title: { es: 'Pruebas, testigos y recursos internos', en: 'Evidence, witnesses and domestic remedies' },
      questions: [
        {
          id: 'religion.K.1',
          ref: 'K.1',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Qué pruebas o documentos existen?', en: 'What evidence or documents exist?' },
          help: {
            es: 'Si los tiene, podrá añadirlos al final, en el paso de pruebas.',
            en: 'If you have them, you can add them at the end, in the evidence step.',
          },
          choices: [
            ch('official_documents', 'Documentos oficiales o judiciales', 'Official or court documents'),
            ch('photos_videos', 'Fotografías o videos', 'Photographs or videos'),
            ch('messages', 'Mensajes o comunicaciones', 'Messages or communications'),
            ch('medical_records', 'Constancias médicas', 'Medical records'),
            ch('media_posts', 'Publicaciones en medios o redes', 'Media or social media posts'),
            ch('witnesses', 'Testigos', 'Witnesses'),
            ch('none', 'Ninguno', 'None', { exclusive: true }),
          ],
        },
        {
          id: 'religion.K.2',
          ref: 'K.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay testigos que podrían declarar? Indique solo su relación con usted, no sus nombres.',
            en: 'Are there witnesses who could give a statement? Give only their relationship to you, not their names.',
          },
        },
        {
          id: 'religion.K.3',
          ref: 'K.3',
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
          id: 'religion.K.3.impedimentos',
          ref: 'K.3.impedimentos',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: 'Si no se denunció, ¿qué lo impidió?', en: 'If it was not reported, what prevented it?' },
          choices: [
            ch('fear_of_reprisals', 'Miedo a represalias', 'Fear of reprisals'),
            ch('distrust_institutions', 'Desconfianza en las instituciones', 'Distrust of the institutions'),
            ch('threatened_not_to_report', 'Amenazas para no denunciar', 'Threats not to report'),
            ch('outside_country', 'Estaba fuera del país', 'You were outside the country'),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
        {
          id: 'religion.K.4',
          ref: 'K.4',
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
      id: 'L',
      title: { es: 'Daños, impactos y expectativas de reparación', en: 'Harm, impacts and expectations of reparation' },
      questions: [
        {
          id: 'religion.L.1',
          ref: 'L.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pérdidas materiales sufrió (ingresos, empleo, bienes, gastos)?',
            en: 'What material losses did you suffer (income, employment, property, expenses)?',
          },
        },
        {
          id: 'religion.L.2',
          ref: 'L.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Cómo afectaron los hechos su salud física y emocional, su familia, sus estudios, su comunidad o sus planes de vida?',
            en: 'How did the events affect your physical and emotional health, your family, your studies, your community or your life plans?',
          },
        },
        {
          id: 'religion.L.3',
          ref: 'L.3',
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
            ch('punishment', 'Sanción a los responsables', 'Punishment of those responsible'),
            ch('non_repetition', 'Que no vuelva a ocurrir', 'That it never happens again'),
            ch('other', 'Otro', 'Other', { specify: true }),
          ],
        },
      ],
    },
    {
      id: 'M',
      title: { es: 'Cierre de la entrevista', en: 'Closing' },
      respondentTitle: { es: 'Para terminar', en: 'Before you finish' },
      questions: [
        {
          id: 'religion.M.1',
          ref: 'M.1',
          input: 'longText',
          prompt: { es: '¿Hay algo más que quiera agregar?', en: 'Is there anything else you would like to add?' },
        },
        {
          id: 'religion.M.2',
          ref: 'M.2',
          input: 'longText',
          prompt: {
            es: '¿Cómo se siente ahora, después de contar lo ocurrido?',
            en: 'How do you feel now, after telling what happened?',
          },
        },
        {
          id: 'religion.M.3',
          ref: 'M.3',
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
            ch('migration', 'Trámites migratorios', 'Immigration procedures'),
            ch('humanitarian', 'Ayuda humanitaria', 'Humanitarian aid'),
            ch('none', 'Ninguna', 'None', { exclusive: true }),
          ],
        },
      ],
    },
    {
      id: 'N',
      title: { es: 'Observaciones de la persona entrevistadora', en: "Interviewer's observations" },
      intro: {
        es: 'Registre solo hechos observados, sin conclusiones sobre la veracidad del relato.',
        en: 'Record only observed facts, with no conclusions about the truthfulness of the account.',
      },
      audience: 'staff',
      questions: [
        {
          id: 'religion.N.estado_emocional',
          ref: 'N.estado_emocional',
          input: 'longText',
          prompt: { es: 'Estado emocional observado', en: 'Observed emotional state' },
        },
        {
          id: 'religion.N.vacios',
          ref: 'N.vacios',
          input: 'longText',
          prompt: {
            es: 'Vacíos o variaciones del relato que conviene aclarar',
            en: 'Gaps or variations in the account that should be clarified',
          },
        },
        {
          id: 'religion.N.verificacion',
          ref: 'N.verificacion',
          input: 'longText',
          prompt: {
            es: 'Elementos que requieren verificación con otras fuentes',
            en: 'Elements requiring verification with other sources',
          },
        },
        {
          id: 'religion.N.mecanismos',
          ref: 'N.mecanismos',
          input: 'longText',
          prompt: { es: 'Mecanismos que podrían ser pertinentes', en: 'Mechanisms that could be relevant' },
        },
        {
          id: 'religion.N.seguimiento',
          ref: 'N.seguimiento',
          input: 'longText',
          prompt: { es: 'Seguimiento pendiente y responsable', en: 'Pending follow-up and person responsible' },
        },
      ],
    },
  ],
  standardsMap: [
    {
      sections: ['C', 'D'],
      standard: 'PIDCP art. 18; Convención Americana art. 12',
      use: {
        es: 'Titularidad y contexto de la manifestación de la fe',
        en: 'Who holds the right, and the context in which the faith is expressed',
      },
    },
    {
      sections: ['E'],
      standard: 'Declaración de 1981 art. 6; Observación General 22',
      use: { es: 'Modalidades de la violación', en: 'Forms of the violation' },
    },
    {
      sections: ['F', 'G'],
      standard: 'PIDCP art. 18.3; Observación General 22 (limitaciones estrictas)',
      use: {
        es: 'Legalidad, necesidad y proporcionalidad de las restricciones',
        en: 'Legality, necessity and proportionality of the restrictions',
      },
    },
    {
      sections: ['H'],
      standard: 'Convención Americana arts. 12 y 16; PIDCP art. 27',
      use: { es: 'Dimensión colectiva de la libertad religiosa', en: 'Collective dimension of freedom of religion' },
    },
    {
      sections: ['I'],
      standard: 'Criterios de medidas cautelares y llamamientos urgentes',
      use: { es: 'Valoración del riesgo', en: 'Risk assessment' },
    },
  ],
  mechanisms: [
    {
      name: {
        es: 'Relator Especial de la ONU sobre la libertad de religión o de creencias',
        en: 'UN Special Rapporteur on freedom of religion or belief',
      },
      does: { es: 'Comunicaciones al Estado y llamamientos urgentes.', en: 'Communications to the State and urgent appeals.' },
      notes: {
        es: 'No depende de la ratificación de un tratado específico.',
        en: 'It does not depend on ratification of a specific treaty.',
      },
    },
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
        es: 'Detenciones por ejercer la libertad religiosa (categorías II y V).',
        en: 'Detentions for exercising freedom of religion (categories II and V).',
      },
      notes: { es: 'No exige agotar recursos internos.', en: 'Exhaustion of domestic remedies is not required.' },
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
      name: { es: 'USCIRF (Estados Unidos)', en: 'USCIRF (United States)' },
      does: {
        es: 'Comisión del Gobierno estadounidense que recibe información y recomienda políticas.',
        en: 'US Government commission that receives information and recommends policy.',
      },
      notes: {
        es: 'No es un mecanismo jurídico de denuncia, pero su informe anual influye en la política exterior.',
        en: 'It is not a legal complaints mechanism, but its annual report influences foreign policy.',
      },
    },
  ],
  glossary: [
    {
      term: { es: 'Libertad religiosa', en: 'Freedom of religion' },
      definition: {
        es: 'El derecho a tener, cambiar o no tener una religión y a practicarla solo o en comunidad, en público o en privado.',
        en: 'The right to have, change or not have a religion, and to practice it alone or in community, in public or in private.',
      },
    },
    {
      term: { es: 'Manifestación de la fe', en: 'Expression of faith' },
      definition: {
        es: 'Las formas de expresar la religión: culto, ritos, procesiones, enseñanza, predicación y obras sociales.',
        en: 'The ways a religion is expressed: worship, rites, processions, teaching, preaching and social works.',
      },
    },
    {
      term: { es: 'Medida cautelar policial', en: 'Police-imposed precautionary measure' },
      definition: {
        es: 'Restricción impuesta por la policía (por ejemplo, firmar cada semana) que, sin orden judicial, carece de base legal.',
        en: 'A restriction imposed by the police (for example, signing in every week) that has no legal basis without a court order.',
      },
    },
    {
      term: { es: 'Personería jurídica', en: 'Legal status' },
      definition: {
        es: 'Reconocimiento legal que permite a una iglesia u organización tener bienes, cuentas y contratos.',
        en: 'Legal recognition that allows a church or organization to hold property, accounts and contracts.',
      },
    },
    {
      term: { es: 'Destierro', en: 'Banishment' },
      definition: {
        es: 'Expulsión de una persona nicaragüense de su propio país.',
        en: 'Expulsion of a Nicaraguan person from their own country.',
      },
    },
  ],
} satisfies Instrument;
