/**
 * Seeds the ingestion API with 14 FICTIONAL demo cases so the admin portal has something to review, group and
 * compare. Every person, alias and handle below is invented; only public places and institutions are real.
 *
 *   bun packages/server/scripts/seed-demo-cases.ts --dry-run       validate and seal everything, no network
 *   ... --dry-run --gaps                                           also list each case's unanswered questions
 *   bun packages/server/scripts/seed-demo-cases.ts --api <base>    POST {base}/v1/submissions for each case
 *   ... --only <key>,<key>                                         only these cases (keys from the dry-run table)
 *   ... --org-keys <file> --record <file>                          seal to other public keys (local data:
 *                                                                  .secrets/dev-keys/org-keys.dev.json) and keep
 *                                                                  numbers and codes in another record file
 *   ... --api <base> --rewrite-sql <file>                          cases already seeded: upload their recordings
 *                                                                  and write SQL that replaces each sealed testimony
 *                                                                  in place (same case code, staff work, status);
 *                                                                  run it with `wrangler d1 execute --file`
 *
 * Each case has a fixed clientSubmissionId, so re-running returns the same receipts instead of duplicating.
 * Confirmation numbers are made on the first live run and kept only in .secrets/seeded-cases.json (gitignored),
 * keyed by clientSubmissionId, together with the case codes; later runs reuse them. The server stores only a hash,
 * so a lost file means additions can no longer be sent to already-seeded cases. Cases seeded before confirmation
 * numbers existed have none; the API answers 409 for them and they are reported as such.
 *
 * Dictated answers (`recordings`) are spoken on this computer by a macOS voice (`say`, then `afconvert` to AAC),
 * from the answer's own text, and sent the way the PWA sends them: sealed audio evidence tied to the question.
 *
 * Clusters built on purpose for the similar-case finder:
 *   chipote-2018     three detentions in Managua, July 2018: DOEP + armed civilians in a white Hilux without
 *                    plates, held at El Chipote, interrogated at night by a tall man with a moustache and glasses
 *                    called "el Profe", then La Modelo / La Esperanza, released under the 2019 amnesty.
 *   masaya-pgr-2023  two confiscations in the municipality of Masaya in 2023: Procuraduría General de la República
 *                    official in a white vest reading an occupation act, Masaya police patrols, property later
 *                    registered to the State.
 *   los-ficticios    two displacements from the same comarca (San Rafael del Norte, Jinotega) to Costa Rica after
 *                    threats from the same party secretary, alias "Don Ficticio", and the local police.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AnswerSchema,
  COMMON_CONSENT,
  CONFIRMATION_NUMBER,
  ConsentSignaturePayloadSchema,
  IDENTITY_SHEET,
  IdentityPayloadSchema,
  INSTRUMENTS,
  OrgKeysSchema,
  SCHEMA_VERSION,
  SubmissionReceiptSchema,
  SubmissionSchema,
  TestimonyPayloadSchema,
  VIOLATION_CATEGORIES,
  isVisible,
  respondentSections,
  sealBytes,
  sealJson,
  sha256Hex,
  type Answer,
  type Answers,
  type ContactChannel,
  type EvidenceItem,
  type IdentityPayload,
  type Question,
  type Submission,
} from '@legalpuente/schema';

// ---------------------------------------------------------------------------------------------------------------
// Compact answer notation, converted to contract answers per question input (and validated against the question).
//   string             text (shortText/longText), date (YYYY-MM-DD → exact, otherwise approx), single choice value
//   string[]           multi choice values
//   number             number
//   Row[]              table rows keyed by column id
//   pick(values, {…})  choice with specify text
//   declined(reason)   explicit non-answer

type Row = Record<string, string>;
/** The PWA offers one opt-out, «Prefiero no responder»; older reasons are no longer produced. */
type DeclineReason = 'prefer_not';
interface Declined {
  declined: DeclineReason;
}
interface Pick {
  pick: string[];
  specify: Record<string, string>;
}
type Spec = string | number | string[] | Row[] | Pick | Declined;

const declined = (reason: DeclineReason): Declined => ({ declined: reason });
const pick = (values: string | string[], specify: Record<string, string>): Pick => ({
  pick: typeof values === 'string' ? [values] : values,
  specify,
});

const J_ITEMS = [
  'recuerdos',
  'pesadillas',
  'evitacion',
  'alerta',
  'tristeza',
  'culpa',
  'irritabilidad',
  'concentracion',
  'aislamiento',
  'fe',
] as const;
const FREQ: Record<string, string> = { o: 'often', s: 'sometimes', n: 'never' };

/** Detention section J frequency grid, one letter per item: o often, s sometimes, n never, - skipped. */
function freq(code: string): Record<string, Spec> {
  if (code.length !== J_ITEMS.length) throw new Error(`freq code must have ${J_ITEMS.length} letters: ${code}`);
  const out: Record<string, Spec> = {};
  J_ITEMS.forEach((item, i) => {
    const letter = code[i]!;
    if (letter === '-') return;
    const value = FREQ[letter];
    if (!value) throw new Error(`freq code letter must be o, s, n or -: ${code}`);
    out[`J.${item}`] = value;
  });
  return out;
}

interface DemoCase {
  key: string;
  clientSubmissionId: string;
  categoryId: string;
  /** Similar-case group this case was written to belong to. */
  cluster?: string;
  /** When the person opened the form (days before the run, UTC hour) and how long until they sent it. */
  started: { daysAgo: number; hour: number; minutes: number };
  urgent?: boolean;
  contactChannels: ContactChannel[];
  /** Typed name on the consent signature. */
  signer: string;
  /** Consent rows answered "No"; every other row of the instrument is granted. */
  consentDenied?: string[];
  /** Keys are question ids without the instrument prefix ("D.1" → "detention.D.1"). */
  answers: Record<string, Spec>;
  /** Keys are identity ids without the "identity." prefix. Absent = the person left no identity sheet. */
  identity?: { answers: Record<string, Spec>; contact: IdentityPayload['contact'] };
  /**
   * Answers the person dictated (question ids as in `answers`). The audio speaks that answer's text. `on_device`:
   * the phone transcribed it, so the text stays; `pending`: it could not, so the answer is empty until staff
   * transcribe the recording. `voice` is a macOS `say` voice.
   */
  recordings?: { question: string; voice: string; transcription: 'on_device' | 'pending' }[];
}

// ---------------------------------------------------------------------------------------------------------------
// The cases. All fictional.

