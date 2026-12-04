import type { Localized } from './i18n';
import type { InstrumentId } from './instrument';

/**
 * Plain-language entry choices ("¿Qué le pasó?"). Derived from section III of the partner's generic
 * complaint form and the specialized instruments; each routes to one instrument.
 */
export interface ViolationCategory {
  id: string;
  label: Localized;
  /** One line of examples, shown when the choice is focused. */
  examples: Localized;
  instrument: InstrumentId;
}

export const VIOLATION_CATEGORIES: readonly ViolationCategory[] = [
  {
    id: 'detention_torture',
    label: {
      es: 'Detención o prisión arbitraria, desaparición o tortura',
      en: 'Arbitrary detention or imprisonment, disappearance or torture',
    },
    examples: {
      es: 'Le detuvieron o encarcelaron sin orden o sin juicio justo, le golpearon o no se sabe dónde está un familiar.',
      en: 'You were detained or imprisoned without a warrant or a fair trial, beaten, or a relative’s whereabouts are unknown.',
    },
    instrument: 'detention',
  },
  {
    id: 'persecution',
    label: { es: 'Persecución, amenazas o acoso', en: 'Persecution, threats or harassment' },
    examples: {
      es: 'Incluye juicios injustos, vigilancia, prohibición de salir o entrar al país y pérdida de nacionalidad.',
      en: 'Includes unfair trials, surveillance, bans on leaving or entering the country, and loss of nationality.',
    },
    instrument: 'persecution',
  },
  {
    id: 'displacement',
    label: { es: 'Exilio o desplazamiento forzado', en: 'Exile or forced displacement' },
    examples: {
      es: 'Tuvo que dejar su casa, su comunidad o Nicaragua, o no le dejan regresar.',
      en: 'You had to leave your home, your community or Nicaragua, or you are not allowed to return.',
    },
    instrument: 'displacement',
  },
  {
    id: 'gender',
    label: { es: 'Violencia sexual o de género', en: 'Sexual or gender-based violence' },
    examples: {
      es: 'Agresiones, amenazas o humillaciones por ser mujer, por su orientación o identidad, o de carácter sexual.',
      en: 'Attacks, threats or humiliation because you are a woman, because of your orientation or identity, or of a sexual nature.',
    },
    instrument: 'gender',
  },
  {
    id: 'confiscation',
    label: {
      es: 'Confiscación de casa, tierras, empresa u otros bienes',
      en: 'Confiscation of a home, land, business or other property',
    },
    examples: {
      es: 'Le quitaron bienes, cuentas, vehículos o el local de una organización, con o sin orden judicial.',
      en: 'Property, accounts, vehicles or an organization’s premises were taken, with or without a court order.',
    },
    instrument: 'confiscation',
  },
  {
    id: 'environmental',
    label: { es: 'Tierra, territorio y medio ambiente', en: 'Land, territory and environment' },
    examples: {
      es: 'Minería, invasión de territorios indígenas o afrodescendientes, contaminación o ataques a defensores.',
      en: 'Mining, invasion of Indigenous or Afro-descendant territories, pollution, or attacks on defenders.',
    },
    instrument: 'environmental',
  },
  {
    id: 'desca',
    label: { es: 'Trabajo, salud, educación o vivienda', en: 'Work, health, education or housing' },
    examples: {
      es: 'Despidos por motivos políticos, ataques a sindicatos, o le negaron atención médica, estudios o servicios.',
      en: 'Politically motivated dismissals, attacks on unions, or being denied medical care, education or services.',
    },
    instrument: 'desca',
  },
  {
    id: 'religion',
    label: { es: 'Libertad religiosa o de creencias', en: 'Freedom of religion or belief' },
    examples: {
      es: 'Le prohibieron cultos o procesiones, vigilaron sus sermones, controlaron donaciones, cerraron su iglesia u obra social, o le desterraron por su fe.',
      en: 'Services or processions were banned, your sermons monitored, donations controlled, your church or social work closed, or you were banished because of your faith.',
    },
    instrument: 'religion',
  },
  {
    id: 'unsure',
    label: { es: 'No estoy seguro(a) / otra situación', en: 'I’m not sure / something else' },
    examples: {
      es: 'Cuéntenos con sus palabras. Nosotros ordenaremos la información después.',
      en: 'Tell us in your own words. We will organize the information afterwards.',
    },
    instrument: 'general',
  },
];
