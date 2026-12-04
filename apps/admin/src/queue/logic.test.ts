import { describe, expect, it } from 'vitest';
import { makeCase, text } from '../similarity.fixtures';
import { applyFilters, filterOptions, groupCases, matchesSearch, NO_FILTERS, relativeTime, sortCases } from './logic';

const OLD = makeCase('LP-AAAA-0001', 'detention', { 'detention.D.1': text('Me llevaron a El Chipote en julio.') }, {
  receivedAt: '2026-10-01T10:00:00.000Z',
  groups: ['El Chipote, 2018'],
});
const URGENT_OLDEST = makeCase('LP-AAAA-0002', 'persecution', { 'persecution.D.1': { kind: 'choice', values: ['surveillance'] } }, {
  receivedAt: '2026-09-01T10:00:00.000Z',
  urgent: true,
  status: 'in_review',
});
const NEW = makeCase('LP-AAAA-0003', 'confiscation', { 'confiscation.C.ubicacion': text('Masaya') }, {
  receivedAt: '2026-11-20T10:00:00.000Z',
  groups: ['el chipote,  2018', 'Masaya'],
});
const ALL = [OLD, URGENT_OLDEST, NEW];

describe('matchesSearch', () => {
  it('finds words regardless of accents and case, across answers and choice labels', () => {
    expect(matchesSearch(OLD, 'CHIPOTE julio')).toBe(true);
    expect(matchesSearch(URGENT_OLDEST, 'vigilancia')).toBe(true);
    expect(matchesSearch(OLD, 'chipote masaya')).toBe(false);
  });

  it('matches the case code with or without dashes', () => {
    expect(matchesSearch(NEW, 'lp-aaaa-0003')).toBe(true);
    expect(matchesSearch(NEW, 'AAAA0003')).toBe(true);
  });
});

describe('filters and sort', () => {
  it('puts urgent cases first, then the newest', () => {
    expect(sortCases(ALL, 'urgent').map((c) => c.code)).toEqual(['LP-AAAA-0002', 'LP-AAAA-0003', 'LP-AAAA-0001']);
    expect(sortCases(ALL, 'oldest').map((c) => c.code)).toEqual(['LP-AAAA-0002', 'LP-AAAA-0001', 'LP-AAAA-0003']);
  });

  it('treats differently written team groups as one', () => {
    const { groups } = filterOptions(ALL);
    const chipote = groups.find((g) => g.label.es === 'El Chipote, 2018');
    expect(chipote?.count).toBe(2);
    expect(applyFilters(ALL, { ...NO_FILTERS, groups: [chipote!.key] }, '').map((c) => c.code)).toEqual(['LP-AAAA-0001', 'LP-AAAA-0003']);
  });

  it('combines kind, urgency and search', () => {
    expect(applyFilters(ALL, { ...NO_FILTERS, kinds: ['confiscation'] }, 'masaya')).toEqual([NEW]);
    expect(applyFilters(ALL, { ...NO_FILTERS, kinds: ['detention'] }, 'masaya')).toEqual([]);
    expect(applyFilters(ALL, { ...NO_FILTERS, urgentOnly: true }, '')).toEqual([URGENT_OLDEST]);
  });
});

describe('groupCases', () => {
  it('lists a case under each of its team groups and the rest under "no group"', () => {
    const groups = groupCases(sortCases(ALL, 'newest'), ALL, 'group');
    expect(groups.map((g) => [g.label.es, g.items.map((c) => c.code)])).toEqual([
      ['El Chipote, 2018', ['LP-AAAA-0003', 'LP-AAAA-0001']],
      ['Masaya', ['LP-AAAA-0003']],
      ['Sin grupo', ['LP-AAAA-0002']],
    ]);
  });
});

describe('relativeTime', () => {
  it('speaks in the largest whole unit', () => {
    const now = Date.parse('2026-11-04T10:00:00.000Z');
    expect(relativeTime('2026-11-01T10:00:00.000Z', now, 'en')).toBe('3 days ago');
    expect(relativeTime('2026-11-04T09:59:40.000Z', now, 'es')).toBe('ahora');
  });
});