const CASES: DemoCase[] = [
  // ----- Cluster chipote-2018 ----------------------------------------------------------------------------------
  {
    key: 'detencion-chipote-estudiante',
    clientSubmissionId: 'ec205f86-f1d8-4d13-b4a0-eaaa16f7bf3c',
    categoryId: 'detention_torture',
    cluster: 'chipote-2018',
    started: { daysAgo: 20, hour: 15, minutes: 95 },
    contactChannels: ['signal'],
    signer: 'Persona Ficticia Uno',
    recordings: [
      { question: 'D.1', voice: 'Reed (Spanish (Mexico))', transcription: 'on_device' },
      { question: 'H.1', voice: 'Reed (Spanish (Mexico))', transcription: 'pending' },
    ],
    answers: {
      'B.2b': 'Hombre',
      'B.2c': 'Él',
      'B.6': 'Católico',
      'G.5':
        'No del todo. En El Chipote éramos cuatro en la celda, pero no nos dejaban hablar y nos sacaban de uno en uno. Nunca estuve solo más de un día seguido.',
      'G.9':
        'En El Chipote no nos dejaban tener nada. Rezábamos en voz baja entre los cuatro. En La Modelo un pastor pudo entrar una vez, en diciembre. Los custodios se burlaban cuando nos veían rezar.',
      'G.11': 'Sí. A los estudiantes nos trataban peor que a los presos comunes: nos decían golpistas y nos daban menos comida.',
      'H.3.detalles':
        'Los golpes eran con los puños y las manos abiertas, casi siempre en la cara y las costillas. Dejaban la luz encendida toda la noche y no me dejaban dormir antes de los interrogatorios.',
      'I.2': 'No perdí el conocimiento, pero después de la primera noche tuve dolores de cabeza fuertes y mareos durante varios días.',
      'I.3': 'Creo que tuve una costilla fisurada, porque me dolía mucho al respirar. Sangré de la ceja. No perdí dientes.',
      'L.2':
        'Sí. En la primera audiencia le mostré al juez los moretones de la cara y no dijo nada. El médico de El Chipote me vio y escribió que estaba sano.',
      'P.1': 'Quiero que se sepa lo que pasó en El Chipote para que no le pase a otros muchachos. Estoy dispuesto a declarar si hace falta.',
      'A.testimonio_previo': pick('yes', {
        yes: 'Di mi testimonio a una organización de derechos humanos en Costa Rica en 2019.',
      }),
      'B.1a': 29,
      'B.1b': 21,
      'B.2a': 'male',
      'B.3a': ['no'],
      'B.3c': 'Español',
      'B.4': 'Era estudiante de tercer año de Ingeniería en la UNAN-Managua.',
      'B.5': ['student', 'political_activist'],
      'B.7': 'No tenía ninguna enfermedad. Estaba sano.',
      'B.8': ['retains'],
      'B.9': 'Vivo en Costa Rica. Tengo estatus de refugiado desde 2021.',
      'C.1':
        'Vivía con mi mamá y mi hermana menor en un barrio de Managua. Estudiaba en la mañana y en la tarde ayudaba en la pulpería de la casa. Cuando empezaron las protestas en abril de 2018 me uní a mis compañeros de la universidad.',
      'C.2':
        'En junio empezaron a pasar camionetas sin placas frente a la casa. Un vecino me advirtió que mi nombre estaba en una lista que tenían en la delegación del distrito.',
      'C.3': 'No, era la primera vez.',
      'C.4': 'Nunca me explicaron nada. Solo me decían que yo era terrorista y golpista.',
      'C.5': 'Con mi participación en las protestas estudiantiles y con el apoyo a los tranques de mi barrio.',
      'D.1':
        'Era de madrugada, como a las tres. Escuché que rompieron el portón y entraron varios hombres encapuchados con armas largas, junto con policías de uniforme azul. Me sacaron de la cama sin dejarme vestir y me subieron a una camioneta Hilux blanca sin placas. Mi mamá gritaba preguntando adónde me llevaban y nadie le respondió. Me llevaron directo a El Chipote.',
      'D.2': '2018-07-14',
      'D.3': 'home',
      'D.4.cantidad': 12,
      'D.4': ['national_police_uniformed', 'special_forces', 'armed_civilians'],
      'D.5':
        'Los policías tenían uniforme azul oscuro y casco, y en la manga decía DOEP. Los civiles iban con pasamontañas, camisetas oscuras y fusiles. El que mandaba no tenía uniforme: era alto, de bigote y lentes, y los otros le decían "el Profe".',
      'D.6': 'no',
      'D.7': 'no',
      'D.8':
        'Me tiraron al suelo y me pusieron las esposas muy apretadas. Me apuntaron con un arma y me dijeron que si me movía me mataban.',
      'D.9': 'Revolvieron toda la casa. Se llevaron mi teléfono, mi computadora y mis cuadernos de la universidad.',
      'D.10': 'Mi mamá, mi hermana y dos vecinos que salieron al oír el ruido.',
      'D.11':
        'Nadie le avisó a mi familia. Mi mamá me buscó cuatro días en las delegaciones hasta que alguien le dijo que yo estaba en El Chipote.',
      'E.lugares': [
        {
          place: 'Dirección de Auxilio Judicial (El Chipote), Managua',
          dates: '14 de julio al 2 de agosto de 2018',
          authority: 'Policía Nacional, Auxilio Judicial',
          identified_by: 'Lo reconocí al llegar y otros detenidos me lo confirmaron',
        },
        {
          place: 'Sistema Penitenciario Jorge Navarro (La Modelo), Tipitapa',
          dates: 'Agosto de 2018 a junio de 2019',
          authority: 'Sistema Penitenciario Nacional',
          identified_by: 'Me lo dijeron al trasladarme',
        },
      ],
      'E.1':
        'En El Chipote me quitaron la ropa y los zapatos, me tomaron fotos y huellas, y me dejaron horas en un pasillo antes de meterme a la celda.',
      'E.2': 'Sí. De mi casa a El Chipote me llevaron con una capucha, acostado en el piso de la camioneta, como media hora.',
      'F.1': 'over_48h',
      'F.2': 'No pude hablar con un abogado hasta la primera audiencia, como un mes después. Nunca hablamos en privado.',
      'F.2.defensa': 'public_defender',
      'F.3': 'Sí. Los 19 días que estuve en El Chipote no tuve contacto con nadie de afuera.',
      'F.4': 'yes',
      'F.5': 'Mi mamá presentó un recurso de exhibición personal, pero nunca le respondieron.',
      'F.6': pick(['organized_crime', 'other'], { other: 'Terrorismo y entorpecimiento de servicios públicos' }),
      'F.7':
        'Las audiencias fueron en el complejo judicial de Managua, a puerta cerrada. Mi familia no pudo entrar. Todos los testigos eran policías.',
      'F.8': 'En El Chipote me hicieron firmar unas hojas sin dejarme leerlas.',
      'F.9': 'Me condenaron a 20 años, pero salí en junio de 2019 con la Ley de Amnistía.',
      'F.10': 'no',
      'G.1':
        'La celda de El Chipote tenía como tres pasos por cuatro. Éramos cuatro y dormíamos en el piso de cemento. No había ventana, solo una rendija arriba de la puerta.',
      'G.2': 'yes',
      'G.3': 'Nos daban comida dos veces al día, casi siempre arroz y frijoles fríos. El agua venía en una pichinga y no alcanzaba.',
      'G.4': 'Había un hoyo en el piso como servicio sanitario. No nos dieron jabón ni ropa limpia las primeras semanas.',
      'G.6': 'En El Chipote nunca salí al sol. En La Modelo salíamos al patio una vez por semana.',
      'G.7': 'La primera visita de mi mamá fue en La Modelo, casi dos meses después de la detención.',
      'G.8': 'Pedí que me revisaran por el dolor en las costillas y me lo negaron.',
      'G.10': 'yes',
      'H.1':
        'En los interrogatorios me sacaban de noche a otro cuarto. El Profe hacía las preguntas y anotaba en una libreta verde, y otros dos me golpeaban cuando no les gustaba lo que respondía. Querían que dijera quién financiaba los tranques y que diera los nombres de mis compañeros.',
      'H.episodios': [
        {
          when: 'Las primeras noches en El Chipote',
          place: 'Cuarto de interrogatorio, El Chipote',
          objects: 'Ninguno, golpes con las manos',
          duration_frequency: 'Cada noche durante una semana, unas dos horas',
          people_roles: 'El Profe preguntaba; dos agentes golpeaban',
          demands: 'Nombres de quienes organizaban los tranques',
          senses: 'Estaba con capucha casi todo el tiempo',
          medical_present: 'no',
          immediate_effects: 'Dolor fuerte en las costillas y la cara hinchada',
        },
      ],
      'H.2': ['information', 'confession', 'punish'],
      'H.3.golpes': ['punches_kicks_slaps'],
      'H.3.privaciones': ['sleep', 'medical_care'],
      'H.3.ambiente': ['constant_light_darkness'],
      'H.3.psicologica': ['death_threats', 'threats_to_family', 'insults'],
      'H.4': 'Oía gritos que venían de otras celdas casi todas las noches.',
      'H.5': 'Le dijeron a mi mamá que si seguía buscándome la iban a detener a ella también.',
      'I.zonas': [
        {
          area: 'chest_abdomen',
          immediate: 'Dolor fuerte en las costillas',
          duration: 'Varios meses',
          current: 'Me duele cuando cargo cosas pesadas',
        },
        {
          area: 'head_face',
          immediate: 'Cara hinchada y un corte en la ceja',
          duration: 'Dos semanas',
          current: 'Una cicatriz pequeña',
        },
      ],
      'I.1': 'Una cicatriz pequeña en la ceja izquierda, de un centímetro.',
      'I.4': 'Nadie me atendió adentro. Al salir me revisó un médico en Costa Rica, en 2019.',
      'I.5': 'No puedo hacer trabajos de mucha fuerza por el dolor en el costado.',
      ...freq('sosososnsn'),
      'J.1': 'Me volví más callado y desconfiado. Me cuesta estar en lugares con mucha gente.',
      'J.2': 'Fui a unas sesiones con una psicóloga en Costa Rica. Me gustaría seguir.',
      'J.3': declined('prefer_not'),
      'K.1': pick('other', { other: 'Salí con la Ley de Amnistía en junio de 2019' }),
      'K.2':
        'Salí el 11 de junio de 2019. No me pusieron condiciones por escrito, pero la policía pasaba frente a la casa casi todos los días.',
      'K.3': 'Me seguían patrullas y me llegaban mensajes con amenazas al teléfono.',
      'K.4': 'Salí por un punto ciego hacia Costa Rica en septiembre de 2019. Si regreso, creo que me detienen otra vez.',
      'L.perpetradores': [
        {
          name: 'Alias "el Profe" (no sé su nombre)',
          institution: 'Policía Nacional, Dirección de Auxilio Judicial',
          features: 'Alto, de unos 40 años, bigote, lentes, voz ronca; anotaba todo en una libreta verde',
          role: 'ordered',
          episodes: 'La detención y todos los interrogatorios',
          source: 'heard_name',
        },
        {
          name: 'No sé',
          institution: 'Policía Nacional, DOEP',
          features: 'Uniforme azul oscuro, casco y distintivo DOEP; fusil',
          role: 'executed',
          episodes: 'La detención en mi casa',
          source: 'badge',
        },
      ],
      'L.1':
        'Creo que el Profe reportaba a un jefe de Auxilio Judicial, porque a veces salía a hacer llamadas y volvía con preguntas nuevas.',
      'M.1': 'Compartí celda con otros tres muchachos detenidos en esas mismas semanas. Sé cómo contactar a uno de ellos.',
      'M.2': ['prison_letters', 'media'],
      'M.3': 'Las cartas las guarda mi mamá en Nicaragua. Tengo miedo de que se pierdan si allanan la casa.',
      'N.1': 'No denunciamos nada en Nicaragua.',
      'N.2': ['fear_reprisals', 'distrust'],
      'N.3': 'No, que yo sepa.',
      'O.1': 'Perdí la carrera; me faltaban dos años. Se llevaron mi computadora y mi teléfono.',
      'O.2': 'Mi familia vivió con mucho miedo. Mi mamá se enfermó de los nervios.',
      'O.3': ['public_truth', 'non_repetition', 'compensation'],
      'P.2': 'Un poco cansado, pero aliviado de contarlo.',
      'P.3': ['psychological', 'legal'],
      'P.4': 'agreed',
    },
    identity: {
      answers: {
        full_name: 'Persona Ficticia Uno',
        alias: 'Uno',
        secure_contact: pick('signal', { signal: 'ficticio_uno.01' }),
        secure_contact_hours: 'De lunes a viernes después de las 6 de la tarde (hora de Costa Rica)',
        witnesses: [{ name: 'Mi mamá', contact: 'Por medio de mí' }],
      },
      contact: { signal: 'ficticio_uno.01' },
    },
  },
  {
    key: 'detencion-chipote-taxista',
    clientSubmissionId: '02ccbcb7-8001-427e-b7bc-47e2dead3af1',
    categoryId: 'detention_torture',
    cluster: 'chipote-2018',
    started: { daysAgo: 17, hour: 23, minutes: 70 },
    contactChannels: [],
    signer: 'Persona Ficticia Dos',
    consentDenied: ['record_audio', 'reveal_name_confidentially'],
    answers: {
      'B.2b': 'Hombre',
      'B.2c': 'Él',
      'B.3c': 'Español',
      'B.6': 'Evangélico',
      'F.5':
        'Mi esposa fue a preguntar a la Fiscalía y a los juzgados, pero no teníamos dinero para un abogado. No se presentó ningún recurso.',
      'G.5': 'No. Siempre estuve con otros detenidos en la celda.',
      'G.9':
        'Rezaba en silencio. Una vez un custodio me quitó un papelito con un salmo que me había mandado mi esposa y lo rompió delante de mí.',
      'G.11': 'A los que nos acusaban de apoyar los tranques nos trataban peor que a los presos comunes. Nos decían golpistas.',
      'H.episodios': [
        {
          when: 'Las noches de la primera semana en El Chipote',
          place: 'Cuarto de interrogatorio, El Chipote',
          objects: 'Puñetazos y patadas, sin objetos',
          duration_frequency: 'Casi todas las noches, varias horas de pie',
          people_roles: 'El Profe preguntaba; otros dos agentes golpeaban',
          demands: 'Quién me pagaba por llevar cosas a los tranques y los nombres de los muchachos de las fotos',
          senses: 'Me ponían una capucha y oía a otros detenidos gritar',
          medical_present: 'no',
          immediate_effects: 'Dolor en la espalda y las piernas hinchadas de estar de pie',
        },
      ],
      'H.3.ambiente': ['constant_light_darkness'],
      'H.3.detalles': 'Me tenían de pie toda la noche frente a la pared. Si me sentaba, me pegaban en la espalda.',
      'I.1': 'No tengo cicatrices visibles.',
      'I.2': 'No perdí el conocimiento, pero me dolía mucho la cabeza porque no me daban las pastillas de la presión.',
      'I.3': 'No tuve fracturas. Quedé con dolor en la espalda baja.',
      'K.4': 'No he salido del país. No tengo pasaporte y creo que no me dejarían salir.',
      'L.1': 'Creo que el Profe mandaba en los interrogatorios y le reportaba a los jefes de Auxilio Judicial.',
      'L.2': 'El defensor público vio que yo estaba golpeado y no dijo nada en la audiencia.',
      'M.3': 'No tengo documentos guardados. Solo está el compañero taxista que vio la detención.',
      'N.3': 'No, que yo sepa.',
      'P.1': 'Quiero que me devuelvan el taxi o que me paguen lo que perdí. Era lo único que tenía para trabajar.',
      'A.testimonio_previo': 'no',
      'B.1a': 42,
      'B.1b': 34,
      'B.2a': 'male',
      'B.3a': ['no'],
      'B.4': 'Era taxista. Estudié hasta cuarto año de secundaria.',
      'B.5': ['none'],
      'B.7': 'Tengo presión alta desde antes. Tomaba pastillas todos los días.',
      'B.8': ['retains'],
      'B.9': 'Sigo viviendo en Nicaragua.',
      'C.1':
        'Trabajaba con mi taxi desde las cinco de la mañana para mantener a mi esposa y a mis dos hijos. No me metía en política. Cuando empezaron las protestas, a veces les llevaba agua y comida a los muchachos de los tranques porque me daba lástima verlos.',
      'C.2': 'Unos días antes, un vecino que es del partido me dijo que me tenían anotado por andar llevando cosas a los tranques.',
      'C.3': 'No, nunca había tenido problemas con la policía.',
      'C.4': 'En El Chipote me dijeron que yo financiaba a los terroristas con el taxi. Nunca me mostraron ningún papel.',
      'C.5': 'Con la ayuda que les di a los muchachos de los tranques.',
      'D.1':
        'Iba manejando cerca del semáforo de Rubenia cuando me pararon en un retén. Había una patrulla y una camioneta Hilux blanca sin placas con hombres encapuchados. Revisaron el taxi y encontraron unas bolsas de agua que yo llevaba. Me bajaron a la fuerza, me esposaron y me tiraron en la tina de la camioneta. De ahí me llevaron a El Chipote.',
      'D.2': '2018-07-12',
      'D.3': 'checkpoint',
      'D.4.cantidad': 8,
      'D.4': ['national_police_uniformed', 'special_forces', 'armed_civilians'],
      'D.5':
        'Los policías eran de la DOEP, con uniforme azul oscuro y casco. Los civiles tenían pasamontañas y fusiles. Había uno alto, de bigote y lentes, sin uniforme, que daba las órdenes. Después lo volví a ver en El Chipote y los demás le decían "el Profe".',
      'D.6': 'no',
      'D.7': 'no',
      'D.8': 'Me pegaron con la culata del fusil en la espalda cuando me bajaron del taxi y me apuntaron a la cabeza.',
      'D.9': 'Se llevaron el taxi y nunca me lo devolvieron. También mi celular y el dinero del día.',
      'D.10': 'Otros conductores que estaban parados en el retén. No los conozco.',
      'D.11':
        'Mi esposa se enteró por un compañero taxista que vio todo. La policía le negó durante una semana que yo estuviera detenido.',
      'E.lugares': [
        {
          place: 'El Chipote (Dirección de Auxilio Judicial), Managua',
          dates: 'Del 12 al 30 de julio de 2018',
          authority: 'Policía Nacional',
          identified_by: 'Otros presos me lo dijeron',
        },
        {
          place: 'La Modelo, Tipitapa',
          dates: 'De agosto de 2018 a junio de 2019',
          authority: 'Sistema Penitenciario',
          identified_by: 'Lo conocía de nombre',
        },
      ],
      'E.1': 'Al llegar me quitaron la ropa, me tomaron fotos y me metieron en una celda con otros detenidos.',
      'E.2': 'Me pusieron una capucha en la camioneta. El viaje fue corto.',
      'F.1': 'over_48h',
      'F.2': 'Nunca tuve abogado propio. Me pusieron un defensor público que conocí el mismo día de la audiencia.',
      'F.2.defensa': 'public_defender',
      'F.3': 'Sí, como tres semanas sin saber nada de mi familia.',
      'F.4': 'yes',
      'F.6': pick(['common_crimes', 'other'], { other: 'Terrorismo y financiamiento al terrorismo' }),
      'F.7': 'La audiencia fue en los juzgados de Managua y fue muy rápida. No dejaron entrar a mi esposa.',
      'F.8': 'Me hicieron firmar una declaración que no me dejaron leer.',
      'F.9': 'El juicio nunca terminó. Salí con la Ley de Amnistía antes de la sentencia.',
      'F.10': 'no',
      'G.1':
        'La celda era pequeña, como de tres por tres pasos, y éramos cinco. Dormíamos en el suelo. No entraba luz natural.',
      'G.2': 'yes',
      'G.3': 'Comida dos veces al día, muy poca. El agua no alcanzaba.',
      'G.4': 'Un hoyo en el suelo para todo. No había jabón.',
      'G.6': 'En El Chipote no salí nunca.',
      'G.7': 'Mi esposa pudo verme por primera vez en La Modelo, en septiembre.',
      'G.8': 'Pedí mis pastillas para la presión y no me las dieron en todo el tiempo que estuve en El Chipote. Me sentía muy mal.',
      'G.10': 'yes',
      'H.1':
        'Me interrogaban de noche. El Profe me preguntaba quién me pagaba por llevar cosas a los tranques y me enseñaba fotos de muchachos para que dijera sus nombres. Cuando decía que no sabía, otros agentes me golpeaban. Me tuvieron de pie muchas horas.',
      'H.2': ['information', 'confession', 'intimidate'],
      'H.3.golpes': ['punches_kicks_slaps'],
      'H.3.posiciones': ['forced_standing_kneeling'],
      'H.3.privaciones': ['sleep', 'medical_care'],
      'H.3.psicologica': ['threats_to_family', 'insults'],
      'H.4': 'Oía cómo golpeaban a otros en el pasillo, sobre todo de noche.',
      'H.5': 'Me dijeron que sabían dónde estudiaban mis hijos.',
      'I.zonas': [
        {
          area: 'neck_back',
          immediate: 'Moretones en la espalda',
          duration: 'Un mes',
          current: 'Dolor de espalda cuando paso mucho tiempo sentado',
        },
      ],
      'I.4': 'Adentro no me atendieron. Al salir fui al centro de salud del barrio.',
      'I.5': 'No puedo manejar más de dos horas seguidas por la espalda.',
      ...freq('sosososssn'),
      'J.1': 'Me enojo fácil y ya no confío en nadie del barrio.',
      'J.2': 'No he recibido apoyo. Sí me gustaría.',
      'J.3': 'no',
      'K.1': 'released_without_trial',
      'K.2': 'Salí el 10 de junio de 2019. Me dijeron que si me volvía a meter en problemas me iban a llevar otra vez.',
      'K.3': 'La policía pasa por mi casa de vez en cuando y me han citado dos veces a la delegación para "conversar".',
      'L.perpetradores': [
        {
          name: 'Alias "el Profe"',
          institution: 'Policía Nacional, Auxilio Judicial',
          features: 'Alto, bigote, lentes, sin uniforme; anotaba en una libreta',
          role: 'ordered',
          episodes: 'El retén y los interrogatorios en El Chipote',
          source: 'heard_name',
        },
        {
          name: 'No sé',
          institution: 'Policía Nacional, DOEP',
          features: 'Uniforme azul oscuro, casco, fusil',
          role: 'executed',
          episodes: 'El retén',
          source: 'badge',
        },
        {
          name: 'No sé',
          institution: 'Civiles armados',
          features: 'Pasamontañas; andaban en una camioneta Hilux blanca sin placas',
          role: 'executed',
          episodes: 'El retén',
          source: 'saw',
        },
      ],
      'M.1': 'Un compañero taxista vio cuando me detuvieron.',
      'M.2': ['none'],
      'N.1': 'No, por miedo.',
      'N.2': ['fear_reprisals', 'threats'],
      'O.1': 'Perdí el taxi, que era mi único trabajo. Ahora soy ayudante en un taller y gano mucho menos.',
      'O.2': 'Mis hijos dejaron de estudiar un tiempo porque no teníamos dinero.',
      'O.3': ['restitution', 'compensation', 'sanction'],
      'P.2': 'Con miedo, porque sigo aquí, pero era necesario contarlo.',
      'P.3': ['legal', 'humanitarian'],
      'P.4': 'agreed',
    },
  },
  {
    key: 'detencion-chipote-vendedora',
    clientSubmissionId: 'c81dcf4e-faa9-4ec8-a069-6ad86362d52e',
    categoryId: 'detention_torture',
    cluster: 'chipote-2018',
    started: { daysAgo: 12, hour: 16, minutes: 140 },
    contactChannels: ['whatsapp'],
    signer: 'Persona Ficticia Tres',
    answers: {
      'A.testimonio_previo': pick('yes', { yes: 'Hablé con un periodista en 2019, sin dar mi nombre.' }),
      'B.1a': 53,
      'B.1b': 45,
      'B.2a': 'female',
      'B.3a': ['no'],
      'B.4': 'Vendía verduras en el Mercado Oriental. Terminé la primaria.',
      'B.5': pick('other', { other: 'Madre de un estudiante que protestaba; les llevaba comida' }),
      'B.6': 'Católica.',
      'B.7': 'Tengo diabetes desde hace años.',
      'B.8': ['retains'],
      'B.9': 'Vivo en Estados Unidos. Pedí asilo y estoy esperando la cita.',
      'C.1':
        'Tenía mi tramo en el mercado desde hacía veinte años. Vivía con mi hijo, que estudiaba en la universidad, y con mi mamá. Cuando empezaron las protestas mi hijo se fue con sus compañeros y yo les llevaba comida.',
      'C.2': 'Unos hombres del barrio me tomaban fotos cuando salía con las ollas. Una señora del comité me dijo que dejara de andar en eso.',
      'C.3': 'No.',
      'C.4': 'Me dijeron que yo era la que alimentaba a los terroristas.',
      'C.5': 'Con que les llevaba comida a los estudiantes y con que mi hijo estaba en las protestas.',
      'D.1':
        'Estaba en mi tramo a media mañana cuando llegaron dos patrullas y una camioneta blanca sin placas. Bajaron policías y unos hombres con pasamontañas, preguntaron por mi nombre y me agarraron de los brazos delante de todas las vendedoras. Me subieron a la camioneta y me taparon la cara. Me llevaron a El Chipote.',
      'D.2': '2018-07-20',
      'D.3': 'workplace',
      'D.4.cantidad': 10,
      'D.4': ['national_police_uniformed', 'special_forces', 'armed_civilians'],
      'D.5':
        'Policías con uniforme azul y casco; creo que eran de la DOEP porque lo decía en la manga. Los otros eran civiles con pasamontañas y armas largas. El que preguntó por mí era alto, de bigote y lentes, y después fue el que me interrogó en El Chipote. Le decían "el Profe".',
      'D.6': 'no',
      'D.7': 'no',
      'D.8': 'Me jalaron del pelo y me empujaron contra la camioneta. Me dijeron que después iban a ir por mi hijo.',
      'D.9': 'Se llevaron el dinero de la venta y botaron la mercadería.',
      'D.10': 'Otras vendedoras del mercado, compañeras de tramo.',
      'D.11': 'Una compañera del mercado le avisó a mi mamá. Mi mamá fue a El Chipote y le dijeron que ahí no estaba.',
      'E.lugares': [
        {
          place: 'El Chipote, Managua',
          dates: '20 de julio al 6 de agosto de 2018',
          authority: 'Policía Nacional',
          identified_by: 'Lo reconocí cuando me quitaron la capucha',
        },
        {
          place: 'Centro penitenciario de mujeres La Esperanza, Tipitapa',
          dates: 'Agosto de 2018 a junio de 2019',
          authority: 'Sistema Penitenciario',
          identified_by: 'Me lo dijeron al trasladarme',
        },
      ],
      'E.1': 'Me hicieron quitarme la ropa delante de una policía y me tomaron fotos de frente y de lado.',
      'E.2': 'Sí, me taparon la cara con una capucha en la camioneta.',
      'F.1': 'over_48h',
      'F.2': 'Mi familia consiguió un abogado, pero solo lo pude ver en las audiencias.',
      'F.2.defensa': 'chosen_lawyer',
      'F.3': 'Estuve como quince días sin que mi familia supiera nada de mí.',
      'F.4': 'yes',
      'F.5': 'El abogado presentó un recurso de exhibición personal. Nunca respondieron.',
      'F.6': pick(['organized_crime', 'other'], { other: 'Terrorismo' }),
      'F.7': 'Las audiencias fueron a puerta cerrada. Los testigos eran policías que yo nunca había visto.',
      'F.9': 'Me condenaron, pero salí con la amnistía en junio de 2019.',
      'F.10': 'yes',
      'G.1': 'En El Chipote estaba en una celda pequeña con otras dos mujeres. Dormíamos en el piso, sin colchón.',
      'G.2': 'yes',
      'G.3': 'La comida era poca y fría. Por mi diabetes me hacía daño.',
      'G.4': 'No nos daban toallas sanitarias ni jabón.',
      'G.7': 'Mi mamá pudo visitarme hasta que estuve en La Esperanza, un mes después.',
      'G.8': 'Pedí mi medicina para la diabetes muchas veces. Me la dieron hasta que llegué a La Esperanza.',
      'G.9': 'No me dejaron tener mi rosario.',
      'G.11': 'Me insultaban por ser mujer y por ser la madre de un "golpista".',
      'H.1':
        'En El Chipote me sacaban a interrogar de noche. El Profe me preguntaba dónde estaba mi hijo y quién nos daba dinero, y lo apuntaba todo en una libreta verde. Me gritaban, no me dejaban dormir y me decían que a mi hijo lo iban a matar si yo no hablaba.',
      'H.2': ['information', 'intimidate'],
      'H.3.privaciones': ['sleep', 'medical_care', 'water_food'],
      'H.3.psicologica': ['threats_to_family', 'insults', 'deception'],
      'H.4': 'Escuchaba llorar a otras mujeres en las celdas de al lado.',
      'H.5': 'Fueron varias veces a la casa a preguntar por mi hijo y asustaron a mi mamá.',
      'I.4': 'En La Esperanza me vio una enfermera una sola vez.',
      'I.5': 'Mi diabetes empeoró mucho y ahora tengo problemas de la vista.',
      ...freq('oosoosso-s'),
      'J.1': 'Ya no soy la misma. Lloro mucho y me da miedo cuando veo una patrulla, aunque esté lejos.',
      'J.2': 'La iglesia aquí me ha ayudado. Me gustaría ver a una psicóloga.',
      'K.1': pick('other', { other: 'Salí con la Ley de Amnistía' }),
      'K.2': 'Salí en junio de 2019. No me dieron ningún papel.',
      'K.3': 'Me siguieron vigilando. No pude volver a mi tramo del mercado porque me lo quitaron.',
      'K.4': 'Salí en 2021 por Honduras y Guatemala hasta Estados Unidos. No puedo regresar porque tengo miedo de que me detengan.',
      'L.perpetradores': [
        {
          name: 'Le decían "el Profe"',
          institution: 'Policía Nacional, Auxilio Judicial (El Chipote)',
          features: 'Alto, de bigote y lentes, voz ronca; siempre con una libreta verde',
          role: 'ordered',
          episodes: 'La detención en el mercado y los interrogatorios',
          source: 'heard_name',
        },
        {
          name: 'No sé el nombre',
          institution: 'Policía Nacional (DOEP)',
          features: 'Uniforme azul con casco; DOEP en la manga',
          role: 'executed',
          episodes: 'La detención',
          source: 'badge',
        },
      ],
      'L.2': 'Una médica de La Esperanza vio que yo estaba muy mal de la diabetes y no hizo nada.',
      'M.1': 'Las compañeras del mercado vieron la detención. Una mujer que estuvo conmigo en la celda también podría hablar.',
      'M.2': ['court_documents', 'prison_letters'],
      'M.3': 'Los papeles del juicio los tiene el abogado.',
      'N.1': 'No, nunca denunciamos.',
      'N.2': ['fear_reprisals', 'distrust'],
      'O.1': 'Perdí mi tramo en el mercado y todo lo que tenía ahí.',
      'O.2': 'Mi hijo tuvo que irse del país y mi mamá se quedó sola.',
      'O.3': ['public_truth', 'sanction', 'non_repetition'],
      'P.1': 'Quiero que se sepa que a muchas mujeres nos detuvieron solo por dar comida.',
      'P.2': 'Triste, pero tranquila de haberlo dicho.',
      'P.3': ['medical', 'psychological', 'refuge_immigration'],
      'P.4': 'agreed',
    },
    identity: {
      answers: {
        full_name: 'Persona Ficticia Tres',
        alias: 'Doña Tres',
        id_document_type: declined('prefer_not'),
        secure_contact: pick('whatsapp', { whatsapp: '+1 000 000 0003' }),
        secure_contact_hours: 'En la mañana',
      },
      contact: { whatsapp: '+1 000 000 0003' },
    },
  },

  // ----- Distinct detentions -----------------------------------------------------------------------------------
  {
    key: 'detencion-catequista-matagalpa',
    clientSubmissionId: 'af7ac577-aeb6-47d1-95da-22754be1f9bb',
    categoryId: 'detention_torture',
    started: { daysAgo: 9, hour: 2, minutes: 2_880 },
    contactChannels: [],
    signer: 'Persona Ficticia Cuatro',
    answers: {
      'A.testimonio_previo': 'no',
      'B.1a': 38,
      'B.1b': 36,
      'B.2a': 'female',
      'B.3a': ['no'],
      'B.4': 'Era maestra de primaria y catequista en mi parroquia. Tengo licenciatura en Ciencias de la Educación.',
      'B.5': ['faith_member', 'community_leader'],
      'B.6': 'Católica.',
      'B.7': 'Ninguna.',
      'B.8': ['stripped_nationality', 'denied_documents'],
      'B.9': 'Vivo en Guatemala. Estoy en trámite de protección como apátrida.',
      'C.1':
        'Daba clases en una escuela pública en la mañana y en la tarde ayudaba en la parroquia con la catequesis de los niños. También organizábamos las procesiones del barrio.',
      'C.2':
        'Desde 2022 la policía llegaba a las misas a tomar fotos. Un mes antes me citaron a la delegación y me dijeron que dejara de organizar actividades fuera del templo.',
      'C.3': 'No.',
      'C.4': 'Me dijeron que estaba acusada de propagar noticias falsas y de conspirar.',
      'C.5': 'Con que seguimos haciendo la procesión aunque nos dijeron que no.',
      'D.1':
        'Al terminar la procesión del sábado, cuando estaba guardando las imágenes en la parroquia, llegaron hombres de civil y dos patrullas. Me preguntaron mi nombre y me dijeron que los acompañara para una entrevista. Me subieron a una camioneta gris y me llevaron a la delegación de policía de Matagalpa. Esa noche ya no me dejaron salir.',
      'D.2': '2024-05-18',
      'D.3': 'place_of_worship',
      'D.4.cantidad': 6,
      'D.4': ['plainclothes_police', 'national_police_uniformed'],
      'D.5':
        'Los de civil llevaban jeans y camisas sin ningún distintivo, y uno tenía radio. Los de uniforme eran de la policía de Matagalpa.',
      'D.6': 'no',
      'D.7': 'no',
      'D.8': 'No me golpearon, pero me sujetaron del brazo y me dijeron que si me resistía iba a ser peor.',
      'D.9': 'Después allanaron mi casa y se llevaron mis libros, mi computadora y documentos de la parroquia.',
      'D.10': 'Las señoras de la parroquia que estaban ayudando a guardar las imágenes.',
      'D.11': 'Mi familia supo por los vecinos. Durante tres días la policía les dijo que yo no estaba ahí.',
      'E.lugares': [
        {
          place: 'Delegación departamental de Policía, Matagalpa',
          dates: '18 al 25 de mayo de 2024',
          authority: 'Policía Nacional',
          identified_by: 'La conocía',
        },
        {
          place: 'La Esperanza, Tipitapa',
          dates: 'Mayo a septiembre de 2024',
          authority: 'Sistema Penitenciario',
          identified_by: 'Me lo dijeron al llegar',
        },
      ],
      'E.1': 'Me registraron, me tomaron fotos y huellas.',
      'E.2': 'No me vendaron.',
      'F.1': 'over_48h',
      'F.2': 'No pude hablar con ningún abogado. Mi familia intentó contratar uno, pero no lo dejaron entrar.',
      'F.2.defensa': 'none',
      'F.3': 'Sí, todo el tiempo en Matagalpa y el primer mes en La Esperanza.',
      'F.4': 'yes',
      'F.6': ['false_news', 'national_integrity_treason'],
      'F.7': 'Nunca tuve juicio. Solo me llevaron una vez ante una jueza, dentro del penal.',
      'F.8': 'Me pidieron firmar un acta de mis pertenencias. Esa sí la pude leer.',
      'F.9': 'No hubo sentencia.',
      'F.10': 'no',
      'G.1': 'Era una celda para dos y estábamos cuatro mujeres. Dormíamos de dos en una colchoneta.',
      'G.2': 'no',
      'G.3': 'Comida dos veces al día, arroz y frijoles. El agua a veces faltaba.',
      'G.4': 'Teníamos un baño en la celda, pero casi nunca había agua.',
      'G.5': 'Al principio estuve sola en una celda unas dos semanas, sin hablar con nadie.',
      'G.6': 'Salíamos al patio una vez por semana, media hora.',
      'G.7': 'Mi familia pudo visitarme solo dos veces en cuatro meses.',
      'G.8': 'Pedí atención por una infección en la piel y tardaron un mes en verme.',
      'G.9': 'Me quitaron la Biblia y el rosario. No permitían que rezáramos en voz alta.',
      'G.10': 'no',
      'G.11': 'Las custodias se burlaban de mí por ser catequista.',
      'H.1':
        'No me golpearon. Me interrogaban muchas horas sobre el párroco y sobre quién organizaba la procesión. Me decían que nunca iba a volver a ver a mi familia.',
      'H.2': ['information', 'intimidate', 'discriminate'],
      'H.3.privaciones': ['sleep'],
      'H.3.ambiente': ['extreme_temperature'],
      'H.3.psicologica': ['threats_to_family', 'religious_humiliation', 'prolonged_isolation'],
      'H.4': 'Supe que a otra presa la castigaban dejándola sin visitas.',
      'H.5': 'Citaron a mi hermano a la policía para preguntarle por mí.',
      ...freq('ssosos-sos'),
      'J.1': 'Extraño mucho a mi familia y a mi comunidad. Me cuesta dormir.',
      'J.2': 'Un sacerdote aquí me acompaña. Me gustaría tener apoyo psicológico también.',
      'J.3': 'no',
      'K.1': 'banishment',
      'K.2':
        'En septiembre de 2024 me sacaron del penal de madrugada, junto con otras personas, y nos subieron a un avión a Guatemala. No me dejaron despedirme de nadie.',
      'K.3': 'Después me enteré de que me quitaron la nacionalidad y de que mi casa fue ocupada.',
      'K.4': 'No puedo regresar. No tengo pasaporte ni nacionalidad.',
      'L.perpetradores': [
        {
          name: 'No lo sé',
          institution: 'Policía Nacional, Matagalpa',
          features: 'Hombre joven de civil, con radio; era el que me interrogaba',
          role: 'executed',
          episodes: 'La detención y los interrogatorios',
          source: 'saw',
        },
      ],
      'L.1': 'Creo que las órdenes venían de Managua, porque decían que estaban esperando instrucciones.',
      'L.2': 'La jueza nunca preguntó cómo me trataban.',
      'M.1': 'Otras presas que estuvieron conmigo y que también fueron desterradas.',
      'M.2': ['media'],
      'M.3': 'Hay fotos de la procesión en redes sociales.',
      'N.1': 'No. Estando presa no se podía, y mi familia tenía miedo.',
      'N.2': ['fear_reprisals', 'detained_or_abroad'],
      'N.3': 'No.',
      'O.1': 'Perdí mi trabajo de maestra, mi casa y mis cosas.',
      'O.2': 'Los niños de la parroquia se quedaron sin catequesis. Mi mamá está enferma y no puedo verla.',
      'O.3': ['restitution', 'public_truth', 'non_repetition'],
      'P.1': 'Pido que no se olviden de quienes siguen presos por su fe.',
      'P.3': ['psychological', 'legal', 'refuge_immigration'],
      'P.4': 'agreed',
    },
  },
  {
    key: 'detencion-periodista-jinotepe',
    clientSubmissionId: '593dcbcb-2f66-415a-9d3d-dc91ec8e12f8',
    categoryId: 'detention_torture',
    started: { daysAgo: 2, hour: 1, minutes: 55 },
    urgent: true,
    contactChannels: ['signal'],
    signer: 'Persona Ficticia Cinco',
    recordings: [{ question: 'H.1', voice: 'Eddy (Spanish (Mexico))', transcription: 'pending' }],
    answers: {
      'B.2b': 'Hombre',
      'B.3c': 'Español',
      'B.6': 'Católico',
      'E.1': 'Me tomaron fotos y huellas y me quitaron la faja y los cordones de los zapatos. No hubo examen médico.',
      'F.5': 'Mi abogada presentó un recurso de exhibición personal el segundo día. Nunca lo resolvieron.',
      'G.4':
        'Había un inodoro sin puerta dentro de la celda. El jabón y la ropa limpia los llevaba mi familia, cuando los dejaban pasar.',
      'G.5': 'No. Estuve siempre con otros cuatro detenidos.',
      'G.6': 'No me sacaron al aire libre en los 19 días.',
      'G.9': 'Podía rezar en la celda, pero no me dejaron tener la Biblia que llevó mi pareja.',
      'G.10': 'no',
      'G.11': 'Sí. Me decían "el periodista" y se burlaban de que ahora no podía publicar nada.',
      'H.episodios': [
        {
          when: 'Del 22 al 30 de septiembre de 2026, casi cada noche',
          place: 'Oficina de la delegación de Jinotepe',
          objects: 'Ninguno',
          duration_frequency: 'Dos o tres horas cada vez',
          people_roles: 'El jefe preguntaba; un agente de civil escribía',
          demands: 'Nombres de quienes me pasaban información y de quién pagaba mi página',
          senses: 'Una lámpara fuerte en la cara',
          medical_present: 'no',
          immediate_effects: 'Crisis de asma y no podía dormir',
        },
      ],
      'H.3.detalles': 'No me golpearon. Me interrogaban de noche y no me dejaban dormir antes de las audiencias.',
      'H.4': 'La segunda noche oí cómo golpeaban a un muchacho en la celda de al lado.',
      'I.zonas': [
        {
          area: 'chest_abdomen',
          immediate: 'Crisis de asma, me faltaba el aire',
          duration: 'Varias horas',
          current: 'Me ahogo más seguido desde entonces',
        },
      ],
      'I.1': 'No tengo cicatrices.',
      'I.2': 'No me golpearon. Tuve dolores de cabeza por no dormir.',
      'I.3': 'No.',
      'I.4':
        'Adentro no me atendió nadie. Al salir me vio un médico del centro de salud de Jinotepe y me cambió el inhalador. Tengo la receta.',
      'I.5': 'Me canso más rápido y no puedo caminar mucho sin el inhalador.',
      'J.2': 'No he recibido apoyo. Me gustaría hablar con alguien.',
      'K.4': 'No he salido del país. Tengo prohibido salir de Jinotepe.',
      'L.2': 'La jueza leyó el acta de la policía y no preguntó cómo me habían tratado.',
      'M.1': 'Mi pareja y mi suegra vieron la detención. Un compañero de celda podría hablar de las noches de interrogatorio.',
      'O.2':
        'Mi pareja tuvo que buscar otro trabajo y mi suegra se enfermó de los nervios. Los vecinos ya no se atreven a contarme sus problemas.',
      'A.testimonio_previo': 'no',
      'B.1a': 31,
      'B.1b': 31,
      'B.2a': 'male',
      'B.2c': 'Él',
      'B.3a': ['no'],
      'B.4': 'Periodista en una radio comunitaria de Carazo. Soy licenciado en Comunicación.',
      'B.5': ['journalist'],
      'B.7': 'Tengo asma.',
      'B.8': ['denied_documents'],
      'B.9': 'Sigo en Nicaragua, en mi casa, con casa por cárcel.',
      'C.1':
        'Tenía un programa de noticias locales en la radio y una página en redes donde publicaba las denuncias de los vecinos sobre el agua, la basura y los precios.',
      'C.2':
        'Desde 2025 me llamaban de números desconocidos para decirme que dejara de publicar. La radio cerró en marzo de 2026 y yo seguí publicando solo en redes.',
      'C.3': 'En 2025 me citaron a la delegación, me tuvieron una tarde y me dejaron ir.',
      'C.4': 'Me dijeron que estaba acusado de propagar noticias falsas por mis publicaciones.',
      'C.5': 'Con una publicación sobre la falta de medicamentos en el hospital de Jinotepe.',
      'D.1':
        'Llegaron a mi casa un lunes como a las seis de la tarde. Eran policías de uniforme y otros de civil. Me dijeron que tenía que acompañarlos y no me dejaron llamar a nadie. Me llevaron a la delegación de Jinotepe.',
      'D.2': '2026-09-21',
      'D.3': 'home',
      'D.4.cantidad': 7,
      'D.4': ['national_police_uniformed', 'plainclothes_police'],
      'D.5': 'Los uniformados eran de la policía de Carazo. Los de civil tenían camisas tipo polo y uno filmaba todo con un teléfono.',
      'D.6': 'no',
      'D.7': 'no',
      'D.8': 'En la detención no me golpearon, pero me empujaron dentro de la patrulla.',
      'D.9': 'Revisaron toda la casa y se llevaron el teléfono, la computadora, la grabadora y unas memorias USB.',
      'D.10': 'Mi pareja y mi suegra.',
      'D.11': 'Mi pareja vio todo. No le dijeron adónde me llevaban; lo supo al día siguiente.',
      'E.lugares': [
        {
          place: 'Delegación de Policía de Jinotepe, Carazo',
          dates: '21 de septiembre al 10 de octubre de 2026',
          authority: 'Policía Nacional',
          identified_by: 'La conozco',
        },
      ],
      'E.2': 'No.',
      'F.1': 'over_48h',
      'F.2': 'Mi familia contrató una abogada, pero solo la pude ver en la audiencia.',
      'F.2.defensa': 'chosen_lawyer',
      'F.3': 'Los primeros ocho días no pude ver a nadie.',
      'F.4': 'no',
      'F.6': ['false_news'],
      'F.7': 'Hubo una audiencia en el juzgado de Jinotepe. La jueza me dio casa por cárcel mientras sigue el proceso.',
      'F.8': 'Me hicieron firmar un compromiso de no publicar nada.',
      'F.9': 'El proceso sigue abierto. Todavía no hay sentencia.',
      'F.10': 'yes',
      'G.1': 'Era una celda con otros cuatro hombres y una sola banca de cemento.',
      'G.2': 'yes',
      'G.3': 'Mi familia llevaba comida, pero a veces no la dejaban pasar.',
      'G.7': 'Me dejaron ver a mi pareja dos veces, diez minutos cada vez.',
      'G.8': 'Tuve una crisis de asma y tardaron horas en dejar pasar mi inhalador.',
      'H.1':
        'Me interrogaron varias veces sobre quiénes me pasaban información y quién pagaba mi página. Me amenazaron con mandarme a La Modelo por años si no les daba nombres. No me golpearon.',
      'H.2': ['information', 'intimidate'],
      'H.3.privaciones': ['sleep', 'medical_care'],
      'H.3.psicologica': ['threats_to_family', 'insults'],
      'H.5': 'Citaron a mi pareja a la delegación y le dijeron que la iban a despedir de su trabajo.',
      ...freq('sososnoosn'),
      'J.1': 'Vivo con miedo de que vuelvan. No duermo bien.',
      'J.3': declined('prefer_not'),
      'K.1': 'house_arrest',
      'K.2':
        'Me liberaron el 10 de octubre de 2026 con casa por cárcel. Tengo que presentarme a firmar cada lunes y no puedo salir de Jinotepe ni publicar nada.',
      'K.3':
        'El 26 de noviembre me llegó una nueva citación sin explicar el motivo. Una patrulla pasa varias veces al día frente a la casa. Creo que me van a volver a detener.',
      'L.perpetradores': [
        {
          name: 'No lo sé',
          institution: 'Policía Nacional, Carazo',
          features: 'Hombre mayor de civil, era el jefe; los otros le decían "jefe"',
          role: 'ordered',
          episodes: 'La detención y los interrogatorios',
          source: 'saw',
        },
      ],
      'L.1': 'Creo que el jefe de la delegación recibía órdenes de Managua.',
      'M.2': ['court_documents', 'media'],
      'M.3': 'La abogada guarda los documentos. Mis publicaciones las borraron, pero algunos vecinos guardaron capturas.',
      'N.1': 'Mi abogada presentó escritos en el juzgado. No hubo respuesta.',
      'N.3': 'No.',
      'O.1': 'Perdí mi trabajo y mi equipo de trabajo.',
      'O.3': ['non_repetition', 'public_truth'],
      'P.1': 'Necesito ayuda urgente. Tengo miedo de presentarme otra vez en la delegación el lunes.',
      'P.2': 'Nervioso.',
      'P.3': ['protection', 'legal'],
      'P.4': 'agreed',
    },
    identity: {
      answers: {
        full_name: 'Persona Ficticia Cinco',
        secure_contact: pick('signal', { signal: 'ficticio_cinco.05' }),
        secure_contact_hours: 'A cualquier hora. Por favor no llamar por teléfono normal.',
        lawyer: 'Sí, una abogada de Carazo (Abogada Ficticia Cinco).',
      },
      contact: { signal: 'ficticio_cinco.05' },
    },
  },

  // ----- Persecution -------------------------------------------------------------------------------------------
  {
    key: 'persecucion-profesor-leon',
    clientSubmissionId: '2685e54f-1c05-4179-8178-86a2346fc1bd',
    categoryId: 'persecution',
    started: { daysAgo: 19, hour: 10, minutes: 60 },
    contactChannels: ['email'],
    signer: 'Persona Ficticia Seis',
    answers: {
      'A.relacion': 'directly_affected',
      'A.testimonio_previo': pick('yes', { yes: 'Ante la Comisión Interamericana, en 2024.' }),
      'B.1a': 58,
      'B.1b': 'male',
      'B.3': 'Soy de León y vivía en León.',
      'B.4': 'Profesor universitario de Historia, con doctorado.',
      'B.5': pick('other', { other: 'Profesor universitario y columnista de opinión' }),
      'B.7': 'Vivo en España. Tengo la nacionalidad española desde 2024.',
      'C.1':
        'Fui profesor durante 25 años. Escribía columnas de opinión sobre historia y democracia en un medio digital y participaba en foros de la sociedad civil.',
      'C.2': 'Pertenecía a una asociación de académicos independientes, que fue cancelada en 2022.',
      'C.3':
        'Empezó en 2018, cuando firmé una carta pública de profesores pidiendo que no se reprimiera a los estudiantes. Desde entonces me vigilaban.',
      'D.cronologia': [
        {
          date: '2018-06-10',
          type: 'Vigilancia',
          responsible: 'Policía Nacional',
          description: 'Patrullas frente a mi casa durante semanas',
          evidence: 'no',
        },
        {
          date: '2022-03-01',
          type: 'Despido',
          responsible: 'Autoridades universitarias',
          description: 'Me despidieron sin explicación después de 25 años',
          evidence: 'yes',
        },
        {
          date: '2022-08-15',
          type: 'Prohibición de entrada',
          responsible: 'Dirección de Migración y Extranjería',
          description: 'Al volver de un congreso en Costa Rica no me dejaron entrar al país',
          evidence: 'no',
        },
        {
          date: '2023-02-15',
          type: 'Desnacionalización',
          responsible: 'Tribunal de Apelaciones de Managua',
          description: 'Aparecí en una lista de personas declaradas traidoras a la patria',
          evidence: 'yes',
        },
      ],
      'D.1': ['surveillance', 'dismissal', 'travel_ban', 'denationalization', 'confiscation', 'stigmatization'],
      'E.1': 'Me acusaron de traidor por mis columnas. El medio digital donde escribía fue cerrado.',
      'E.2': 'La asociación de académicos fue cancelada por la Asamblea Nacional en 2022.',
      'F.1': ['law_1055'],
      'F.2': 'yes',
      'G.1': 'Me enteré por las noticias. Leyeron una lista en televisión y mi nombre estaba ahí.',
      'G.2': ['records_erased', 'pension_lost', 'degrees_annulled', 'property_lost'],
      'H.1': 'A mi hermana, que vive en León, la citaron varias veces para preguntarle por mí. A mi hijo le negaron el pasaporte.',
      'I.responsables': [
        {
          name: 'No lo sé',
          institution: 'Dirección de Migración y Extranjería',
          features: 'Oficiales del aeropuerto',
          role: 'executed',
          source: 'direct',
        },
        {
          name: 'Magistrados del Tribunal de Apelaciones',
          institution: 'Poder Judicial',
          features: 'Firmaron la sentencia',
          role: 'authorized',
          source: 'third_party',
        },
      ],
      'J.1': ['official_documents', 'media_posts'],
      'J.3': 'No. Estando fuera del país no tenía cómo.',
      'J.3.impedimentos': ['outside_country', 'distrust_institutions'],
      'K.1': 'Perdí mi salario, mi pensión y mi casa en León, que fue confiscada.',
      'K.2': 'Tengo insomnio. Estar lejos de mi madre, que es mayor, me duele mucho.',
      'K.3': ['restitution', 'public_truth', 'non_repetition'],
      'L.2': 'Bien, con esperanza.',
      'L.3': ['legal'],
    },
    identity: {
      answers: {
        full_name: 'Persona Ficticia Seis',
        alias: 'Profesor Seis',
        id_document_type: 'passport',
        id_document: 'X0000006 (ficticio)',
        secure_contact: pick('email', { email: 'persona.ficticia.seis@example.org' }),
        secure_contact_hours: 'Cualquier día',
      },
      contact: { email: 'persona.ficticia.seis@example.org' },
    },
  },
  {
    key: 'persecucion-defensora-esteli',
    clientSubmissionId: '916df2d2-f8de-48fd-8332-93e47160d344',
    categoryId: 'persecution',
    started: { daysAgo: 1, hour: 3, minutes: 40 },
    urgent: true,
    contactChannels: [],
    signer: 'Persona Ficticia Siete',
    recordings: [
      { question: 'C.1', voice: 'Paulina', transcription: 'pending' },
      { question: 'L.1', voice: 'Paulina', transcription: 'on_device' },
    ],
    answers: {
      'B.1c': 'Mujer',
      'B.2c': 'Español',
      'B.7': 'Vivo en Nicaragua, en Estelí.',
      'C.2':
        'Soy parte de un grupo de madres y hermanas de presos políticos. Yo organizaba las visitas y llevaba la lista de los presos de Estelí.',
      'E.1': 'Dejé de publicar en 2024. Me llamaron para decirme que si seguía hablando con periodistas me iban a llevar.',
      'E.3': 'El sacerdote de mi parroquia me pidió que no llegara a misa, porque la policía le preguntaba por mí.',
      'E.4': 'No me impidieron votar, pero no fui a votar por miedo.',
      'G.1': 'No me han quitado la nacionalidad, pero tengo miedo de que me pase como a otras defensoras.',
      'I.1': 'Creo que las órdenes vienen del jefe de la policía de Estelí y de la secretaria política del barrio.',
      'J.4': 'No. Quiero pedir medidas cautelares a la CIDH.',
      'K.1': 'Perdí a mis clientas de costura porque les da miedo llegar a mi casa. Gano menos de la mitad que antes.',
      'A.relacion': 'directly_affected',
      'A.testimonio_previo': 'no',
      'B.1a': 44,
      'B.1b': 'female',
      'B.2a': ['no'],
      'B.3': 'Estelí.',
      'B.4': 'Defensora de derechos humanos y costurera. Bachiller.',
      'B.5': ['hr_defender', 'relative_of_detainee_or_exile'],
      'B.6': pick('yes', { yes: 'Tengo problemas de presión.' }),
      'C.1': 'Acompañaba a familias de presos políticos para que pudieran visitarlos y conseguir abogados. También cosía para mantener a mis hijos.',
      'C.3': 'Empezó en 2023, cuando detuvieron a mi hermano. Desde que empecé a buscarlo, la policía empezó a llegar a mi casa.',
      'D.cronologia': [
        {
          date: '2023-04-10',
          type: 'Detención de un familiar',
          responsible: 'Policía Nacional',
          description: 'Detuvieron a mi hermano',
          evidence: 'no',
        },
        {
          date: '2025-06-01',
          type: 'Presentarse a firmar',
          responsible: 'Policía de Estelí',
          description: 'Me obligan a presentarme cada semana en la delegación',
          evidence: 'no',
        },
        {
          date: '2026-11-15',
          type: 'Asedio',
          responsible: 'Policía y personas del barrio',
          description: 'Patrullas y personas de civil se quedan día y noche frente a mi casa',
          evidence: 'yes',
        },
      ],
      'D.1': ['surveillance', 'police_siege_home', 'periodic_reporting', 'travel_ban', 'threats', 'summons_interrogation'],
      'E.2': 'Ya no puedo reunirme con las otras madres. Si alguien llega a mi casa, la policía lo para y le pide la cédula.',
      'F.1': ['not_informed'],
      'F.2': 'no',
      'H.1': 'Mi hermano sigue preso. A mi hija la expulsaron de la universidad este año sin darle ninguna razón.',
      'I.responsables': [
        {
          name: 'No sé el nombre',
          institution: 'Policía Nacional, Estelí',
          features: 'El jefe de sector, un hombre bajo y gordo que llega en moto',
          role: 'executed',
          source: 'direct',
        },
        {
          name: 'Una vecina del comité del barrio',
          institution: 'Estructuras del partido en el barrio',
          features: 'Toma fotos de quien me visita',
          role: 'tolerated',
          source: 'direct',
        },
      ],
      'J.1': ['photos_videos', 'messages', 'witnesses'],
      'J.2': 'Los vecinos ven las patrullas todos los días.',
      'J.3': 'No, porque la misma policía es la que me vigila.',
      'J.3.impedimentos': ['fear_of_reprisals', 'distrust_institutions'],
      'K.2': 'No duermo. Mis hijos tienen miedo de salir a la calle.',
      'K.3': ['non_repetition', 'punishment'],
      'L.1':
        'Desde hace dos semanas hay una patrulla día y noche frente a mi casa, y ayer me dijeron que el lunes me iban a llevar. Tengo miedo de que me detengan como a mi hermano.',
      'L.2': 'Con mucho miedo.',
      'L.3': ['protection', 'legal', 'psychological'],
    },
  },

  // ----- Cluster los-ficticios ---------------------------------------------------------------------------------
  {
    key: 'desplazamiento-los-ficticios-cooperativa',
    clientSubmissionId: '2f5862e5-f625-4e80-9789-236ce572594a',
    categoryId: 'displacement',
    cluster: 'los-ficticios',
    started: { daysAgo: 16, hour: 1, minutes: 80 },
    contactChannels: ['whatsapp'],
    signer: 'Persona Ficticia Ocho',
    answers: {
      'A.relacion': 'directly_affected',
      'A.testimonio_previo': 'no',
      'B.1a': 47,
      'B.1b': 'female',
      'B.2a': ['no'],
      'B.3': 'Soy de Jinotega. Vivía en la comarca Los Ficticios, en San Rafael del Norte.',
      'B.4': 'Agricultora; cultivaba café y granos básicos. Estudié hasta sexto grado.',
      'B.5': ['community_leader'],
      'B.7': 'Vivo en Costa Rica. Solicité refugio y tengo el carné de solicitante.',
      'C.1': 'Tenía mi parcela de café y era la coordinadora de una cooperativa de mujeres de la comarca. Vivía con mis tres hijos y mi mamá.',
      'C.2':
        'El secretario político de la comarca, al que todos llaman "Don Ficticio", decía en las reuniones que la cooperativa estaba con la oposición. La policía de San Rafael del Norte me citó dos veces en 2022.',
      'C.3': ['political_opinion'],
      'D.1':
        'En septiembre de 2022 llegaron a mi casa de noche Don Ficticio y dos policías del sector. Me dijeron que tenía una semana para entregar las tierras de la cooperativa o me iban a llevar presa. A la semana vi cómo detenían a un compañero de la cooperativa y decidí irme antes de que me pasara lo mismo.',
      'D.2': 'forced_by_risk',
      'D.3': 'Salí el 8 de octubre de 2022 hacia Costa Rica.',
      'D.4': 'Salí con mis dos hijos menores. Mi hijo mayor y mi mamá se quedaron en la comarca.',
      'E.1': 'irregular',
      'E.3': 'Pagamos a un guía y en el camino nos pidió más dinero. No sufrimos violencia.',
      'F.4': 'yes',
      'G.1': 'Solicité refugio en noviembre de 2022. Todavía no tengo respuesta.',
      'G.2': 'Llevo cuatro años esperando. Tengo permiso de trabajo, pero el carné vence seguido.',
      'G.3': 'Trabajo en fincas por temporada. Me ha costado que atiendan a mis hijos en la clínica.',
      'H.1': ['pressure_on_relatives', 'property_confiscation'],
      'H.2': 'Don Ficticio le dijo a mi mamá que si yo volvía me iban a detener. Mi parcela ahora la usa un familiar de él.',
      'H.3': 'A mi hijo mayor lo citaron a la policía en 2023 para preguntarle por mí.',
      'I.1': 'Dejé mi parcela de dos manzanas con café, la casa y una vaca. Ahora todo lo ocupa un familiar del secretario político.',
      'I.2': 'yes',
      'J.1': 'Quiero volver, pero solo si cambia la situación y me devuelven mi tierra sin que me persigan.',
      'J.2': 'Necesito que me resuelvan el refugio y protección para mi hijo que sigue allá.',
      'K.responsables': [
        {
          name: 'Alias "Don Ficticio"',
          institution: 'Secretario político del partido en la comarca',
          features: 'Hombre de unos 60 años, de sombrero, anda en una moto roja',
          role: 'ordered',
          source: 'direct',
        },
        {
          name: 'No sé',
          institution: 'Policía Nacional, San Rafael del Norte',
          features: 'Dos policías del sector, uno joven y uno mayor',
          role: 'carried_out',
          source: 'direct',
        },
      ],
      'L.1': ['messages', 'witnesses'],
      'L.2': 'Mi mamá y otras socias de la cooperativa.',
      'L.3': 'No denuncié.',
      'L.3_impedimento': ['fear_of_reprisals', 'distrust_institutions'],
      'M.1': 'Perdí la cosecha de ese año, la parcela y la casa.',
      'M.3': ['restitution', 'non_repetition'],
      'N.2': 'Aliviada de que alguien me escuche.',
      'N.3': ['legal', 'immigration', 'humanitarian'],
    },
    identity: {
      answers: {
        full_name: 'Persona Ficticia Ocho',
        alias: 'Doña Ocho',
        secure_contact: pick('whatsapp', { whatsapp: '+506 0000 0008' }),
        secure_contact_hours: 'En la noche',
        witnesses: [{ name: 'Una socia de la cooperativa', contact: 'Por medio de mí' }],
      },
      contact: { whatsapp: '+506 0000 0008' },
    },
  },
  {
    key: 'desplazamiento-los-ficticios-joven',
    clientSubmissionId: '6dea4223-2e88-4baf-9bae-cb5da96d70dd',
    categoryId: 'displacement',
    cluster: 'los-ficticios',
    started: { daysAgo: 6, hour: 4, minutes: 45 },
    contactChannels: [],
    signer: 'Persona Ficticia Nueve',
    answers: {
      'A.relacion': 'directly_affected',
      'A.testimonio_previo': 'no',
      'B.1a': 24,
      'B.1b': 'male',
      'B.3': 'Jinotega, comarca Los Ficticios, en San Rafael del Norte.',
      'B.4': 'Trabajaba en la finca de mi familia. Terminé la secundaria.',
      'B.5': ['none'],
      'B.7': 'Estoy en Costa Rica. Soy solicitante de refugio.',
      'C.1': 'Vivía con mis papás y ayudaba con el café. Jugaba en el equipo de fútbol de la comarca y le llevaba las cuentas a la cooperativa de mujeres.',
      'C.2': 'Después de que la coordinadora de la cooperativa se fue, en 2022, el secretario político empezó a decir que yo también era de los que estaban contra el gobierno.',
      'C.3': ['political_opinion', 'family_link'],
      'D.1':
        'En febrero de 2023 me citaron a la delegación de San Rafael del Norte. Me preguntaron por la cooperativa y por la señora que se había ido a Costa Rica, y me dijeron que si no colaboraba me iban a acusar. Me pidieron que vigilara a los vecinos. Dos semanas después me fui.',
      'D.2': 'forced_by_risk',
      'D.3': 'Salí en marzo de 2023 hacia Costa Rica.',
      'D.4': 'Salí solo. Mis papás y mis hermanas siguen en la comarca.',
      'E.1': 'irregular',
      'E.3': 'En el camino me robaron el dinero y el teléfono.',
      'F.4': 'yes',
      'G.1': 'Pedí refugio en abril de 2023. Me lo negaron en primera instancia y apelé.',
      'G.3': 'Trabajo en construcción, sin contrato.',
      'G.4': 'A veces en el trabajo me dicen cosas por ser nica.',
      'H.1': ['pressure_on_relatives'],
      'H.3': 'Don Ficticio le dice a mi papá que yo soy un traidor y que no me deje volver.',
      'I.1': 'Nada propio. La finca es de mis papás.',
      'J.1': 'Quiero volver cuando se pueda. Ahora no es seguro.',
      'K.responsables': [
        {
          name: 'Le dicen "Don Ficticio"',
          institution: 'Secretario político de la comarca',
          features: 'Señor mayor, de sombrero y moto roja',
          role: 'ordered',
          source: 'direct',
        },
        {
          name: 'No sé',
          institution: 'Policía Nacional, San Rafael del Norte',
          features: 'El oficial que me interrogó, joven y delgado',
          role: 'carried_out',
          source: 'direct',
        },
      ],
      'K.1': 'Creo que Don Ficticio le pasaba los nombres a la policía.',
      'L.1': ['none'],
      'L.3': 'No.',
      'L.3_impedimento': ['fear_of_reprisals'],
      'M.2': 'Mi mamá llora todos los días por teléfono. Yo me siento solo.',
      'M.3': ['non_repetition', 'public_truth'],
      'N.1': 'La coordinadora de la cooperativa también tuvo que salir. Ella sabe más.',
      'N.3': ['immigration', 'legal'],
    },
  },

  // ----- Cluster masaya-pgr-2023 -------------------------------------------------------------------------------
  {
    key: 'confiscacion-masaya-taller',
    clientSubmissionId: '35b13241-35d9-4bf2-9501-f59cef97abb5',
    categoryId: 'confiscation',
    cluster: 'masaya-pgr-2023',
    started: { daysAgo: 14, hour: 19, minutes: 65 },
    contactChannels: ['email', 'signal'],
    signer: 'Persona Ficticia Diez',
    answers: {
      'A.relacion': 'directly_affected',
      'A.testimonio_previo': 'no',
      'B.1a': 61,
      'B.1b': 'male',
      'B.3': 'Nací en Masaya y vivía en el barrio Monimbó.',
      'B.4': 'Artesano, dueño de un taller de hamacas. Estudié hasta tercer año de secundaria.',
      'B.5': ['business_owner', 'political_activist'],
      'B.7': 'Vivo en Costa Rica desde 2021, con refugio.',
      'C.1': ['home', 'business'],
      'C.titular': 'family_co_owners',
      'C.ubicacion': 'Masaya, municipio de Masaya',
      'C.descripcion':
        'Una casa de bloque de dos plantas con un taller atrás donde trabajaban seis artesanos haciendo hamacas. Al frente teníamos una pequeña tienda.',
      'C.valor': 'Calculo unos 80,000 dólares entre la casa, el taller y las máquinas, por lo que valen las casas del barrio.',
      'C.documentos': ['deed', 'registry_entry'],
      'C.documentos_ubicacion': 'Tengo copias escaneadas. Los originales los guarda una hermana en Masaya.',
      'D.1':
        'En junio de 2023 llegó una funcionaria de la Procuraduría, con chaleco blanco y una carpeta, acompañada de patrullas de la Policía de Masaya. Leyó un acta y le dijo a mi hermana, que cuidaba la casa, que tenía una hora para salir. Cambiaron los candados y pusieron un rótulo diciendo que el inmueble era propiedad del Estado.',
      'D.2': ['occupation_by_authorities', 'attorney_general_order', 'after_denationalization_exile'],
      'D.3': 'Ahora funciona ahí una oficina del gobierno. El taller lo cerraron.',
      'E.1': 'Leyeron un acta de ocupación de la Procuraduría General de la República. No le dejaron copia a mi hermana.',
      'E.2': 'no',
      'E.3': 'Dijeron que el bien estaba abandonado porque yo estaba fuera del país.',
      'E.4': 'no',
      'F.1': 'Sí. Yo había salido en 2021 después de que me acusaron de financiar las protestas de 2018 en Monimbó.',
      'F.2': 'En el mismo barrio ocuparon otras casas, y ese mismo año también el local de una asociación de artesanos.',
      'G.1': 'Una abogada consultó en el Registro Público de Masaya y la casa ya aparece inscrita a nombre del Estado.',
      'H.responsables': [
        {
          name: 'No sé el nombre',
          institution: 'Procuraduría General de la República',
          identifying_features: 'Mujer de unos 40 años, chaleco blanco, carpeta azul; leyó el acta',
          role: 'executed',
          source: 'Mi hermana la vio',
        },
        {
          name: 'No sé',
          institution: 'Policía Nacional, Masaya',
          identifying_features: 'Dos patrullas con unos ocho agentes',
          role: 'executed',
          source: 'Mi hermana y los vecinos',
        },
      ],
      'I.1': ['official_documents', 'photos_videos', 'witnesses'],
      'I.2': 'Mi hermana y varios vecinos de la cuadra.',
      'I.3': 'No se denunció.',
      'I.3_impedimentos': ['fear_of_reprisals', 'outside_country'],
      'J.1': 'Perdí la casa, el taller, las máquinas y lo que dejaba la tienda.',
      'J.3': 'La casa y el taller valen unos 80,000 dólares. El taller dejaba unos 800 dólares al mes.',
      'J.4': 'restitution',
      'J.5': ['recover_losses', 'public_acknowledgment'],
      'K.2': 'Con rabia, pero con la esperanza de que algún día haya justicia.',
      'K.3': ['legal_advice'],
    },
    identity: {
      answers: {
        full_name: 'Persona Ficticia Diez',
        id_document_type: pick('other', { other: 'Cédula de identidad' }),
        id_document: '000-000000-0010X (ficticia)',
        lawyer: 'Una abogada en Costa Rica me orienta, pero no lleva el caso.',
      },
      contact: { email: 'persona.ficticia.diez@example.org', signal: 'ficticio_diez.10' },
    },
  },
  {
    key: 'confiscacion-masaya-asociacion',
    clientSubmissionId: 'cf33a144-9d42-4cca-a712-1af5f532420c',
    categoryId: 'confiscation',
    cluster: 'masaya-pgr-2023',
    started: { daysAgo: 8, hour: 17, minutes: 75 },
    contactChannels: [],
    signer: 'Persona Ficticia Once',
    consentDenied: ['receive_evidence'],
    answers: {
      'A.relacion': 'directly_affected',
      'A.testimonio_previo': pick('yes', { yes: 'Ante un relator de la ONU, junto con otras organizaciones, en 2024.' }),
      'B.1a': 52,
      'B.1b': 'female',
      'B.3': 'Nací en Masaya y vivo en Masaya.',
      'B.4': 'Administradora de empresas. Era la presidenta de la asociación.',
      'B.5': ['institution_representative'],
      'B.7': 'Sigo en Nicaragua.',
      'C.1': ['ngo_assets', 'vehicle'],
      'C.titular': 'organization',
      'C.ubicacion': 'Masaya, municipio de Masaya',
      'C.descripcion':
        'El local de la Asociación Ficticia de Artesanos de Masaya: una casa grande con salón de capacitación, oficina y bodega. También teníamos una camioneta.',
      'C.documentos': ['deed', 'registry_entry', 'invoices'],
      'C.documentos_ubicacion': 'Se quedaron dentro del local cuando lo ocuparon.',
      'D.1':
        'En mayo de 2023 la Asamblea canceló la personería jurídica de la asociación. En agosto llegó una funcionaria de la Procuraduría con chaleco blanco, junto con patrullas de la Policía de Masaya. Nos sacaron del local, hicieron un inventario sin dejarnos verlo y se llevaron la camioneta.',
      'D.2': ['transfer_after_deregistration', 'occupation_by_authorities', 'attorney_general_order'],
      'D.3': 'Ahora es un centro de la alcaldía.',
      'E.1': 'La cancelación nos la notificaron por La Gaceta. Para la ocupación solo leyeron un acta de la Procuraduría.',
      'E.2': 'no',
      'E.3': 'Dijeron que, al cancelarse la personería, los bienes pasaban al Estado.',
      'E.4': 'no',
      'F.1': 'Sí. A varias socias las citaron a la policía y a mí me retuvieron el pasaporte.',
      'F.2': 'Ese mismo año en Masaya ocuparon casas de personas que estaban en el exilio.',
      'G.1': 'Supimos por un notario que el local ya está inscrito a nombre del Estado en el Registro de Masaya.',
      'G.2': 'Se perdieron los archivos de veinte años de trabajo y las piezas de artesanía de la exposición.',
      'H.responsables': [
        {
          name: 'No sé',
          institution: 'Procuraduría General de la República',
          identifying_features: 'Funcionaria con chaleco blanco y carpeta; leyó el acta',
          role: 'executed',
          source: 'La vi yo',
        },
        {
          name: 'No sé',
          institution: 'Policía Nacional, Masaya',
          identifying_features: 'Varias patrullas',
          role: 'executed',
          source: 'Las vi yo',
        },
        {
          name: 'No sé',
          institution: 'Ministerio del Interior',
          identifying_features: 'Firmó la cancelación',
          role: 'authorized',
          source: 'La Gaceta',
        },
      ],
      'H.1': 'Creo que la orden vino de la Procuraduría en Managua.',
      'I.1': ['official_documents', 'witnesses'],
      'I.3': 'No denunciamos.',
      'I.3_impedimentos': ['fear_of_reprisals', 'distrust_institutions'],
      'J.1': 'Perdimos el local, la camioneta, el equipo y los archivos.',
      'J.2': 'Las artesanas que dependían de la asociación perdieron sus ingresos.',
      'J.4': 'both',
      'J.5': ['recover_losses', 'non_repetition'],
      'K.2': 'Cansada.',
    },
  },

  // ----- Gender ------------------------------------------------------------------------------------------------
  {
    key: 'genero-madre-granada',
    clientSubmissionId: 'bedc424f-a8d5-4334-bc78-ed6bf186633f',
    categoryId: 'gender',
    started: { daysAgo: 11, hour: 3, minutes: 110 },
    contactChannels: [],
    signer: 'Persona Ficticia Doce',
    consentDenied: ['anonymous_public', 'reveal_name_confidentially', 'record_audio'],
    answers: {
      'A.relacion': 'directly_affected',
      'A.testimonio_previo': 'no',
      'B.1a': 39,
      'B.1b': 'female',
      'B.3': 'Soy de Granada y vivía en Granada.',
      'B.4': 'Comerciante. Bachiller.',
      'B.5': ['relative_of_victim', 'women_rights_defender'],
      'B.7': 'Vivo en Panamá. Tengo una visa temporal.',
      'B.consentimiento_vs_registro': 'yes',
      'B.consentimiento_vs_compartir': 'yes_anonymous',
      'C.1':
        'Mi esposo estaba preso por razones políticas. En septiembre de 2020 fui a una vigilia de madres y esposas en Granada y al salir me detuvieron en un retén. Estuve presa dos meses en La Esperanza.',
      'C.2': 'yes',
      'C.3': 'Creo que me detuvieron por ser la esposa de un preso político y por denunciar en redes cómo lo trataban.',
      'D.sexual': ['forced_nudity', 'invasive_body_searches'],
      'D.psicologica': pick(['sexist_insults', 'threats_against_children'], {
        sexist_insults: 'Me decían que una mujer decente no anda en la calle protestando.',
      }),
      'D.familia': ['separation_from_children', 'visits_denied'],
      'D.salud_reproductiva': ['menstrual_products_denied'],
      'E.episodios': [
        {
          date: '2020-09-12',
          place: 'Retén en la entrada de Granada y luego la delegación',
          people_present: 'Policías hombres y una policía mujer',
          said_demanded: 'Que dejara de publicar sobre mi esposo',
          duration_frequency: 'Una noche',
          injuries_effects: 'Mucho miedo y vergüenza',
        },
        {
          date: 'Septiembre a noviembre de 2020',
          place: 'La Esperanza, Tipitapa',
          people_present: 'Custodias',
          said_demanded: 'Que firmara que me trataban bien',
          duration_frequency: 'Cada vez que había requisa',
          injuries_effects: 'Ansiedad',
        },
      ],
      'F.2': 'Desde entonces tengo pesadillas y me sobresalto cuando veo una patrulla. Me siento culpable por haber dejado a mis hijos.',
      'F.3': 'En Panamá voy a un grupo de apoyo para mujeres. No tengo constancias de Nicaragua.',
      'F.4': 'Algunas personas de la familia de mi esposo me culparon por meterme en problemas.',
      'G.1': 'Tengo dos hijos de 9 y 12 años. Se quedaron con mi mamá esos dos meses y todavía preguntan si me van a volver a llevar.',
      'G.2': 'Me decían que si no colaboraba le iban a quitar a mi mamá el cuidado de mis hijos.',
      'H.1': 'Creo que por ser mujer me humillaron más. Se burlaban de mi cuerpo y de mi edad.',
      'I.responsables': [
        {
          name: 'No sé',
          institution: 'Policía Nacional, Granada',
          identifying_features: 'Una policía de unos 30 años, de pelo corto, que hacía las requisas',
          role: 'carried_out',
          source: 'La vi',
        },
        {
          name: 'No sé',
          institution: 'Sistema Penitenciario, La Esperanza',
          identifying_features: 'La jefa de custodias del pabellón',
          role: 'tolerated',
          source: 'Otras presas me dijeron su cargo',
        },
      ],
      'J.1': ['messages', 'witnesses'],
      'J.3': 'No denuncié.',
      'J.3_impedimentos': ['fear_of_reprisals', 'distrust_institutions'],
      'K.2': 'Mis hijos tuvieron que cambiar de escuela. Yo perdí mi negocio.',
      'K.3': ['public_acknowledgment', 'rehabilitation', 'non_repetition'],
      'L.2': 'Me costó, pero me siento acompañada.',
      'L.3': ['psychological'],
    },
  },

  // ----- Environmental -----------------------------------------------------------------------------------------
  {
    key: 'ambiental-bosawas-mayangna',
    clientSubmissionId: '62163481-ca54-4ec6-8c40-148ed101156f',
    categoryId: 'environmental',
    started: { daysAgo: 5, hour: 21, minutes: 90 },
    contactChannels: ['whatsapp'],
    signer: 'Persona Ficticia Trece',
    answers: {
      'A.relacion': 'community_member',
      'A.testimonio_previo': 'no',
      'B.1a': 36,
      'B.1b': 'male',
      'B.2a': ['indigenous'],
      'B.2b': 'Mayangna',
      'B.2c': 'Mayangna y español',
      'B.3': 'Región Autónoma de la Costa Caribe Norte, municipio de Bonanza.',
      'B.4': 'Agricultor y guardabosque comunitario. Terminé la primaria.',
      'B.5': ['environmental_defender', 'producer_fisher'],
      'B.7': 'Vivo en Nicaragua, en mi comunidad.',
      'C.1': 'Región Autónoma de la Costa Caribe Norte, municipio de Bonanza, comunidad ficticia Kiwas Daka, territorio mayangna dentro de Bosawás.',
      'C.2': 'titled',
      'C.3': 'yes',
      'C.4': 'Somos unas 60 familias. Vivimos de sembrar arroz, frijol y yuca, de la pesca en el río y de la caza.',
      'D.1':
        'Desde 2020 entraron colonos armados que cortan el bosque para meter ganado. En 2024 llegó una mina de oro río arriba. Ahora el río baja turbio y han quemado montaña cerca de nuestras siembras.',
      'D.2': ['mining', 'settler_invasion', 'logging', 'cattle_ranching'],
      'D.3':
        'De la mina dicen que es de una empresa con capital extranjero, pero no conocemos el nombre. Los colonos vienen del Pacífico y algunos dicen que tienen papeles de la alcaldía.',
      'D.4': 'Escuchamos que el gobierno dio una concesión minera, pero nunca nos mostraron ningún documento.',
      'D.5': 'yes',
      'E.1': 'El río ya no tiene peces como antes y el agua tiene color café. Hay menos animales de monte y han desaparecido árboles grandes.',
      'E.2': 'Empezó en 2020 con los colonos y desde 2024 está peor por la mina.',
      'E.3': 'yes',
      'F.1': 'Los niños tienen granos en la piel y diarrea cuando se bañan en el río.',
      'F.2': 'Ya casi no hay pesca y tenemos que caminar más lejos para cazar.',
      'F.3': 'Tres familias perdieron sus parcelas cuando los colonos las ocuparon.',
      'F.4': 'Cortaron árboles en un lugar sagrado donde enterrábamos a nuestros abuelos.',
      'G.1': 'no',
      'H.1': 'none',
      'H.3': 'yes',
      'I.1': 'Fuimos a la alcaldía y al gobierno territorial en 2024. No hicieron nada.',
      'I.2': 'yes',
      'J.1': ['threats', 'harassment', 'detention'],
      'J.2': 'En 2025 detuvieron tres días a dos guardabosques de la comunidad después de que denunciaron la tala. Los colonos nos amenazan cuando patrullamos.',
      'J.3': 'no',
      'K.responsables': [
        {
          name: 'No sé',
          institution: 'Colonos armados',
          features: 'Grupo de hombres con escopetas y machetes; entran a caballo',
          role: 'executed',
          source: 'Los hemos visto',
        },
        {
          name: 'No sé',
          institution: 'Empresa minera',
          features: 'Maquinaria amarilla y camionetas sin logo',
          role: 'executed',
          source: 'Los hemos visto',
        },
        {
          name: 'No sé',
          institution: 'Ejército de Nicaragua',
          features: 'Soldados que acompañan a la mina',
          role: 'tolerated',
          source: 'Los hemos visto',
        },
      ],
      'L.1': ['photos_videos', 'witnesses'],
      'L.2': 'Otros guardabosques y el síndico de la comunidad.',
      'L.3': 'Sí, a la alcaldía. No hubo respuesta.',
      'M.2': 'La comunidad vive con miedo y los jóvenes se están yendo.',
      'M.3': ['restitution', 'non_repetition', 'truth'],
      'N.2': 'Bien, porque alguien escucha a la comunidad.',
      'N.3': ['legal', 'protection'],
    },
    identity: {
      answers: {
        full_name: 'Persona Ficticia Trece',
        alias: 'Trece',
        secure_contact: pick('whatsapp', { whatsapp: '+505 0000 0013' }),
        secure_contact_hours: 'Los sábados cuando bajo al pueblo. En la comunidad no hay señal.',
      },
      contact: { whatsapp: '+505 0000 0013' },
    },
  },

  // ----- DESCA -------------------------------------------------------------------------------------------------
  {
    key: 'desca-maestra-chinandega',
    clientSubmissionId: '339f2435-526b-4b35-a254-a55769531e75',
    categoryId: 'desca',
    started: { daysAgo: 3, hour: 18, minutes: 50 },
    contactChannels: [],
    signer: 'Persona Ficticia Catorce',
    answers: {
      'A.relacion': 'directly_affected',
      'A.testimonio_previo': 'no',
      'B.1a': 45,
      'B.1b': 'female',
      'B.2a': ['no'],
      'B.3': 'Soy de Chinandega y vivo en Chinandega.',
      'B.4': 'Maestra de secundaria. Licenciada en Matemáticas.',
      'B.5': ['teacher_health_worker', 'public_sector_worker'],
      'B.6': pick('yes', { yes: 'Tengo hipertensión.' }),
      'C.1': 'Fui maestra en un instituto público durante 18 años. Desde que me despidieron en 2024 vendo comida en mi casa y doy clases particulares.',
      'C.2':
        'En marzo de 2024 me despidieron después de que no fui a una marcha del partido. La directora me dijo que la orden "venía de arriba". No me dieron carta de despido ni me pagaron la liquidación completa.',
      'C.2.motivos': ['party_affiliation', 'political_opinion'],
      'C.3': 'yes',
      'C.4': 'Cuando trabajaba, el salario no alcanzaba para la canasta básica. Nos descontaban para actividades del partido.',
      'D.1': 'No había sindicato independiente. El sindicato oficial nos obligaba a ir a las actividades.',
      'E.1': 'Estaba afiliada, pero al perder el empleo perdí el seguro. No me han reconocido las semanas cotizadas.',
      'F.1': 'Hay un centro de salud a quince minutos, pero casi nunca hay medicamentos para la presión.',
      'F.3': 'En 2025 me negaron la consulta con el especialista. Me dijeron que necesitaba el aval del secretario político del barrio.',
      'F.3.motivos': ['party_affiliation'],
      'F.4':
        'En agosto de 2025, en el hospital de Chinandega, me dijeron que no había cupo para el cardiólogo. Después supe que a una vecina con aval sí la atendieron esa misma semana.',
      'G.1': 'sometimes',
      'G.2': 'El agua llega tres días por semana, en la madrugada.',
      'G.3': 'Sacaron a mi hijo del programa de alimentos que recibía en la escuela.',
      'G.3.motivos': ['party_affiliation'],
      'H.1': 'Mi hijo de 16 años sigue estudiando, pero lo obligan a ir a actividades del partido.',
      'H.3': 'Sí. En el colegio de mi hijo hacen actos políticos en horas de clase.',
      'I.1': 'Mi casa es de bloque. Tenemos luz y agua, con cortes.',
      'K.3': 'Me quejé ante el Ministerio de Educación por el despido. Nunca me respondieron.',
      'K.4': 'Sí. Quienes tienen aval del partido consiguen trabajo, becas y atención más rápido.',
      'K.5': 'worsened',
      'M.1': ['witnesses', 'messages'],
      'M.2': 'Otros maestros a los que también despidieron.',
      'M.3': 'Solo la queja al ministerio, sin respuesta.',
      'N.1': 'Perdí mi salario, la liquidación y el seguro social.',
      'N.2': 'Me he enfermado más de la presión por el estrés.',
      'N.3': ['compensation', 'restitution', 'non_repetition'],
      'O.2': 'Desahogada.',
      'O.3': ['legal', 'medical'],
    },
  },
];

