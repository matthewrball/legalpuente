import type { Instrument, InstrumentId } from '../instrument';
import { confiscationInstrument } from './confiscation';
import { descaInstrument } from './desca';
import { displacementInstrument } from './displacement';
import { detentionInstrument } from './detention';
import { environmentalInstrument } from './environmental';
import { genderInstrument } from './gender';
import { generalInstrument } from './general';
import { persecutionInstrument } from './persecution';
import { religionInstrument } from './religion';

export const INSTRUMENTS: Readonly<Record<InstrumentId, Instrument>> = {
  general: generalInstrument,
  detention: detentionInstrument,
  persecution: persecutionInstrument,
  displacement: displacementInstrument,
  gender: genderInstrument,
  confiscation: confiscationInstrument,
  environmental: environmentalInstrument,
  desca: descaInstrument,
  religion: religionInstrument,
};

export { COMMON_CONSENT, IDENTITY_SHEET, YES_NO } from './common';
