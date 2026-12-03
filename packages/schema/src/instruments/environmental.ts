import type { Instrument } from '../instrument';
import { COMMON_CONSENT, YES_NO_UNKNOWN } from './common';

export const environmentalInstrument = {
  id: 'environmental',
  version: '2026-12-03',
  title: {
    es: 'Afectaciones a derechos ambientales y a personas defensoras del ambiente',
    en: 'Harm to environmental rights and to environmental defenders',
  },
  summary: {
    es: 'Para personas o comunidades afectadas por minería, tala, invasiones, contaminación u otros daños al ambiente y al territorio, o por ataques a quienes los defienden.',
    en: 'For people or communities harmed by mining, logging, land invasions, pollution or other damage to the environment and their territory, or by attacks on those who defend them.',
  },
  source: {
    file: 'PDF1-Cuestionario sobre derechos ambientales.pdf',
  },
  standards: [
    'Acuerdo de Escazú',
    'Corte IDH, Opinión Consultiva OC-23/17',
    'Protocolo de San Salvador, art. 11',
    'Convenio 169 de la OIT',
    'Convención Americana sobre Derechos Humanos, arts. 4, 5, 21, 23 y 26',
    'Asamblea General ONU, Res. 76/300 (2022)',
    'Principios Marco sobre los derechos humanos y el medio ambiente (2018)',
  ],
  consent: [
    COMMON_CONSENT.internalUse,
    COMMON_CONSENT.anonymousPublic,
    {
      id: 'iachr_redesca',
      label: {
        es: 'Envío a la Comisión Interamericana (petición, medidas cautelares o REDESCA)',
        en: 'Submission to the Inter-American Commission (petition, precautionary measures or REDESCA)',
      },
    },
    {
      id: 'un_special_rapporteurs',
      label: {
        es: 'Envío a relatorías de la ONU (medio ambiente, pueblos indígenas, personas defensoras)',
        en: 'Submission to UN Special Rapporteurs (environment, Indigenous peoples, human rights defenders)',
      },
    },
    {
      id: 'escazu_committee',
      label: {
        es: 'Envío al Comité de Apoyo a la Aplicación y el Cumplimiento del Acuerdo de Escazú',
        en: 'Submission to the Committee to Support Implementation and Compliance of the Escazú Agreement',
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
          id: 'environmental.A.codigo',
          ref: 'A.codigo',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Código del testimonio', en: 'Testimony code' },
        },
        {
          id: 'environmental.A.alias_entrevistador',
          ref: 'A.alias_entrevistador',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Alias de la persona entrevistadora', en: 'Interviewer alias' },
        },
        {
          id: 'environmental.A.fecha_duracion',
          ref: 'A.fecha_duracion',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Fecha(s) y duración', en: 'Date(s) and duration' },
        },
        {
          id: 'environmental.A.modalidad',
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
          id: 'environmental.A.lugar',
          ref: 'A.lugar',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'País y lugar general de la entrevista', en: 'Country and general location of the interview' },
        },
        {
          id: 'environmental.A.interprete',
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
          id: 'environmental.A.relacion',
          ref: 'A.relacion',
          input: 'single',
          prompt: {
            es: '¿Cuál es su relación con los hechos?',
            en: 'What is your relationship to the events?',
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
          id: 'environmental.A.testimonio_previo',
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
        es: 'No escriba aquí su nombre ni sus datos de contacto; se piden aparte y se guardan por separado.',
        en: 'Do not write your name or contact details here; they are requested and stored separately.',
      },
      questions: [
        {
          id: 'environmental.B.1',
          ref: 'B.1',
          input: 'shortText',
          tags: ['sensitive'],
          prompt: {
            es: 'Su edad, sexo y, si desea indicarlo, su identidad de género.',
            en: 'Your age, sex and, if you wish to say, your gender identity.',
          },
        },
        {
          id: 'environmental.B.2',
          ref: 'B.2',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿Se identifica como parte de un pueblo indígena o afrodescendiente? ¿Cuál? ¿Qué idioma habla en casa?',
            en: 'Do you identify as part of an Indigenous or Afro-descendant people? Which one? What language do you speak at home?',
          },
        },
        {
          id: 'environmental.B.3',
          ref: 'B.3',
          input: 'shortText',
          prompt: {
            es: '¿De qué departamento o región es usted y dónde vivía cuando ocurrieron los hechos? (sin dirección exacta)',
            en: 'Which department or region are you from, and where were you living when the events happened? (no exact address)',
          },
        },
        {
          id: 'environmental.B.4',
          ref: 'B.4',
          input: 'shortText',
          prompt: {
            es: '¿Cuál era su ocupación y su nivel de estudios cuando ocurrieron los hechos?',
            en: 'What was your occupation and level of education when the events happened?',
          },
        },
        {
          id: 'environmental.B.5',
          ref: 'B.5',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Cumplía alguno de estos roles?', en: 'Did you have any of these roles?' },
          choices: [
            { value: 'faith_leader', label: { es: 'Líder o miembro activo de una comunidad de fe', en: 'Leader or active member of a faith community' } },
            { value: 'hrd', label: { es: 'Defensor(a) de derechos humanos', en: 'Human rights defender' } },
            { value: 'journalist', label: { es: 'Periodista', en: 'Journalist' } },
            { value: 'student', label: { es: 'Estudiante', en: 'Student' } },
            { value: 'activist', label: { es: 'Activista u opositor(a) político(a)', en: 'Activist or political opponent' } },
            { value: 'community_leader', label: { es: 'Líder comunitario(a), indígena o campesino(a)', en: 'Community, Indigenous or peasant leader' } },
            { value: 'environmental_defender', label: { es: 'Guardabosque o defensor(a) ambiental', en: 'Forest ranger or environmental defender' } },
            { value: 'territorial_authority', label: { es: 'Autoridad comunal o territorial', en: 'Communal or territorial authority' } },
            { value: 'producer_fisher', label: { es: 'Productor(a) o pescador(a)', en: 'Farmer or fisher' } },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'environmental.B.6',
          ref: 'B.6',
          input: 'longText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Tiene alguna discapacidad, enfermedad o condición que deba considerarse?',
            en: 'Do you have any disability, illness or condition that should be taken into account?',
          },
        },
        {
          id: 'environmental.B.7',
          ref: 'B.7',
          input: 'shortText',
          prompt: {
            es: '¿En qué país vive actualmente y, si está fuera de Nicaragua, cuál es su situación migratoria?',
            en: 'Which country do you live in now and, if you are outside Nicaragua, what is your immigration status?',
          },
        },
      ],
    },
    {
      id: 'C',
      title: { es: 'Comunidad y territorio afectado', en: 'Affected community and territory' },
      questions: [
        {
          id: 'environmental.C.1',
          ref: 'C.1',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: 'Departamento o región, municipio y nombre del territorio o comunidad.',
            en: 'Department or region, municipality, and name of the territory or community.',
          },
          help: {
            es: 'Escriba el nombre de la comunidad solo si la comunidad autoriza registrarlo.',
            en: 'Write the community’s name only if the community authorizes recording it.',
          },
        },
        {
          id: 'environmental.C.2',
          ref: 'C.2',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Se trata de un territorio indígena o afrodescendiente titulado, en proceso de titulación o reclamado?',
            en: 'Is it an Indigenous or Afro-descendant territory that is titled, in the process of titling, or claimed?',
          },
          choices: [
            { value: 'titled', label: { es: 'Titulado', en: 'Titled' } },
            { value: 'in_process', label: { es: 'En proceso', en: 'In process' } },
            { value: 'claimed_untitled', label: { es: 'Reclamado sin título', en: 'Claimed without title' } },
            { value: 'not_applicable', label: { es: 'No aplica', en: 'Not applicable' } },
          ],
        },
        {
          id: 'environmental.C.3',
          ref: 'C.3',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿El lugar está dentro de un área protegida o reserva (por ejemplo, Indio Maíz o Bosawás)?',
            en: 'Is the place inside a protected area or reserve (for example, Indio Maíz or Bosawás)?',
          },
          choices: YES_NO_UNKNOWN,
        },
        {
          id: 'environmental.C.4',
          ref: 'C.4',
          input: 'longText',
          prompt: {
            es: 'Describa la comunidad: número aproximado de familias, principales medios de vida (agricultura, pesca, caza, bosque, comercio) y fuentes de agua.',
            en: 'Describe the community: approximate number of families, main livelihoods (farming, fishing, hunting, forest, trade) and water sources.',
          },
        },
      ],
    },
    {
      id: 'D',
      title: { es: 'Actividad o hecho que causa la afectación', en: 'Activity or event causing the harm' },
      questions: [
        {
          id: 'environmental.D.1',
          ref: 'D.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Cuéntenos qué está ocurriendo en el territorio y desde cuándo.',
            en: 'Tell us what is happening in the territory and since when.',
          },
        },
        {
          id: 'environmental.D.2',
          ref: 'D.2',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Qué tipo de actividad o hecho es?', en: 'What type of activity or event is it?' },
          choices: [
            { value: 'mining', label: { es: 'Minería (concesión o extracción)', en: 'Mining (concession or extraction)' } },
            { value: 'logging', label: { es: 'Tala o comercio ilegal de madera', en: 'Illegal logging or timber trade' } },
            { value: 'cattle_ranching', label: { es: 'Ganadería extensiva', en: 'Extensive cattle ranching' } },
            { value: 'settler_invasion', label: { es: 'Invasión de colonos', en: 'Invasion by settlers' } },
            { value: 'monoculture', label: { es: 'Monocultivos o agroindustria', en: 'Monocultures or agribusiness' } },
            { value: 'megaproject', label: { es: 'Infraestructura o megaproyecto', en: 'Infrastructure or megaproject' } },
            { value: 'pollution', label: { es: 'Contaminación de agua o suelo', en: 'Water or soil pollution' } },
            { value: 'fires', label: { es: 'Incendios', en: 'Fires' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'environmental.D.3',
          ref: 'D.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Quién realiza la actividad? Indique, si lo sabe, el nombre de la empresa, el origen de su capital, la institución del Estado involucrada o el grupo de personas.',
            en: 'Who is carrying out the activity? If you know, give the company’s name, where its capital comes from, the State institution involved, or the group of people.',
          },
        },
        {
          id: 'environmental.D.4',
          ref: 'D.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Sabe si existe una concesión, permiso, licencia o contrato otorgado por el Estado? ¿Quién lo otorgó y cuándo?',
            en: 'Do you know whether there is a concession, permit, license or contract granted by the State? Who granted it, and when?',
          },
        },
        {
          id: 'environmental.D.5',
          ref: 'D.5',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Hay presencia de personas armadas, policía o ejército acompañando la actividad?',
            en: 'Are armed people, police or the army present alongside the activity?',
          },
          choices: YES_NO_UNKNOWN,
        },
      ],
    },
    {
      id: 'E',
      title: { es: 'Impactos ambientales observados', en: 'Observed environmental impacts' },
      questions: [
        {
          id: 'environmental.E.1',
          ref: 'E.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Describa los cambios que ha observado en ríos, lagunas, pozos, suelos, bosque, animales y aire (color u olor del agua, peces muertos, deforestación, ruido, polvo).',
            en: 'Describe the changes you have seen in rivers, lagoons, wells, soil, forest, animals and air (color or smell of the water, dead fish, deforestation, noise, dust).',
          },
        },
        {
          id: 'environmental.E.2',
          ref: 'E.2',
          input: 'longText',
          prompt: {
            es: '¿Desde cuándo observa estos cambios y cómo han evolucionado?',
            en: 'Since when have you seen these changes, and how have they developed?',
          },
        },
        {
          id: 'environmental.E.3',
          ref: 'E.3',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Existen fotografías, videos, muestras o mapas que muestren el daño?',
            en: 'Are there photographs, videos, samples or maps that show the damage?',
          },
          help: {
            es: 'Si los tiene, podrá entregarlos de forma segura más adelante.',
            en: 'If you have them, you will be able to hand them over securely later.',
          },
          choices: YES_NO_UNKNOWN,
        },
      ],
    },
    {
      id: 'F',
      title: { es: 'Impactos en otros derechos', en: 'Impacts on other rights' },
      questions: [
        {
          id: 'environmental.F.1',
          ref: 'F.1',
          input: 'longText',
          tags: ['health', 'legal'],
          prompt: {
            es: 'Salud: ¿han aparecido enfermedades de la piel, diarreas, problemas respiratorios u otros síntomas en personas o animales? ¿Desde cuándo y cuántas personas aproximadamente?',
            en: 'Health: have skin diseases, diarrhea, breathing problems or other symptoms appeared in people or animals? Since when, and about how many people?',
          },
        },
        {
          id: 'environmental.F.2',
          ref: 'F.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Agua y alimentación: ¿se ha reducido el acceso a agua limpia, pesca, caza, cultivos o alimentos tradicionales?',
            en: 'Water and food: has access to clean water, fishing, hunting, crops or traditional foods been reduced?',
          },
        },
        {
          id: 'environmental.F.3',
          ref: 'F.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Vivienda y territorio: ¿hay familias que han perdido tierras o viviendas, o que han tenido que desplazarse?',
            en: 'Housing and territory: have families lost land or homes, or had to leave?',
          },
        },
        {
          id: 'environmental.F.4',
          ref: 'F.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Cultura y espiritualidad: ¿se han afectado lugares sagrados, cementerios o prácticas culturales?',
            en: 'Culture and spirituality: have sacred sites, cemeteries or cultural practices been affected?',
          },
        },
      ],
    },
    {
      id: 'G',
      title: { es: 'Acceso a la información ambiental', en: 'Access to environmental information' },
      questions: [
        {
          id: 'environmental.G.1',
          ref: 'G.1',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿La comunidad recibió información sobre el proyecto o actividad antes de que comenzara (estudio de impacto ambiental, permisos, riesgos)?',
            en: 'Did the community receive information about the project or activity before it began (environmental impact assessment, permits, risks)?',
          },
          help: {
            es: 'El Acuerdo de Escazú reconoce el derecho de las comunidades a recibir esta información.',
            en: 'The Escazú Agreement recognizes communities’ right to receive this information.',
          },
          choices: YES_NO_UNKNOWN,
        },
        {
          id: 'environmental.G.2',
          ref: 'G.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Alguien solicitó esa información a una autoridad (MARENA, alcaldía, gobierno regional)? ¿Qué respuesta recibió?',
            en: 'Did anyone request that information from an authority (MARENA, municipal government, regional government)? What response did they get?',
          },
        },
      ],
    },
    {
      id: 'H',
      title: { es: 'Participación y consulta previa', en: 'Participation and prior consultation' },
      questions: [
        {
          id: 'environmental.H.1',
          ref: 'H.1',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Se realizó una consulta previa, libre e informada con la comunidad o sus autoridades tradicionales?',
            en: 'Was free, prior and informed consultation carried out with the community or its traditional authorities?',
          },
          help: {
            es: 'Los pueblos indígenas y afrodescendientes tienen derecho a ser consultados antes de que se apruebe un proyecto que les afecte.',
            en: 'Indigenous and Afro-descendant peoples have the right to be consulted before a project that affects them is approved.',
          },
          choices: [
            { value: 'adequate', label: { es: 'Sí, adecuada', en: 'Yes, adequate' } },
            { value: 'incomplete_or_pressured', label: { es: 'Sí, pero sin información completa o bajo presión', en: 'Yes, but without full information or under pressure' } },
            { value: 'imposed_authorities', label: { es: 'Se consultó a autoridades impuestas por el Estado', en: 'Authorities imposed by the State were consulted' } },
            { value: 'none', label: { es: 'No hubo consulta', en: 'There was no consultation' } },
          ],
        },
        {
          id: 'environmental.H.2',
          ref: 'H.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Describa cómo se desarrolló la consulta o la reunión, quiénes participaron, en qué idioma y si la comunidad pudo oponerse.',
            en: 'Describe how the consultation or meeting went, who took part, in what language, and whether the community was able to object.',
          },
        },
        {
          id: 'environmental.H.3',
          ref: 'H.3',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Las autoridades tradicionales legítimas fueron reemplazadas o desconocidas por el Estado?',
            en: 'Were the legitimate traditional authorities replaced or disregarded by the State?',
          },
          choices: YES_NO_UNKNOWN,
        },
      ],
    },
    {
      id: 'I',
      title: { es: 'Acceso a la justicia ambiental', en: 'Access to environmental justice' },
      questions: [
        {
          id: 'environmental.I.1',
          ref: 'I.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿La comunidad denunció el daño ante alguna autoridad (MARENA, Procuraduría Ambiental, Fiscalía, juzgado, gobierno regional)? ¿Qué ocurrió?',
            en: 'Did the community report the damage to any authority (MARENA, Environmental Attorney’s Office, Public Prosecutor’s Office, a court, regional government)? What happened?',
          },
        },
        {
          id: 'environmental.I.2',
          ref: 'I.2',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Quienes denunciaron sufrieron represalias?',
            en: 'Did those who reported it suffer reprisals?',
          },
          choices: YES_NO_UNKNOWN,
        },
      ],
    },
    {
      id: 'J',
      title: {
        es: 'Ataques contra personas defensoras del ambiente y del territorio',
        en: 'Attacks on defenders of the environment and territory',
      },
      questions: [
        {
          id: 'environmental.J.1',
          ref: 'J.1',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Personas de la comunidad que defienden el territorio o el ambiente han sufrido alguna de estas situaciones?',
            en: 'Have community members who defend the territory or the environment experienced any of these situations?',
          },
          help: {
            es: 'Si hubo detención o tortura, puede documentarlo también en un formulario específico.',
            en: 'If there was detention or torture, you can also document it in a specific form.',
          },
          choices: [
            { value: 'threats', label: { es: 'Amenazas', en: 'Threats' } },
            { value: 'harassment', label: { es: 'Hostigamiento o vigilancia', en: 'Harassment or surveillance' } },
            { value: 'smear_campaigns', label: { es: 'Campañas de desprestigio', en: 'Smear campaigns' } },
            { value: 'detention', label: { es: 'Detención o criminalización', en: 'Detention or criminalization' } },
            { value: 'physical_attacks', label: { es: 'Agresiones físicas', en: 'Physical attacks' } },
            { value: 'killing', label: { es: 'Asesinato', en: 'Killing' } },
            { value: 'disappearance', label: { es: 'Desaparición', en: 'Disappearance' } },
            { value: 'forced_displacement', label: { es: 'Desplazamiento forzado', en: 'Forced displacement' } },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'environmental.J.2',
          ref: 'J.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Describa los hechos, las fechas aproximadas y quiénes participaron.',
            en: 'Describe what happened, the approximate dates, and who took part.',
          },
        },
        {
          id: 'environmental.J.3',
          ref: 'J.3',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Estas personas cuentan con medidas de protección de la CIDH o de la Corte IDH?',
            en: 'Do these people have protection measures from the IACHR or the Inter-American Court?',
          },
          choices: YES_NO_UNKNOWN,
        },
      ],
    },
    {
      id: 'K',
      title: {
        es: 'Caracterización de los presuntos responsables (Estado, empresas y terceros)',
        en: 'Alleged perpetrators (State, companies and third parties)',
      },
      intro: {
        es: 'Indique qué vio o escuchó usted directamente y qué supo por otras personas.',
        en: 'Indicate what you saw or heard yourself and what you learned from others.',
      },
      questions: [
        {
          id: 'environmental.K.responsables',
          ref: 'K.responsables',
          input: 'table',
          tags: ['legal'],
          prompt: {
            es: '¿Quiénes son los presuntos responsables?',
            en: 'Who are the alleged perpetrators?',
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
            { id: 'source', label: { es: 'Fuente del conocimiento', en: 'How you know this' }, input: 'text' },
          ],
        },
        {
          id: 'environmental.K.1',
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
          id: 'environmental.L.1',
          ref: 'L.1',
          input: 'multi',
          tags: ['legal'],
          prompt: { es: '¿Qué pruebas o documentos existen?', en: 'What evidence or documents exist?' },
          choices: [
            { value: 'official_documents', label: { es: 'Documentos oficiales o judiciales', en: 'Official or court documents' } },
            { value: 'photos_videos', label: { es: 'Fotografías o videos', en: 'Photographs or videos' } },
            { value: 'messages', label: { es: 'Mensajes o comunicaciones', en: 'Messages or communications' } },
            { value: 'medical_records', label: { es: 'Constancias médicas', en: 'Medical records' } },
            { value: 'media', label: { es: 'Publicaciones en medios o redes', en: 'Media or social media posts' } },
            { value: 'witnesses', label: { es: 'Testigos', en: 'Witnesses' } },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
          ],
        },
        {
          id: 'environmental.L.2',
          ref: 'L.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay testigos que podrían declarar? Indique solo su relación con usted, no sus nombres.',
            en: 'Are there witnesses who could give a statement? Give only their relationship to you, not their names.',
          },
        },
        {
          id: 'environmental.L.3',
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
          id: 'environmental.L.3.impedimentos',
          ref: 'L.3.impedimentos',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si no se denunció, ¿qué lo impidió?',
            en: 'If it was not reported, what prevented it?',
          },
          choices: [
            { value: 'fear_reprisals', label: { es: 'Miedo a represalias', en: 'Fear of reprisals' } },
            { value: 'distrust', label: { es: 'Desconfianza en las instituciones', en: 'Distrust of the institutions' } },
            { value: 'threatened', label: { es: 'Amenazas para no denunciar', en: 'Threats not to report' } },
            { value: 'abroad', label: { es: 'Estaba fuera del país', en: 'Was outside the country' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'environmental.L.4',
          ref: 'L.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿El caso ya fue presentado ante algún organismo internacional? ¿Cuenta con medidas cautelares o provisionales?',
            en: 'Has the case already been submitted to any international body? Does it have precautionary or provisional measures?',
          },
        },
      ],
    },
    {
      id: 'M',
      title: { es: 'Daños, impactos y expectativas de reparación', en: 'Harm, impacts and expectations of reparation' },
      questions: [
        {
          id: 'environmental.M.1',
          ref: 'M.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pérdidas materiales sufrió (ingresos, empleo, bienes, gastos)?',
            en: 'What material losses did you suffer (income, employment, property, expenses)?',
          },
        },
        {
          id: 'environmental.M.2',
          ref: 'M.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Cómo afectaron los hechos su salud física y emocional, su familia, sus estudios, su comunidad o sus planes de vida?',
            en: 'How did the events affect your physical and emotional health, your family, your studies, your community or your life plans?',
          },
        },
        {
          id: 'environmental.M.3',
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
            { value: 'truth', label: { es: 'Reconocimiento público de la verdad', en: 'Public acknowledgment of the truth' } },
            { value: 'sanctions', label: { es: 'Sanción a los responsables', en: 'Punishment of those responsible' } },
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
          id: 'environmental.N.1',
          ref: 'N.1',
          input: 'longText',
          prompt: { es: '¿Hay algo más que quiera agregar?', en: 'Is there anything else you would like to add?' },
        },
        {
          id: 'environmental.N.2',
          ref: 'N.2',
          input: 'longText',
          prompt: {
            es: '¿Cómo se siente ahora, después de compartir su relato?',
            en: 'How do you feel now, after sharing your account?',
          },
        },
        {
          id: 'environmental.N.3',
          ref: 'N.3',
          input: 'multi',
          prompt: {
            es: '¿Necesita ahora alguno de estos apoyos?',
            en: 'Do you need any of this support now?',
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
      id: 'O',
      title: { es: 'Observaciones de la persona entrevistadora', en: 'Interviewer observations' },
      intro: {
        es: 'Registre solo hechos observados, sin conclusiones sobre la veracidad del relato.',
        en: 'Record only observed facts, with no conclusions about the truthfulness of the account.',
      },
      audience: 'staff',
      questions: [
        {
          id: 'environmental.O.estado_emocional',
          ref: 'O.estado_emocional',
          input: 'longText',
          prompt: { es: 'Estado emocional observado', en: 'Observed emotional state' },
        },
        {
          id: 'environmental.O.vacios',
          ref: 'O.vacios',
          input: 'longText',
          prompt: { es: 'Vacíos o variaciones del relato que conviene aclarar', en: 'Gaps or variations in the account to clarify' },
        },
        {
          id: 'environmental.O.verificacion',
          ref: 'O.verificacion',
          input: 'longText',
          prompt: { es: 'Elementos que requieren verificación con otras fuentes', en: 'Elements requiring verification with other sources' },
        },
        {
          id: 'environmental.O.mecanismos',
          ref: 'O.mecanismos',
          input: 'longText',
          prompt: { es: 'Mecanismos que podrían ser pertinentes', en: 'Mechanisms that may be relevant' },
        },
        {
          id: 'environmental.O.seguimiento',
          ref: 'O.seguimiento',
          input: 'longText',
          prompt: { es: 'Seguimiento pendiente y responsable', en: 'Pending follow-up and person responsible' },
        },
      ],
    },
  ],
  standardsMap: [
    {
      sections: ['C', 'D', 'E'],
      standard: 'OC-23/17; Protocolo de San Salvador art. 11',
      use: { es: 'Determinar el daño ambiental y su origen', en: 'Establish the environmental harm and its source' },
    },
    {
      sections: ['F'],
      standard: 'Convención Americana arts. 4, 5, 21 y 26; Convenio 169',
      use: { es: 'Vincular el daño con otros derechos', en: 'Link the harm to other rights' },
    },
    {
      sections: ['G', 'H', 'I'],
      standard: 'Acuerdo de Escazú arts. 5, 7 y 8; Convenio 169 art. 6',
      use: { es: 'Derechos de acceso y consulta previa', en: 'Access rights and prior consultation' },
    },
    {
      sections: ['J'],
      standard: 'Acuerdo de Escazú art. 9',
      use: { es: 'Protección de personas defensoras', en: 'Protection of defenders' },
    },
    {
      sections: ['K', 'L', 'M'],
      standard: 'Principios 60/147; requisitos de admisibilidad',
      use: { es: 'Responsabilidad, prueba y reparación', en: 'Responsibility, evidence and reparation' },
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
        en: 'It remains competent: Nicaragua denounced the OAS Charter but not the American Convention, whose obligations remain in force.',
      },
    },
    {
      name: { es: 'Relatoría Especial DESCA (REDESCA) de la CIDH', en: 'IACHR Special Rapporteurship on ESCER (REDESCA)' },
      does: {
        es: 'Seguimiento de derechos económicos, sociales, culturales y ambientales.',
        en: 'Monitoring of economic, social, cultural and environmental rights.',
      },
      notes: {
        es: 'Puede recibir información para informes, audiencias y comunicados.',
        en: 'Can receive information for reports, hearings and press releases.',
      },
    },
    {
      name: {
        es: 'Relatorías de la ONU (medio ambiente, pueblos indígenas, personas defensoras, sustancias tóxicas)',
        en: 'UN Special Rapporteurs (environment, Indigenous peoples, human rights defenders, toxic substances)',
      },
      does: {
        es: 'Comunicaciones a Estados y empresas, y llamamientos urgentes.',
        en: 'Communications to States and companies, and urgent appeals.',
      },
      notes: {
        es: 'No dependen de la ratificación de un tratado específico.',
        en: 'They do not depend on ratification of a specific treaty.',
      },
    },
    {
      name: {
        es: 'Comité de Apoyo a la Aplicación y el Cumplimiento del Acuerdo de Escazú',
        en: 'Committee to Support Implementation and Compliance of the Escazú Agreement',
      },
      does: { es: 'Cumplimiento del Acuerdo por los Estados parte.', en: 'Compliance with the Agreement by States parties.' },
      notes: {
        es: 'Nicaragua es Estado parte. Verificar el procedimiento vigente para comunicaciones del público.',
        en: 'Nicaragua is a State party. Check the current procedure for communications from the public.',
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
  ],
  glossary: [
    {
      term: { es: 'Medio ambiente sano', en: 'Healthy environment' },
      definition: {
        es: 'El derecho a vivir en un entorno con agua, aire, suelos y bosques que permitan una vida digna.',
        en: 'The right to live in surroundings whose water, air, soil and forests allow a life with dignity.',
      },
    },
    {
      term: { es: 'Consulta previa, libre e informada', en: 'Free, prior and informed consultation' },
      definition: {
        es: 'El derecho de los pueblos indígenas y afrodescendientes a ser consultados, con información completa, sin presiones y antes de que se apruebe un proyecto que los afecte.',
        en: 'The right of Indigenous and Afro-descendant peoples to be consulted, with full information, without pressure, and before any project affecting them is approved.',
      },
    },
    {
      term: { es: 'Concesión', en: 'Concession' },
      definition: {
        es: 'Permiso que el Estado otorga a una empresa o persona para explotar recursos naturales en un área determinada.',
        en: 'Permission the State grants a company or person to exploit natural resources in a given area.',
      },
    },
    {
      term: { es: 'Estudio de impacto ambiental', en: 'Environmental impact assessment' },
      definition: {
        es: 'Estudio que debe realizarse antes de un proyecto para conocer los daños que puede causar y cómo evitarlos.',
        en: 'A study that must be done before a project to understand the harm it may cause and how to avoid it.',
      },
    },
    {
      term: { es: 'Persona defensora ambiental', en: 'Environmental defender' },
      definition: {
        es: 'Quien protege el ambiente o el territorio de forma pacífica, como guardabosques, líderes comunitarios o ambientalistas.',
        en: 'Someone who peacefully protects the environment or territory, such as forest rangers, community leaders or environmentalists.',
      },
    },
  ],
} satisfies Instrument;