// ---------------------------------------------------------------------------------------------------------------
// Conversion and validation.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const isDeclined = (spec: Spec): spec is Declined => typeof spec === 'object' && 'declined' in spec;
const isPick = (spec: Spec): spec is Pick => typeof spec === 'object' && 'pick' in spec;

function choiceAnswer(
  where: string,
  question: Extract<Question, { input: 'single' | 'multi' }>,
  spec: Spec,
): Answer {
  let values: string[];
  let specify: Record<string, string> | undefined;
  if (isPick(spec)) ({ pick: values, specify } = spec);
  else if (typeof spec === 'string') values = [spec];
  else if (Array.isArray(spec) && spec.every((v) => typeof v === 'string')) values = spec as string[];
  else throw new Error(`${where}: expected choice value(s)`);

  if (values.length === 0) throw new Error(`${where}: no choice selected`);
  if (question.input === 'single' && values.length !== 1) throw new Error(`${where}: single choice takes one value`);
  if (new Set(values).size !== values.length) throw new Error(`${where}: repeated choice value`);
  for (const value of values) {
    const choice = question.choices.find((c) => c.value === value);
    if (!choice) throw new Error(`${where}: "${value}" is not one of ${question.choices.map((c) => c.value).join(', ')}`);
    if (choice.exclusive && values.length > 1) throw new Error(`${where}: "${value}" is exclusive`);
    if (choice.specify && !specify?.[value]?.trim()) throw new Error(`${where}: "${value}" needs specify text`);
  }
  for (const key of Object.keys(specify ?? {})) {
    const choice = question.choices.find((c) => c.value === key);
    if (!values.includes(key) || !choice?.specify) throw new Error(`${where}: specify text for "${key}" not allowed`);
  }
  return specify ? { kind: 'choice', values, specify } : { kind: 'choice', values };
}

