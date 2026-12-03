import type { Instrument } from '../instrument';
import { COMMON_CONSENT, YES_NO_UNKNOWN } from './common';

export const genderInstrument = {
  id: 'gender',
  version: '2026-12-03',
  title: {
    es: 'Violencia por razones de género en el contexto de la represión',
    en: 'Gender-based violence in the context of repression',
  },
  summary: {
    es: 'Para mujeres, niñas y personas LGBTIQ+ que sufrieron violencia sexual, humillaciones, castigos a través de su familia, violencia digital u otra violencia por razones de género ligada a la represión.',
    en: 'For women, girls and LGBTIQ+ people who suffered sexual violence, humiliation, punishment through their family, online abuse or other gender-based violence linked to repression.',
  },
  source: {
    file: 'PDF3- Violencia de genero.pdf',
  },
  standards: [
    'CEDAW y su Recomendación general 35',
    'Convención de Belém do Pará',
    'Código Murad',
    'Protocolo de Estambul',
    'Reglas de Bangkok',
    'Principios de Yogyakarta',
    'Opinión Consultiva OC-24/17 de la Corte IDH',
  ],
  consent: [
    COMMON_CONSENT.internalUse,
    COMMON_CONSENT.anonymousPublic,
    {
      id: 'iachr',
      label: {
        es: 'Envío a la Comisión Interamericana (petición por Convención Americana y Belém do Pará, o medidas cautelares)',
        en: 'Submission to the Inter-American Commission on Human Rights (petition under the American Convention and the Belém do Pará Convention, or precautionary measures)',
      },
    },
    {
      id: 'un_sr_vaw',
      label: {
        es: 'Envío a la Relatora Especial de la ONU sobre la violencia contra la mujer u otros mecanismos de la ONU',
        en: 'Submission to the UN Special Rapporteur on violence against women or other UN mechanisms',
      },
    },
    {
      id: 'un_ghren',
      label: {
        es: 'Envío al Grupo de Expertos de la ONU sobre Nicaragua',
        en: 'Submission to the UN Group of Human Rights Experts on Nicaragua',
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
      title: { es: 'Datos de control de la entrevista', en: 'Interview record' },
      respondentTitle: { es: 'Sobre su relato', en: 'About your account' },
      questions: [
        {
          id: 'gender.A.codigo',
          ref: 'A.codigo',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Código del testimonio', en: 'Testimony code' },
        },
        {
          id: 'gender.A.alias_entrevistadora',
          ref: 'A.alias_entrevistadora',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Alias de la persona entrevistadora', en: 'Interviewer alias' },
        },
        {
          id: 'gender.A.fecha_duracion',
          ref: 'A.fecha_duracion',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'Fecha(s) y duración', en: 'Date(s) and duration' },
        },
        {
          id: 'gender.A.modalidad',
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
          id: 'gender.A.pais_lugar',
          ref: 'A.pais_lugar',
          input: 'shortText',
          audience: 'staff',
          prompt: { es: 'País y lugar general de la entrevista', en: 'Country and general location of the interview' },
        },
        {
          id: 'gender.A.interprete',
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
          id: 'gender.A.relacion',
          ref: 'A.relacion',
          input: 'single',
          prompt: {
            es: '¿Cuál es su relación con los hechos que va a relatar?',
            en: 'What is your relationship to the events you are going to describe?',
          },
          choices: [
            { value: 'directly_affected', label: { es: 'Soy la persona afectada directa', en: 'I am the person directly affected' } },
            { value: 'relative', label: { es: 'Familiar', en: 'Relative' } },
            { value: 'witness', label: { es: 'Testigo', en: 'Witness' } },
            { value: 'community_member', label: { es: 'Miembro de la comunidad', en: 'Community member' } },
            { value: 'other', label: { es: 'Otra', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'gender.A.testimonio_previo',
          ref: 'A.testimonio_previo',
          input: 'single',
          prompt: {
            es: '¿Ha dado testimonio a otras organizaciones o mecanismos?',
            en: 'Have you given testimony to other organizations or mechanisms?',
          },
          help: {
            es: 'Nos ayuda a no pedirle que repita su relato innecesariamente.',
            en: 'This helps us avoid asking you to repeat your account unnecessarily.',
          },
          choices: [
            { value: 'no', label: { es: 'No', en: 'No' } },
            { value: 'yes', label: { es: 'Sí — ¿a cuáles?', en: 'Yes — which ones?' }, specify: true },
          ],
        },
      ],
    },
    {
      id: 'B',
      title: { es: 'Perfil de la persona entrevistada', en: 'About you' },
      respondentTitle: { es: 'Sobre usted', en: 'About you' },
      intro: {
        es: 'No escriba aquí su nombre ni datos de contacto; esos se guardan aparte, de forma reservada.',
        en: 'Do not write your name or contact details here; those are stored separately and confidentially.',
      },
      questions: [
        {
          id: 'gender.B.1',
          ref: 'B.1',
          input: 'shortText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Cuál es su edad, su sexo y, si desea indicarla, su identidad de género?',
            en: 'What are your age and sex and, if you wish to say, your gender identity?',
          },
        },
        {
          id: 'gender.B.2',
          ref: 'B.2',
          input: 'shortText',
          tags: ['legal'],
          prompt: {
            es: '¿Se identifica como parte de un pueblo indígena o afrodescendiente? ¿Cuál? ¿Qué idioma habla en casa?',
            en: 'Do you identify as part of an Indigenous or Afro-descendant people? Which one? What language do you speak at home?',
          },
        },
        {
          id: 'gender.B.3',
          ref: 'B.3',
          input: 'shortText',
          prompt: {
            es: '¿De qué departamento o región es usted y dónde vivía cuando ocurrieron los hechos? (sin dirección exacta)',
            en: 'Which department or region are you from, and where were you living when the events happened? (no exact address)',
          },
        },
        {
          id: 'gender.B.4',
          ref: 'B.4',
          input: 'shortText',
          prompt: {
            es: '¿A qué se dedicaba y qué nivel de estudios tenía cuando ocurrieron los hechos?',
            en: 'What was your occupation and level of education when the events happened?',
          },
        },
        {
          id: 'gender.B.5',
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
            { value: 'women_rights_defender', label: { es: 'Defensora feminista o de derechos de las mujeres', en: "Feminist or women's rights defender" } },
            { value: 'relative_of_victim', label: { es: 'Madre o familiar de persona presa o asesinada', en: 'Mother or relative of a person imprisoned or killed' } },
            { value: 'lgbtiq_activist', label: { es: 'Persona LGBTIQ+ activista', en: 'LGBTIQ+ activist' } },
            { value: 'none', label: { es: 'Ninguno', en: 'None' }, exclusive: true },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'gender.B.6',
          ref: 'B.6',
          input: 'longText',
          tags: ['sensitive'],
          prompt: {
            es: '¿Tiene alguna discapacidad, enfermedad o condición que deba considerarse?',
            en: 'Do you have any disability, illness or condition that should be taken into account?',
          },
        },
        {
          id: 'gender.B.7',
          ref: 'B.7',
          input: 'shortText',
          prompt: {
            es: 'Si está fuera de Nicaragua, ¿en qué país vive ahora y cuál es su situación migratoria?',
            en: 'If you are outside Nicaragua, which country do you live in now and what is your immigration status?',
          },
        },
        {
          id: 'gender.B.consentimiento_vs_registro',
          ref: 'B.consentimiento_vs_registro',
          input: 'single',
          tags: ['sensitive'],
          prompt: {
            es: '¿Autoriza a registrar información sobre violencia sexual?',
            en: 'Do you authorize us to record information about sexual violence?',
          },
          help: {
            es: 'La información sobre violencia sexual se guarda con un acceso aún más restringido.',
            en: 'Information about sexual violence is stored with even more restricted access.',
          },
          choices: [
            { value: 'yes', label: { es: 'Sí', en: 'Yes' } },
            { value: 'no', label: { es: 'No', en: 'No' } },
            { value: 'decide_later', label: { es: 'Lo decidiré después de la entrevista', en: 'I will decide after the interview' } },
          ],
        },
        {
          id: 'gender.B.consentimiento_vs_compartir',
          ref: 'B.consentimiento_vs_compartir',
          input: 'single',
          tags: ['sensitive'],
          prompt: {
            es: '¿Autoriza a compartir esa información con mecanismos internacionales?',
            en: 'Do you authorize us to share that information with international mechanisms?',
          },
          choices: [
            { value: 'yes_anonymous', label: { es: 'Sí, de forma anónima', en: 'Yes, anonymously' } },
            { value: 'yes_confidential_name', label: { es: 'Sí, con mi nombre en forma confidencial', en: 'Yes, with my name kept confidential' } },
            { value: 'no', label: { es: 'No', en: 'No' } },
          ],
        },
      ],
    },
    {
      id: 'C',
      title: { es: 'Contexto de los hechos', en: 'Context of the events' },
      questions: [
        {
          id: 'gender.C.1',
          ref: 'C.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: 'Cuénteme qué le ocurrió y en qué contexto (detención, allanamiento, retén, citación, en la calle, en línea, en el exilio).',
            en: 'Tell me what happened to you and in what context (detention, house raid, checkpoint, summons, in the street, online, in exile).',
          },
          help: {
            es: 'Cuente solo lo que desee y con sus propias palabras.',
            en: 'Share only what you want to, in your own words.',
          },
        },
        {
          id: 'gender.C.2',
          ref: 'C.2',
          input: 'single',
          tags: ['legal'],
          prompt: {
            es: '¿Los hechos ocurrieron estando bajo custodia del Estado?',
            en: 'Did the events happen while you were in State custody?',
          },
          help: {
            es: 'Si hubo detención o tortura, existe un formulario específico que también puede completar.',
            en: 'If there was detention or torture, there is a specific form you can also complete.',
          },
          choices: [...YES_NO_UNKNOWN],
        },
        {
          id: 'gender.C.3',
          ref: 'C.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué relación tenían los hechos con sus actividades, su papel como madre o familiar, su fe, su activismo o su identidad?',
            en: 'How were the events related to your activities, your role as a mother or relative, your faith, your activism or your identity?',
          },
        },
      ],
    },
    {
      id: 'D',
      title: { es: 'Formas de violencia relatadas', en: 'Forms of violence' },
      intro: {
        es: 'Marque solo lo que corresponda a lo que usted vivió. Puede omitir cualquier pregunta.',
        en: 'Select only what matches what you experienced. You may skip any question.',
      },
      sensitive: true,
      questions: [
        {
          id: 'gender.D.sexual',
          ref: 'D.violencia_sexual',
          input: 'multi',
          tags: ['sensitive'],
          prompt: {
            es: '¿Vivió alguna de estas situaciones de violencia sexual?',
            en: 'Did you experience any of these situations of sexual violence?',
          },
          help: {
            es: 'La violencia sexual no es solo la violación: también incluye la desnudez forzada, los tocamientos y las amenazas.',
            en: 'Sexual violence is not only rape: it also includes forced nudity, touching and threats.',
          },
          choices: [
            { value: 'forced_nudity', label: { es: 'Desnudez forzada', en: 'Forced nudity' } },
            { value: 'touching', label: { es: 'Tocamientos', en: 'Touching' } },
            { value: 'rape_threats', label: { es: 'Amenazas de violación', en: 'Threats of rape' } },
            { value: 'rape', label: { es: 'Violación', en: 'Rape' } },
            { value: 'invasive_body_searches', label: { es: 'Registros corporales invasivos', en: 'Invasive body searches' } },
            { value: 'sexual_humiliation', label: { es: 'Humillaciones sexuales', en: 'Sexual humiliation' } },
            { value: 'forced_to_witness', label: { es: 'Obligada a presenciar violencia sexual', en: 'Forced to witness sexual violence' } },
          ],
        },
        {
          id: 'gender.D.psicologica',
          ref: 'D.violencia_psicologica',
          input: 'multi',
          prompt: {
            es: '¿Vivió alguna de estas situaciones de violencia psicológica por razones de género?',
            en: 'Did you experience any of these situations of gender-based psychological violence?',
          },
          choices: [
            { value: 'sexist_insults', label: { es: 'Insultos sexistas («mala madre», «traidora», otros)', en: 'Sexist insults ("bad mother", "traitor", others)' }, specify: true },
            { value: 'threats_against_children', label: { es: 'Amenazas contra hijos e hijas', en: 'Threats against children' } },
            { value: 'humiliation_body_age_appearance', label: { es: 'Humillaciones por su cuerpo, edad o apariencia', en: 'Humiliation about your body, age or appearance' } },
          ],
        },
        {
          id: 'gender.D.familia',
          ref: 'D.familia_castigo',
          input: 'multi',
          prompt: {
            es: '¿Usaron a su familia como castigo de alguna de estas formas?',
            en: 'Was your family used as punishment in any of these ways?',
          },
          choices: [
            { value: 'separation_from_children', label: { es: 'Separación de hijos e hijas', en: 'Separation from children' } },
            { value: 'visits_denied', label: { es: 'Negación de visitas', en: 'Denial of visits' } },
            { value: 'relatives_detained_threatened', label: { es: 'Detención o amenazas a familiares', en: 'Detention of or threats against relatives' } },
            { value: 'false_information_family', label: { es: 'Información falsa sobre la familia', en: 'False information about your family' } },
          ],
        },
        {
          id: 'gender.D.salud_reproductiva',
          ref: 'D.salud_sexual_reproductiva',
          input: 'multi',
          tags: ['sensitive'],
          prompt: {
            es: '¿Vivió alguna de estas situaciones relacionadas con su salud sexual y reproductiva?',
            en: 'Did you experience any of these situations related to your sexual and reproductive health?',
          },
          choices: [
            { value: 'pregnancy_care_denied', label: { es: 'Negación de atención en embarazo', en: 'Denial of care during pregnancy' } },
            { value: 'menstrual_products_denied', label: { es: 'Negación de artículos de higiene menstrual', en: 'Denial of menstrual hygiene products' } },
            { value: 'pregnancy_loss', label: { es: 'Pérdida de embarazo asociada a los hechos', en: 'Pregnancy loss linked to the events' } },
            { value: 'forced_gynecological_exams', label: { es: 'Exámenes ginecológicos forzados', en: 'Forced gynecological examinations' } },
          ],
        },
        {
          id: 'gender.D.lgbtiq',
          ref: 'D.violencia_lgbtiq',
          input: 'multi',
          prompt: {
            es: '¿Vivió alguna de estas situaciones por su orientación sexual o identidad de género?',
            en: 'Did you experience any of these situations because of your sexual orientation or gender identity?',
          },
          choices: [
            { value: 'insults_mockery', label: { es: 'Insultos o burlas por orientación o identidad', en: 'Insults or mockery about orientation or identity' } },
            { value: 'outing', label: { es: 'Exposición pública de su orientación', en: 'Public exposure of your orientation' } },
            { value: 'corrective_sexual_violence', label: { es: 'Violencia sexual con intención «correctiva»', en: 'Sexual violence with "corrective" intent' } },
            { value: 'gender_identity_denied_in_detention', label: { es: 'Negación de su identidad de género en detención', en: 'Denial of your gender identity in detention' } },
          ],
        },
        {
          id: 'gender.D.digital',
          ref: 'D.violencia_digital',
          input: 'multi',
          prompt: {
            es: '¿Vivió alguna de estas situaciones de violencia digital?',
            en: 'Did you experience any of these situations of online or digital violence?',
          },
          choices: [
            { value: 'intimate_images_shared', label: { es: 'Difusión de imágenes íntimas o manipuladas', en: 'Sharing of intimate or manipulated images' } },
            { value: 'sexualized_smear_campaigns', label: { es: 'Campañas de difamación sexualizadas', en: 'Sexualized smear campaigns' } },
            { value: 'doxxing', label: { es: 'Exposición de datos personales', en: 'Exposure of personal data' } },
            { value: 'online_threats', label: { es: 'Amenazas en redes', en: 'Threats on social media' } },
          ],
        },
        {
          id: 'gender.D.economica',
          ref: 'D.violencia_economica_institucional',
          input: 'multi',
          prompt: {
            es: '¿Vivió alguna de estas situaciones de violencia económica o institucional?',
            en: 'Did you experience any of these situations of economic or institutional violence?',
          },
          choices: [
            { value: 'dismissal', label: { es: 'Despido', en: 'Dismissal from work' } },
            { value: 'property_confiscation', label: { es: 'Confiscación de bienes', en: 'Confiscation of property' } },
            { value: 'organization_cancelled', label: { es: 'Cancelación de su organización', en: 'Cancellation of your organization' } },
            { value: 'documents_denied', label: { es: 'Negación de documentos', en: 'Denial of documents' } },
          ],
        },
      ],
    },
    {
      id: 'E',
      title: { es: 'Detalle de los episodios', en: 'Details of each episode' },
      intro: {
        es: 'Puede describir cada episodio por separado. Comparta solo los detalles que desee.',
        en: 'You can describe each episode separately. Share only the details you want to.',
      },
      sensitive: true,
      questions: [
        {
          id: 'gender.E.episodios',
          ref: 'E.episodios',
          input: 'table',
          tags: ['sensitive'],
          prompt: {
            es: '¿Qué episodios vivió?',
            en: 'What episodes did you go through?',
          },
          rowNoun: { es: 'episodio', en: 'episode' },
          columns: [
            { id: 'date', label: { es: 'Fecha o momento aproximado', en: 'Date or approximate time' }, input: 'date' },
            { id: 'place', label: { es: 'Lugar', en: 'Place' }, input: 'text' },
            { id: 'people_present', label: { es: 'Personas presentes y rol de cada una', en: 'People present and the role of each' }, input: 'text' },
            { id: 'said_demanded', label: { es: 'Qué le dijeron o exigieron', en: 'What they said to you or demanded' }, input: 'text' },
            { id: 'duration_frequency', label: { es: 'Duración y frecuencia', en: 'Duration and frequency' }, input: 'text' },
            { id: 'injuries_effects', label: { es: 'Lesiones o efectos inmediatos', en: 'Injuries or immediate effects' }, input: 'text' },
          ],
        },
      ],
    },
    {
      id: 'F',
      title: { es: 'Consecuencias y atención recibida', en: 'Consequences and care received' },
      questions: [
        {
          id: 'gender.F.1',
          ref: 'F.1',
          input: 'longText',
          tags: ['health', 'sensitive'],
          prompt: {
            es: '¿Qué consecuencias tuvo en su salud física y sexual: lesiones, dolores, infecciones, embarazo u otras?',
            en: 'What consequences did it have for your physical and sexual health: injuries, pain, infections, pregnancy or others?',
          },
        },
        {
          id: 'gender.F.2',
          ref: 'F.2',
          input: 'longText',
          tags: ['health'],
          prompt: {
            es: '¿Cómo se ha sentido desde entonces (miedo, insomnio, tristeza, culpa, aislamiento)?',
            en: 'How have you felt since then (fear, sleeplessness, sadness, guilt, isolation)?',
          },
        },
        {
          id: 'gender.F.3',
          ref: 'F.3',
          input: 'longText',
          tags: ['health', 'legal'],
          prompt: {
            es: '¿Recibió atención médica, psicológica o legal? ¿Dónde y cuándo? ¿Tiene constancias?',
            en: 'Did you receive medical, psychological or legal care? Where and when? Do you have records of it?',
          },
        },
        {
          id: 'gender.F.4',
          ref: 'F.4',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué consecuencias sociales tuvo para usted: estigma, rechazo familiar o comunitario, pérdida de empleo o de su espacio de fe?',
            en: 'What social consequences did it have for you: stigma, rejection by family or community, loss of your job or your faith community?',
          },
        },
      ],
    },
    {
      id: 'G',
      title: { es: 'Hijos, hijas y familia', en: 'Children and family' },
      questions: [
        {
          id: 'gender.G.1',
          ref: 'G.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Tiene hijos, hijas o personas a su cargo? ¿Cómo les afectaron los hechos?',
            en: 'Do you have children or other dependents? How were they affected by the events?',
          },
        },
        {
          id: 'gender.G.2',
          ref: 'G.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Alguien de su familia fue usado para presionarle o castigarle?',
            en: 'Was anyone in your family used to pressure or punish you?',
          },
        },
      ],
    },
    {
      id: 'H',
      title: { es: 'Factores de discriminación interseccional', en: 'Intersecting forms of discrimination' },
      questions: [
        {
          id: 'gender.H.1',
          ref: 'H.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Considera que influyeron en lo ocurrido otros factores como su origen étnico, edad, discapacidad, situación económica, religión u orientación sexual?',
            en: 'Do you think other factors, such as your ethnic origin, age, disability, economic situation, religion or sexual orientation, played a part in what happened?',
          },
          help: {
            es: 'Las normas internacionales piden tomar en cuenta cuando varias formas de discriminación se combinan.',
            en: 'International standards require taking into account how several forms of discrimination combine.',
          },
        },
      ],
    },
    {
      id: 'I',
      title: { es: 'Caracterización de los presuntos responsables', en: 'Alleged perpetrators' },
      intro: {
        es: 'Indique qué vio o escuchó usted directamente y qué supo por otras personas.',
        en: 'Indicate what you saw or heard yourself and what you learned from others.',
      },
      questions: [
        {
          id: 'gender.I.responsables',
          ref: 'I.responsables',
          input: 'table',
          tags: ['legal'],
          prompt: {
            es: '¿Quiénes participaron en los hechos?',
            en: 'Who took part in the events?',
          },
          rowNoun: { es: 'presunto responsable', en: 'alleged perpetrator' },
          columns: [
            { id: 'name', label: { es: 'Nombre, apodo, cargo o razón social', en: 'Name, nickname, position or company name' }, input: 'text' },
            { id: 'institution', label: { es: 'Institución, empresa o grupo', en: 'Institution, company or group' }, input: 'text' },
            { id: 'identifying_features', label: { es: 'Rasgos o señas de identificación', en: 'Identifying features or marks' }, input: 'text' },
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
            { id: 'source', label: { es: '¿Cómo lo sabe?', en: 'How do you know?' }, input: 'text' },
          ],
        },
        {
          id: 'gender.I.1',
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
          id: 'gender.J.1',
          ref: 'J.1',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pruebas o documentos existen?',
            en: 'What evidence or documents exist?',
          },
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
          id: 'gender.J.2',
          ref: 'J.2',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Hay testigos que podrían declarar? Indique solo la relación que tienen con usted, sin nombres.',
            en: 'Are there witnesses who could give a statement? Give only their relationship to you, without names.',
          },
        },
        {
          id: 'gender.J.3',
          ref: 'J.3',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Se denunció ante alguna autoridad en Nicaragua? ¿Qué resultado tuvo? Si no se denunció, ¿qué lo impidió?',
            en: 'Was it reported to any authority in Nicaragua? What was the outcome? If it was not reported, what prevented it?',
          },
          help: {
            es: 'Esto ayuda a explicar ante organismos internacionales por qué no se pudo acudir a la justicia en Nicaragua.',
            en: 'This helps explain to international bodies why it was not possible to seek justice in Nicaragua.',
          },
        },
        {
          id: 'gender.J.3_impedimentos',
          ref: 'J.3.impedimentos',
          input: 'multi',
          tags: ['legal'],
          prompt: {
            es: 'Si no se denunció, ¿qué lo impidió?',
            en: 'If it was not reported, what prevented it?',
          },
          choices: [
            { value: 'fear_of_reprisals', label: { es: 'Miedo a represalias', en: 'Fear of reprisals' } },
            { value: 'distrust_institutions', label: { es: 'Desconfianza en las instituciones', en: 'Distrust of institutions' } },
            { value: 'threatened_not_to_report', label: { es: 'Amenazas para no denunciar', en: 'Threats not to report' } },
            { value: 'outside_country', label: { es: 'Estaba fuera del país', en: 'I was outside the country' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
        {
          id: 'gender.J.4',
          ref: 'J.4',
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
      id: 'K',
      title: { es: 'Daños, impactos y expectativas de reparación', en: 'Harm, impact and expectations of reparation' },
      questions: [
        {
          id: 'gender.K.1',
          ref: 'K.1',
          input: 'longText',
          tags: ['legal'],
          prompt: {
            es: '¿Qué pérdidas materiales sufrió (ingresos, empleo, bienes, gastos)?',
            en: 'What material losses did you suffer (income, employment, property, expenses)?',
          },
        },
        {
          id: 'gender.K.2',
          ref: 'K.2',
          input: 'longText',
          tags: ['legal', 'health'],
          prompt: {
            es: '¿Cómo afectaron los hechos su salud física y emocional, su familia, sus estudios, su comunidad o sus planes de vida?',
            en: 'How did the events affect your physical and emotional health, your family, your studies, your community or your life plans?',
          },
        },
        {
          id: 'gender.K.3',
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
            { value: 'public_acknowledgment', label: { es: 'Reconocimiento público de la verdad', en: 'Public acknowledgment of the truth' } },
            { value: 'punishment', label: { es: 'Sanción a los responsables', en: 'Punishment of those responsible' } },
            { value: 'non_repetition', label: { es: 'Que no vuelva a ocurrir', en: 'That it never happens again' } },
            { value: 'other', label: { es: 'Otro', en: 'Other' }, specify: true },
          ],
        },
      ],
    },
    {
      id: 'L',
      title: { es: 'Cierre', en: 'Closing' },
      questions: [
        {
          id: 'gender.L.1',
          ref: 'L.1',
          input: 'longText',
          prompt: { es: '¿Hay algo más que quiera agregar?', en: 'Is there anything else you would like to add?' },
        },
        {
          id: 'gender.L.2',
          ref: 'L.2',
          input: 'longText',
          prompt: {
            es: '¿Cómo se siente ahora, después de compartir su relato?',
            en: 'How do you feel now, after sharing your account?',
          },
        },
        {
          id: 'gender.L.3',
          ref: 'L.3',
          input: 'multi',
          prompt: {
            es: '¿Necesita ahora alguno de estos apoyos?',
            en: 'Do you need any of these kinds of support now?',
          },
          help: {
            es: 'Podemos ponerle en contacto con estos servicios aunque decida no continuar.',
            en: 'We can put you in touch with these services even if you decide not to continue.',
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
      title: { es: 'Observaciones de la persona entrevistadora', en: 'Interviewer observations' },
      intro: {
        es: 'Registre solo hechos observados, sin conclusiones sobre la veracidad del relato.',
        en: 'Record only observed facts, without conclusions about the truthfulness of the account.',
      },
      audience: 'staff',
      questions: [
        {
          id: 'gender.M.estado_emocional',
          ref: 'M.estado_emocional',
          input: 'longText',
          prompt: { es: 'Estado emocional observado', en: 'Observed emotional state' },
        },
        {
          id: 'gender.M.vacios',
          ref: 'M.vacios',
          input: 'longText',
          prompt: {
            es: 'Vacíos o variaciones del relato que conviene aclarar',
            en: 'Gaps or variations in the account that should be clarified',
          },
        },
        {
          id: 'gender.M.verificacion',
          ref: 'M.verificacion',
          input: 'longText',
          prompt: {
            es: 'Elementos que requieren verificación con otras fuentes',
            en: 'Elements that need verification with other sources',
          },
        },
        {
          id: 'gender.M.mecanismos',
          ref: 'M.mecanismos',
          input: 'longText',
          prompt: { es: 'Mecanismos que podrían ser pertinentes', en: 'Mechanisms that may be relevant' },
        },
        {
          id: 'gender.M.seguimiento',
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
      standard: 'Belém do Pará arts. 1, 2 y 7; RG 35',
      use: {
        es: 'Calificación de la violencia y responsabilidad estatal',
        en: 'Legal characterization of the violence and State responsibility',
      },
    },
    {
      sections: ['D', 'E'],
      standard: 'Código Murad; Protocolo de Estambul; Estatuto de Roma art. 7',
      use: { es: 'Formas y circunstancias de la violencia', en: 'Forms and circumstances of the violence' },
    },
    {
      sections: ['F'],
      standard: 'Protocolo de Estambul; RG 35',
      use: { es: 'Daños y necesidades de atención', en: 'Harm and care needs' },
    },
    {
      sections: ['G', 'H'],
      standard: 'RG 35; Principios de Yogyakarta; OC-24/17',
      use: {
        es: 'Impactos en la familia y discriminación interseccional',
        en: 'Impact on the family and intersectional discrimination',
      },
    },
  ],
  mechanisms: [
    {
      name: { es: 'Comisión Interamericana de Derechos Humanos', en: 'Inter-American Commission on Human Rights (IACHR)' },
      does: {
        es: 'Peticiones por violaciones a la Convención Americana y al art. 7 de la Convención de Belém do Pará; medidas cautelares.',
        en: 'Petitions for violations of the American Convention and Article 7 of the Belém do Pará Convention; precautionary measures.',
      },
      notes: {
        es: 'Mantiene su competencia sobre Nicaragua, que sigue siendo parte de la Convención Americana.',
        en: 'Retains jurisdiction over Nicaragua, which remains a party to the American Convention.',
      },
    },
    {
      name: {
        es: 'Relatora Especial de la ONU sobre la violencia contra la mujer y Experto Independiente sobre orientación sexual e identidad de género',
        en: 'UN Special Rapporteur on violence against women and Independent Expert on sexual orientation and gender identity',
      },
      does: { es: 'Comunicaciones y llamamientos urgentes.', en: 'Communications and urgent appeals.' },
      notes: {
        es: 'No dependen de la ratificación de un tratado específico.',
        en: 'They do not depend on ratification of a specific treaty.',
      },
    },
    {
      name: { es: 'Comité CEDAW', en: 'CEDAW Committee' },
      does: { es: 'Exámenes periódicos del Estado.', en: 'Periodic reviews of the State.' },
      notes: {
        es: 'No recibe quejas individuales sobre Nicaragua, que no ha ratificado el Protocolo Facultativo; sí puede recibir informes alternativos.',
        en: 'Cannot receive individual complaints about Nicaragua, which has not ratified the Optional Protocol; it can receive shadow reports.',
      },
    },
    {
      name: { es: 'Comité de Derechos Humanos (ONU)', en: 'UN Human Rights Committee' },
      does: {
        es: 'Comunicaciones individuales por violaciones del Pacto Internacional de Derechos Civiles y Políticos.',
        en: 'Individual communications for violations of the International Covenant on Civil and Political Rights.',
      },
      notes: {
        es: 'Nicaragua es parte del Primer Protocolo Facultativo desde 1980. Exige agotar recursos internos o justificar su ineficacia y no examina asuntos pendientes ante otra instancia internacional.',
        en: 'Nicaragua has been a party to the First Optional Protocol since 1980. Domestic remedies must be exhausted or shown to be ineffective, and it does not examine matters pending before another international body.',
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
        en: 'Receives testimony for its reports; useful for future accountability.',
      },
    },
  ],
  glossary: [
    {
      term: { es: 'Violencia por razón de género', en: 'Gender-based violence' },
      definition: {
        es: 'Violencia dirigida contra una persona por ser mujer o por su orientación sexual o identidad de género, o que la afecta de forma desproporcionada.',
        en: 'Violence directed at a person because she is a woman or because of their sexual orientation or gender identity, or that affects them disproportionately.',
      },
    },
    {
      term: { es: 'Violencia sexual', en: 'Sexual violence' },
      definition: {
        es: 'Cualquier acto de naturaleza sexual sin consentimiento, incluidos la desnudez forzada, los tocamientos y las amenazas, no solo la violación.',
        en: 'Any act of a sexual nature without consent, including forced nudity, touching and threats, not only rape.',
      },
    },
    {
      term: { es: 'Debida diligencia', en: 'Due diligence' },
      definition: {
        es: 'Obligación del Estado de prevenir, investigar, sancionar y reparar la violencia contra las mujeres.',
        en: 'The State’s obligation to prevent, investigate, punish and provide reparation for violence against women.',
      },
    },
    {
      term: { es: 'Interseccionalidad', en: 'Intersectionality' },
      definition: {
        es: 'Cuando varias formas de discriminación (por ejemplo, género, origen étnico y edad) se combinan y agravan el daño.',
        en: 'When several forms of discrimination (for example, gender, ethnic origin and age) combine and make the harm worse.',
      },
    },
  ],
} satisfies Instrument;
