import type { InstrumentId } from '@legalpuente/schema';

/** Route code printed on each instrument's coupon stub. */
export const ROUTE_CODE: Record<InstrumentId, string> = {
  general: 'GEN',
  detention: 'DET',
  persecution: 'PER',
  displacement: 'DES',
  gender: 'VBG',
  confiscation: 'CNF',
  environmental: 'AMB',
  desca: 'DSC',
  religion: 'REL',
};