function tableAnswer(where: string, question: Extract<Question, { input: 'table' }>, spec: Spec): Answer {
  if (!Array.isArray(spec) || spec.length === 0 || spec.some((row) => typeof row !== 'object')) {
    throw new Error(`${where}: expected table rows`);
  }
  const rows = spec as Row[];
  rows.forEach((row, i) => {
    if (Object.keys(row).length === 0) throw new Error(`${where} row ${i}: empty row`);
    for (const [columnId, cell] of Object.entries(row)) {
      const column = question.columns.find((c) => c.id === columnId);
      if (!column) throw new Error(`${where} row ${i}: unknown column "${columnId}"`);
      if (!cell.trim()) throw new Error(`${where} row ${i}: empty cell "${columnId}"`);
      if (column.input === 'choice' && !column.choices?.some((c) => c.value === cell)) {
        throw new Error(`${where} row ${i}: "${cell}" is not a choice of column "${columnId}"`);
      }
    }
  });
  return { kind: 'table', rows };
}

function toAnswer(where: string, question: Question, spec: Spec): Answer {
  if (isDeclined(spec)) return { kind: 'declined', reason: spec.declined };
  switch (question.input) {
    case 'shortText':
    case 'longText':
      if (typeof spec !== 'string' || !spec.trim()) throw new Error(`${where}: expected text`);
      return { kind: 'text', text: spec };
    case 'date':
      if (typeof spec !== 'string' || !spec.trim()) throw new Error(`${where}: expected a date`);
      return ISO_DATE.test(spec) ? { kind: 'date', exact: spec } : { kind: 'date', approx: spec };
    case 'number':
      if (typeof spec !== 'number' || !Number.isFinite(spec)) throw new Error(`${where}: expected a number`);
      if ((question.min !== undefined && spec < question.min) || (question.max !== undefined && spec > question.max)) {
        throw new Error(`${where}: ${spec} is out of range`);
      }
      return { kind: 'number', value: spec };
    case 'single':
    case 'multi':
      return choiceAnswer(where, question, spec);
    case 'table':
      return tableAnswer(where, question, spec);
  }
}

