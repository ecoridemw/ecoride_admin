import { describe, expect, it } from 'vitest';
import {
  formatStopSurchargePercent,
  parseStopSurchargePercent,
  stopSurchargeInputFor,
  validateStopSurchargePercent,
} from './stop-surcharge';

describe('validateStopSurchargePercent', () => {
  it('accepts values from 0 to 100', () => {
    expect(validateStopSurchargePercent('0')).toBeNull();
    expect(validateStopSurchargePercent('10')).toBeNull();
    expect(validateStopSurchargePercent('12.5')).toBeNull();
    expect(validateStopSurchargePercent(' 100 ')).toBeNull();
  });

  it('rejects an empty value unless blank is allowed', () => {
    expect(validateStopSurchargePercent('')).toBe(
      'Enter a stop surcharge percentage.',
    );
    expect(validateStopSurchargePercent('   ')).toBe(
      'Enter a stop surcharge percentage.',
    );
    expect(validateStopSurchargePercent('', { allowEmpty: true })).toBeNull();
  });

  it('rejects non-numeric values', () => {
    expect(validateStopSurchargePercent('abc')).toBe(
      'Use a number for the stop surcharge.',
    );
    expect(validateStopSurchargePercent('1e2')).toBe(
      'Use a number for the stop surcharge.',
    );
    expect(validateStopSurchargePercent('0x10')).toBe(
      'Use a number for the stop surcharge.',
    );
  });

  it('rejects values below 0 or above 100', () => {
    expect(validateStopSurchargePercent('-0.01')).toBe(
      'Use a percentage from 0 to 100.',
    );
    expect(validateStopSurchargePercent('100.01')).toBe(
      'Use a percentage from 0 to 100.',
    );
  });
});

describe('stop surcharge boundaries', () => {
  it.each([
    ['0', 0],
    ['100', 100],
    ['10.5', 10.5],
    ['10.55', 10.55],
  ])('accepts %s', (input, value) => {
    expect(parseStopSurchargePercent(input)).toEqual({ ok: true, value });
  });

  it('rejects 100.001 as out of range', () => {
    expect(validateStopSurchargePercent('100.001')).toBe(
      'Use a percentage from 0 to 100.',
    );
  });

  it('rejects -0.01 as out of range', () => {
    expect(validateStopSurchargePercent('-0.01')).toBe(
      'Use a percentage from 0 to 100.',
    );
  });

  it('rejects more than two decimal places', () => {
    expect(validateStopSurchargePercent('10.555')).toBe(
      'Use at most two decimal places.',
    );
  });
});

describe('parseStopSurchargePercent', () => {
  it('returns the number for a valid value', () => {
    expect(parseStopSurchargePercent('15')).toEqual({ ok: true, value: 15 });
  });

  it('returns undefined for an allowed blank so the field is omitted', () => {
    expect(parseStopSurchargePercent('', { allowEmpty: true })).toEqual({
      ok: true,
      value: undefined,
    });
  });
});

describe('formatStopSurchargePercent', () => {
  it('formats a value as a percent', () => {
    expect(formatStopSurchargePercent(10)).toBe('10%');
    expect(formatStopSurchargePercent(0)).toBe('0%');
    expect(formatStopSurchargePercent(12.5)).toBe('12.5%');
  });

  it('shows a dash when an older API omits the value', () => {
    expect(formatStopSurchargePercent(undefined)).toBe('—');
    expect(formatStopSurchargePercent(null)).toBe('—');
  });
});

describe('stopSurchargeInputFor', () => {
  it('prefills the stored value or leaves the field blank', () => {
    expect(stopSurchargeInputFor(10)).toBe('10');
    expect(stopSurchargeInputFor(undefined)).toBe('');
    expect(stopSurchargeInputFor(null)).toBe('');
  });
});
