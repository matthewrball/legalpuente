import { CONFIRMATION_NUMBER } from '@legalpuente/schema';
import { describe, expect, it } from 'vitest';
import { looksLikeCaseCode, newConfirmationNumber, normalizeConfirmationNumber } from './secret';

describe('confirmation numbers', () => {
  it('are made in the canonical form the API accepts', () => {
    for (let i = 0; i < 50; i++) expect(newConfirmationNumber()).toMatch(CONFIRMATION_NUMBER);
  });

  it('read back however the person types them', () => {
    const number = '7K2M-9QXD-4HRT-B8WN';
    expect(normalizeConfirmationNumber('7k2m 9qxd 4hrt b8wn')).toBe(number);
    expect(normalizeConfirmationNumber(' 7K2M9QXD4HRTB8WN ')).toBe(number);
    // O, I and L are never issued; a person copying by hand may write them for 0 and 1.
    expect(normalizeConfirmationNumber('OK2M-9QXD-4HRT-B8WI')).toBe('0K2M-9QXD-4HRT-B8W1');
  });

  it('refuse what cannot be a number, and spot a case code typed instead', () => {
    expect(normalizeConfirmationNumber('7K2M-9QXD-4HRT-B8W')).toBeNull();
    expect(normalizeConfirmationNumber('7K2M-9QXD-4HRT-B8WU')).toBeNull();
    expect(looksLikeCaseCode('lp-4kx2-9mqd')).toBe(true);
    expect(looksLikeCaseCode('7K2M-9QXD-4HRT-B8WN')).toBe(false);
  });
});