/** Walks the questions in order, as the PWA would, honouring showIf against the answers given so far. */
function buildAnswers(
  where: string,
  questions: readonly Question[],
  prefix: string,
  specs: Record<string, Spec>,
): { answers: Answers; visible: number; gaps: Question[] } {
  const remaining = new Map(Object.entries(specs).map(([key, spec]) => [`${prefix}.${key}`, spec]));
  const answers: Answers = {};
  const gaps: Question[] = [];
  let visible = 0;
  for (const question of questions) {
    const spec = remaining.get(question.id);
    remaining.delete(question.id);
    if (!isVisible(question, answers)) {
      if (spec !== undefined) throw new Error(`${where} ${question.id}: answered but hidden by showIf`);
      continue;
    }
    visible++;
    if (spec !== undefined) answers[question.id] = AnswerSchema.parse(toAnswer(`${where} ${question.id}`, question, spec));
    else gaps.push(question);
  }
  if (remaining.size > 0) {
    throw new Error(`${where}: unknown or staff-only question ids: ${[...remaining.keys()].join(', ')}`);
  }
  return { answers, visible, gaps };
}

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const DEFAULT_RECORD = `${repoRoot}.secrets/seeded-cases.json`;
const DEFAULT_ORG_KEYS = `${repoRoot}apps/pwa/src/org-keys.json`;

