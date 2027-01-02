import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type {
  PendingSystemConfigurationChange,
  SystemConfiguration,
} from '../../api';
import {
  EXTRA_FARE_CONFLICTS,
  EXTRA_FARE_KEY,
  extraFareChange,
  isExtraFareOutdated,
  readExtraFare,
} from './extra-fare-setting';
import { ExtraFareSection } from './extra-fare-section';
import SECTION_SOURCE from './extra-fare-section.tsx?raw';
import PAGE_SOURCE from './system-configs-page.tsx?raw';

const AT = '2026-12-24T18:02:11.123456Z';
const catalogue = [{ key: 'WaitingFee:Enabled' }, { key: EXTRA_FARE_KEY }];
const row = (value: string): SystemConfiguration => ({
  id: 'c1',
  key: EXTRA_FARE_KEY,
  value,
  description: '',
  dataType: 'string',
  isActive: true,
  createdAt: AT,
  updatedAt: AT,
});
const staged = (
  value: string,
  expectedUpdatedAt?: string,
): PendingSystemConfigurationChange => ({
  operation: expectedUpdatedAt ? 'update' : 'create',
  key: EXTRA_FARE_KEY,
  value,
  dataType: 'string',
  isActive: true,
  ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
});

describe('readExtraFare', () => {
  it('knows nothing about the setting of an older API, also with a saved row', () => {
    const older = [{ key: 'WaitingFee:Enabled' }];
    expect(readExtraFare(older, [], [])).toBeNull();
    // After a rollback the row is still there, but the older API ignores it.
    expect(readExtraFare(older, [row('loose')], [])).toBeNull();
  });

  it('is Persistent while nobody has saved it', () => {
    expect(readExtraFare(catalogue, [], [])).toEqual({
      saved: 'persistent',
      staged: null,
      updatedAt: null,
    });
  });

  it('gives the saved and the staged value', () => {
    expect(
      readExtraFare(catalogue, [row('loose')], [staged('persistent', AT)]),
    ).toEqual({ saved: 'loose', staged: 'persistent', updatedAt: AT });
  });

  it('does not guess a value that it does not know', () => {
    expect(readExtraFare(catalogue, [row('strict')], [])?.saved).toBeNull();
  });
});

describe('extraFareChange', () => {
  const never = { saved: 'persistent', staged: null, updatedAt: null } as const;
  const saved = { saved: 'loose', staged: null, updatedAt: AT } as const;

  it('creates the setting the first time, without a revision', () => {
    expect(extraFareChange('loose', never, undefined)).toEqual({
      operation: 'create',
      key: EXTRA_FARE_KEY,
      value: 'loose',
      dataType: 'string',
      isActive: true,
    });
  });

  it('updates it with the unchanged revision, also back to Persistent', () => {
    expect(extraFareChange('persistent', saved, undefined)).toEqual({
      operation: 'update',
      key: EXTRA_FARE_KEY,
      value: 'persistent',
      dataType: 'string',
      isActive: true,
      expectedUpdatedAt: AT,
    });
  });

  it('stages nothing for the saved value', () => {
    expect(extraFareChange('persistent', never, undefined)).toBeNull();
    expect(
      extraFareChange('loose', saved, staged('persistent', AT)),
    ).toBeNull();
  });

  it('keeps the revision of the first staged change', () => {
    const later = { ...saved, saved: 'loose', updatedAt: 'later' } as const;
    expect(
      extraFareChange('persistent', later, staged('persistent', AT))
        ?.expectedUpdatedAt,
    ).toBe(AT);
    expect(
      extraFareChange('persistent', later, staged('loose'))?.operation,
    ).toBe('create');
  });
});

describe('answers of the API', () => {
  it('has words for each conflict of the contract', () => {
    for (const conflict of [
      "Configuration 'Overdrive:CollectionMode' requires super-admin approval.",
      "Config key 'Overdrive:CollectionMode' changed by another admin. Refresh and retry.",
      "Config key 'Overdrive:CollectionMode' already exists.",
      'Extra fare collection must be persistent or loose (string).',
      'Keep the extra fare setting active and choose persistent or loose.',
    ])
      expect(EXTRA_FARE_CONFLICTS[conflict]).toMatch(/extra fare/);
    expect(PAGE_SOURCE).toContain('...EXTRA_FARE_CONFLICTS,');
  });

  it('knows when somebody else saved first', () => {
    const key = `Config key '${EXTRA_FARE_KEY}'`;
    expect(
      isExtraFareOutdated([
        'Other.',
        `${key} changed by another admin. Refresh and retry.`,
      ]),
    ).toBe(true);
    expect(isExtraFareOutdated([`${key} already exists.`])).toBe(true);
    expect(isExtraFareOutdated(['Other.'])).toBe(false);
    expect(isExtraFareOutdated(undefined)).toBe(false);
  });
});

it('is not in the general list, where it could be deleted', () => {
  expect(PAGE_SOURCE).toContain(
    'catalogueRows(catalogueEntries, configs, hiddenConfig)',
  );
  expect(PAGE_SOURCE).toContain('key === EXTRA_FARE_KEY ||');
});

it('does not promise that nobody owes us money', () => {
  expect(SECTION_SOURCE).toContain(
    "'The ride stays open until the extra fare is paid or our team completes it.'",
  );
  expect(SECTION_SOURCE).not.toContain('nobody owes');
  // Once is enough; "If the rider leaves" does not repeat it.
  expect(SECTION_SOURCE.split('our team completes it')).toHaveLength(2);
});

describe('the card', () => {
  const card = (setting: ReturnType<typeof readExtraFare>, loading = false) =>
    renderToStaticMarkup(
      createElement(ExtraFareSection, {
        setting,
        loading,
        onRetry: () => {},
        canEdit: true,
      }),
    );

  it('does not show when our API does not offer the setting', () => {
    expect(card(readExtraFare([], [], []))).toBe('');
  });

  it('does not show before the catalogue has offered it once', () => {
    expect(card(readExtraFare(undefined, [], []))).toBe('');
  });

  it('shows the setting when our API offers it', () => {
    const html = card(readExtraFare(catalogue, [], []));
    expect(html).toContain('Persistent');
    expect(html).toContain(
      'after a longer trip, a changed route or a waiting fee.',
    );
    expect(html).not.toContain('Try again');
  });

  it('does not show our default when the saved settings are lost', () => {
    const html = card(readExtraFare(catalogue, undefined, []));
    expect(html).toContain('We could not load this setting.');
    expect(html).toContain('Try again');
    expect(html).not.toContain('Persistent');
    expect(card(readExtraFare(catalogue, undefined, []), true)).toContain(
      'Loading this setting',
    );
  });
});
