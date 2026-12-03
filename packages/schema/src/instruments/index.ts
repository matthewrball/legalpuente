import type { Instrument, InstrumentId } from '../instrument';
import { confiscationInstrument } from './confiscation';
import { descaInstrument } from './desca';
import { displacementInstrument } from './displacement';
import { environmentalInstrument } from './environmental';
import { genderInstrument } from './gender';
import { generalInstrument } from './general';
import { persecutionInstrument } from './persecution';

export const INSTRUMENTS: Readonly<Record<InstrumentId, Instrument>> = {
  general: generalInstrument,
  persecution: persecutionInstrument,
  displacement: displacementInstrument,
  gender: genderInstrument,
  confiscation: confiscationInstrument,
  environmental: environmentalInstrument,
  desca: descaInstrument,
};

export { COMMON_CONSENT, IDENTITY_SHEET, YES_NO, YES_NO_UNKNOWN } from './common';