/** Set by main from --org-keys and --record. */
let orgKeys: ReturnType<typeof OrgKeysSchema.parse>;
let SEEDED_FILE = DEFAULT_RECORD;

/** Stores sealed audio and answers its uploadId. */
type Upload = (ciphertext: Uint8Array<ArrayBuffer>) => Promise<string>;

const AUDIO_CACHE = join(tmpdir(), 'legalpuente-seed-audio');

function run(command: string, args: string[]): string {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${command} failed: ${result.stderr || result.error?.message}`);
  return result.stdout;
}

/**
 * The text spoken by a macOS voice, as AAC in MP4 (what Safari's recorder makes), and its length. A short pause
 * first, as when someone presses record and then starts talking, at a calm pace.
 */
function speak(voice: string, text: string): { bytes: Uint8Array<ArrayBuffer>; durationMs: number } {
  mkdirSync(AUDIO_CACHE, { recursive: true });
  const spoken = `[[slnc 600]] ${text}`;
  const base = join(AUDIO_CACHE, createHash('sha256').update(`${voice}\n160\n${spoken}`).digest('hex').slice(0, 20));
  if (!existsSync(`${base}.m4a`)) {
    run('say', ['-v', voice, '-r', '160', '-o', `${base}.aiff`, spoken]);
    run('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '48000', `${base}.aiff`, `${base}.m4a`]);
  }
  const seconds = Number(/estimated duration: ([\d.]+) sec/.exec(run('afinfo', [`${base}.m4a`]))?.[1]);
  if (!(seconds > 0)) throw new Error(`could not read the length of ${base}.m4a`);
  return { bytes: new Uint8Array(readFileSync(`${base}.m4a`)), durationMs: Math.round(seconds * 1000) };
}

interface Prepared {
  demo: DemoCase;
  instrumentId: string;
  coverage: number;
  /** Visible respondent questions the case leaves unanswered. */
  gaps: Question[];
  confirmationNumber: string;
  submission: Submission;
}

interface RecordEntry {
  confirmationNumber: string | null;
  caseCode: string | null;
  receivedAt: string | null;
}

/** What an earlier live run recorded, by clientSubmissionId. */
function storedRecord(): Map<string, RecordEntry> {
  const record = new Map<string, RecordEntry>();
  if (!existsSync(SEEDED_FILE)) return record;
  const file = JSON.parse(readFileSync(SEEDED_FILE, 'utf8')) as { cases?: unknown };
  if (!Array.isArray(file.cases)) throw new Error(`${SEEDED_FILE}: expected a "cases" array`);
  for (const entry of file.cases as Record<string, unknown>[]) {
    const { clientSubmissionId, confirmationNumber, caseCode, receivedAt } = entry;
    if (typeof clientSubmissionId !== 'string') throw new Error(`${SEEDED_FILE}: malformed case entry ${JSON.stringify(entry)}`);
    record.set(clientSubmissionId, {
      // Entries written before confirmation numbers carry a status phrase instead; those cases get a new number.
      confirmationNumber: typeof confirmationNumber === 'string' && CONFIRMATION_NUMBER.test(confirmationNumber) ? confirmationNumber : null,
      caseCode: typeof caseCode === 'string' ? caseCode : null,
      receivedAt: typeof receivedAt === 'string' ? receivedAt : null,
    });
  }
  return record;
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Same form as the PWA makes: 16 Crockford base-32 characters from the CSPRNG, in groups of four. */
function newConfirmationNumber(): string {
  const chars = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => CROCKFORD[b & 31]).join('');
  return chars.match(/.{4}/g)!.join('-');
}

async function prepare(demo: DemoCase, now: number, confirmationNumber: string, upload: Upload): Promise<Prepared> {
  const where = demo.key;
  const category = VIOLATION_CATEGORIES.find((c) => c.id === demo.categoryId);
  if (!category) throw new Error(`${where}: unknown category ${demo.categoryId}`);
  const instrument = INSTRUMENTS[category.instrument];

  const consentIds = instrument.consent.map((c) => c.id);
  for (const id of demo.consentDenied ?? []) {
    if (!consentIds.includes(id)) throw new Error(`${where}: ${id} is not a consent row of ${instrument.id}`);
  }
  const consent = Object.fromEntries(consentIds.map((id) => [id, !demo.consentDenied?.includes(id)]));

  const questions = respondentSections(instrument).flatMap((s) => s.questions);
  const { answers, visible, gaps } = buildAnswers(where, questions, instrument.id, demo.answers);
  const coverage = Object.keys(answers).length / visible;

  const startDate = new Date(now);
  startDate.setUTCDate(startDate.getUTCDate() - demo.started.daysAgo);
  startDate.setUTCHours(demo.started.hour, (demo.started.daysAgo * 7) % 60, 0, 0);
  const startedAt = startDate.toISOString();
  const signedAt = new Date(startDate.getTime() + 4 * 60_000).toISOString();
  const submittedMs = startDate.getTime() + demo.started.minutes * 60_000;
  if (submittedMs > now) throw new Error(`${where}: submittedAt would be in the future`);
  const submittedAt = new Date(submittedMs).toISOString();

  const recordings = demo.recordings ?? [];
  if (recordings.length && !(consent[COMMON_CONSENT.recordAudio.id] && consent[COMMON_CONSENT.receiveEvidence.id])) {
    throw new Error(`${where}: recordings need the ${COMMON_CONSENT.recordAudio.id} and ${COMMON_CONSENT.receiveEvidence.id} consent rows`);
  }
  const evidence: EvidenceItem[] = [];
  for (const [i, recording] of recordings.entries()) {
    const questionId = `${instrument.id}.${recording.question}`;
    const answer = answers[questionId];
    if (answer?.kind !== 'text' || !answer.text.trim()) throw new Error(`${where} ${questionId}: a recording speaks a text answer`);
    const { bytes, durationMs } = speak(recording.voice, answer.text);
    // As the PWA leaves it: the phone's transcript, or nothing yet when the phone could not transcribe.
    answers[questionId] =
      recording.transcription === 'pending'
        ? { kind: 'text', text: '', dictated: true, transcriptPending: true }
        : { ...answer, dictated: true };
    const sha256 = await sha256Hex(bytes);
    const { header, ciphertext } = await sealBytes(orgKeys.testimony, bytes);
    const recordedMs = startDate.getTime() + ((i + 1) * (submittedMs - startDate.getTime())) / (recordings.length + 1);
    evidence.push({
      id: crypto.randomUUID(),
      uploadId: await upload(ciphertext),
      cipher: header,
      kind: 'audio',
      mimeType: 'audio/mp4',
      size: bytes.byteLength,
      sha256,
      originalSha256: sha256,
      metadataStripped: false,
      fileModifiedAt: new Date(recordedMs - durationMs).toISOString(),
      recording: { questionId, durationMs, transcription: recording.transcription },
    });
  }

  const testimony = TestimonyPayloadSchema.parse({
    instrumentId: instrument.id,
    instrumentVersion: instrument.version,
    categoryId: category.id,
    locale: 'es',
    startedAt,
    consent,
    answers,
    urgent: demo.urgent === true,
    contactChannels: demo.contactChannels,
    evidence,
  });
  const consentSignature = ConsentSignaturePayloadSchema.parse({
    method: 'typed_name',
    name: demo.signer,
    signedAt,
    instrumentId: instrument.id,
    instrumentVersion: instrument.version,
    locale: 'es',
    consent,
  });
  const identity = demo.identity
    ? IdentityPayloadSchema.parse({
        answers: buildAnswers(where, IDENTITY_SHEET, 'identity', demo.identity.answers).answers,
        contact: demo.identity.contact,
      })
    : null;

  for (const channel of demo.contactChannels) {
    if ((channel === 'email' || channel === 'signal' || channel === 'whatsapp') && !identity?.contact[channel]) {
      throw new Error(`${where}: contact channel ${channel} has no handle in the identity sheet`);
    }
  }

  const submission = SubmissionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    clientSubmissionId: demo.clientSubmissionId,
    submittedAt,
    testimony: await sealJson(orgKeys.testimony, testimony),
    consentSignature: await sealJson(orgKeys.identity, consentSignature),
    identity: identity ? await sealJson(orgKeys.identity, identity) : null,
    evidenceUploadIds: evidence.map((e) => e.uploadId),
    confirmationNumber,
  });
  return { demo, instrumentId: instrument.id, coverage, gaps, confirmationNumber, submission };
}

// ---------------------------------------------------------------------------------------------------------------
// CLI.

interface Args {
  dryRun: boolean;
  gaps: boolean;
  api: string | null;
  only: Set<string> | null;
  orgKeys: string | null;
  record: string | null;
  rewriteSql: string | null;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false, gaps: false, api: null, only: null, orgKeys: null, record: null, rewriteSql: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--gaps') args.gaps = true;
    else if (arg === '--api') args.api = argv[++i] ?? null;
    else if (arg.startsWith('--api=')) args.api = arg.slice('--api='.length);
    else if (arg === '--only') args.only = new Set((argv[++i] ?? '').split(',').filter(Boolean));
    else if (arg === '--org-keys') args.orgKeys = argv[++i] ?? null;
    else if (arg === '--record') args.record = argv[++i] ?? null;
    else if (arg === '--rewrite-sql') args.rewriteSql = argv[++i] ?? null;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (!args.dryRun && !args.api) {
    throw new Error(
      'usage: bun packages/server/scripts/seed-demo-cases.ts (--api <base> [--rewrite-sql <file>] | --dry-run [--gaps]) [--only <key>,<key>] [--org-keys <file> --record <file>]',
    );
  }
  // Other keys mean other data: never mix its case codes and numbers into the production record.
  if (args.orgKeys && !args.record) throw new Error('--org-keys needs --record <file> for its own case codes and numbers');
  return { ...args, api: args.api ? args.api.replace(/\/+$/, '') : null };
}

function printTable(headers: string[], rows: string[][]): void {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i]!)).join('  ');
  console.log(line(headers));
  console.log(line(widths.map((w) => '-'.repeat(w))));
  for (const row of rows) console.log(line(row));
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const { dryRun, gaps: showGaps, api, only, rewriteSql } = args;
  orgKeys = OrgKeysSchema.parse(JSON.parse(readFileSync(args.orgKeys ?? DEFAULT_ORG_KEYS, 'utf8')));
  SEEDED_FILE = args.record ?? DEFAULT_RECORD;

  const ids = new Set(CASES.map((c) => c.clientSubmissionId));
  if (ids.size !== CASES.length) throw new Error('duplicate clientSubmissionId');
  const unknown = [...(only ?? [])].filter((key) => !CASES.some((c) => c.key === key));
  if (unknown.length) throw new Error(`unknown case key: ${unknown.join(', ')}`);
  const record = storedRecord();
  const stored = new Map([...record].flatMap(([id, e]) => (e.confirmationNumber ? [[id, e.confirmationNumber] as const] : [])));

  // Validate and seal every case before sending any, so a bad answer never leaves a half-seeded database.
  // Recordings are uploaded only when a case is sent, so this pass gives them placeholder ids.
  const dryUpload: Upload = async () => `dry-run-${crypto.randomUUID()}`;
  const now = Date.now();
  const prepared: Prepared[] = [];
  for (const demo of CASES.filter((c) => !only || only.has(c.key))) {
    prepared.push(await prepare(demo, now, stored.get(demo.clientSubmissionId) ?? newConfirmationNumber(), dryUpload));
  }
  if (new Set(prepared.map((p) => p.confirmationNumber)).size !== prepared.length) throw new Error('duplicate confirmation number');

  if (dryRun) {
    console.log(`Dry run: ${prepared.length} cases validated and sealed. Nothing was sent or written.\n`);
    printTable(
      ['key', 'instrument', 'cluster', 'urgent', 'answered', 'identity', 'confirmation number'],
      prepared.map((p) => [
        p.demo.key,
        p.instrumentId,
        p.demo.cluster ?? '-',
        p.demo.urgent ? 'yes' : '',
        `${Math.round(p.coverage * 100)}%`,
        p.submission.identity ? 'yes' : '',
        stored.has(p.demo.clientSubmissionId) ? 'stored' : 'new on first live run',
      ]),
    );
    const thin = prepared.filter((p) => p.coverage < 0.6);
    if (thin.length) console.warn(`\nBelow 60% answered: ${thin.map((p) => p.demo.key).join(', ')}`);
    if (showGaps) {
      for (const p of prepared) {
        console.log(`\n${p.demo.key}: ${p.gaps.length} unanswered`);
        for (const q of p.gaps) {
          const choices = 'choices' in q ? ` [${q.choices.map((c) => c.value).join(', ')}]` : '';
          const columns = q.input === 'table' ? ` {${q.columns.map((c) => c.id).join(', ')}}` : '';
          console.log(`  ${q.id.slice(p.instrumentId.length + 1)} (${q.input})${choices}${columns} ${q.prompt.es}`);
        }
      }
    }
    return;
  }

  const upload: Upload = async (ciphertext) => {
    const res = await fetch(`${api}/v1/evidence`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: ciphertext,
    });
    const body = await res.text();
    if (res.status !== 201) throw new Error(`POST /v1/evidence answered ${res.status}: ${body}`);
    return (JSON.parse(body) as { uploadId: string }).uploadId;
  };

  if (rewriteSql) {
    const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
    const sql: string[] = [];
    for (const p of prepared) {
      const entry = record.get(p.demo.clientSubmissionId);
      if (!entry?.caseCode || !entry.receivedAt) throw new Error(`${p.demo.key}: not in ${SEEDED_FILE}; seed it first`);
      // Timed against the original receipt, so the new testimony matches the consent signature already stored.
      const live = await prepare(p.demo, Date.parse(entry.receivedAt), p.confirmationNumber, upload);
      const code = q(entry.caseCode);
      sql.push(
        `UPDATE cases SET testimony = ${q(JSON.stringify(live.submission.testimony))} WHERE case_code = ${code} AND client_submission_id = ${q(p.demo.clientSubmissionId)};`,
      );
      const uploads = live.submission.evidenceUploadIds;
      if (uploads.length) sql.push(`UPDATE evidence SET case_code = ${code} WHERE case_code IS NULL AND upload_id IN (${uploads.map(q).join(', ')});`);
      console.log(`${entry.caseCode}  ${p.demo.key}: ${uploads.length} recording(s) uploaded`);
    }
    writeFileSync(rewriteSql, `${sql.join('\n')}\n`, { mode: 0o600 });
    console.log(`\nWrote ${rewriteSql}. Apply it with: wrangler d1 execute <database> --file ${rewriteSql}`);
    return;
  }

  const seeded = prepared.map((p) => ({
    key: p.demo.key,
    clientSubmissionId: p.demo.clientSubmissionId,
    confirmationNumber: p.confirmationNumber as string | null,
    caseCode: null as string | null,
    receivedAt: null as string | null,
    created: null as boolean | null,
    instrument: p.instrumentId,
    categoryId: p.demo.categoryId,
    cluster: p.demo.cluster ?? null,
    urgent: p.demo.urgent === true,
  }));
  // Saved before and after every request: a number the server has accepted must never be lost.
  const save = () => {
    mkdirSync(`${repoRoot}.secrets`, { recursive: true });
    writeFileSync(SEEDED_FILE, `${JSON.stringify({ api, seededAt: new Date().toISOString(), cases: seeded }, null, 2)}\n`);
  };
  save();

  for (const [i, checked] of prepared.entries()) {
    // Recordings go up only now, right before the case that refers to them.
    const p = checked.demo.recordings?.length ? await prepare(checked.demo, now, checked.confirmationNumber, upload) : checked;
    const res = await fetch(`${api}/v1/submissions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(p.submission),
    });
    const body = await res.text();
    if (res.status === 409) {
      // Seeded before confirmation numbers: the case exists, under no number.
      Object.assign(seeded[i]!, { confirmationNumber: null, created: false });
      save();
      continue;
    }
    if (res.status !== 201 && res.status !== 200) {
      throw new Error(`${p.demo.key}: POST /v1/submissions answered ${res.status}: ${body}`);
    }
    const receipt = SubmissionReceiptSchema.parse(JSON.parse(body));
    Object.assign(seeded[i]!, { caseCode: receipt.caseCode, receivedAt: receipt.receivedAt, created: res.status === 201 });
    save();
  }

  printTable(
    ['case code', 'instrument', 'cluster', 'urgent', 'new', 'confirmation number'],
    seeded.map((s) => [
      s.caseCode ?? '',
      s.instrument,
      s.cluster ?? '-',
      s.urgent ? 'yes' : '',
      s.created ? 'yes' : 'existing',
      s.confirmationNumber ?? 'none (seeded before confirmation numbers)',
    ]),
  );
  console.log(`\nWrote ${SEEDED_FILE}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
