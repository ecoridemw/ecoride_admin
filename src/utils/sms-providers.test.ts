import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import PAGE_SOURCE from '../pages/settings/system-configs-page.tsx?raw';
import {
  changeRoute,
  describeRoute,
  describeSaveProblem,
  describeSmsState,
  isSmsRouteConfig,
  normalizeSmsProviders,
  outcomeOfSave,
  routeOf,
  routeQuestion,
} from './sms-providers';

const AT = '2026-12-24T09:12:40Z';
const country = (code: string, name: string, over: object = {}) => ({
  code,
  name,
  prefix: '+260',
  firstProvider: 'twilio',
  fallback: null,
  africasTalkingConfirmed: false,
  testCodeArrived: false,
  codesNow: 'sent',
  isDefault: true,
  revision: null,
  updatedAt: null,
  ...over,
});
const answer = (over: object = {}) => ({
  version: 1,
  canEdit: true,
  providers: [
    { id: 'africas_talking', state: 'works', since: AT, firstProviderFor: 1 },
    { id: 'twilio', state: 'works', since: AT, firstProviderFor: 1 },
  ],
  countries: [
    country('MW', 'Malawi', {
      prefix: '+265',
      firstProvider: 'africas_talking',
      fallback: 'twilio',
      africasTalkingConfirmed: true,
      testCodeArrived: true,
    }),
    country('ZM', 'Zambia'),
  ],
  ...over,
});
const providers = (africasTalking: string, twilio: string) => [
  { id: 'africas_talking', state: africasTalking, since: AT },
  { id: 'twilio', state: twilio, since: AT },
];
const [malawi, zambia] = normalizeSmsProviders(answer()).countries;
const refusal = (status: number, data: unknown) =>
  new AxiosError('refused', undefined, undefined, undefined, {
    status,
    data,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  });

describe('normalizeSmsProviders', () => {
  it('reads the answer of the contract', () => {
    const data = normalizeSmsProviders(answer());
    expect(data.canEdit).toBe(true);
    expect(data.countries.map(({ code }) => code)).toEqual(['MW', 'ZM']);
    expect(data.countries[0].fallback).toBe('twilio');
  });

  it('is read-only unless the API says that we can edit', () => {
    expect(normalizeSmsProviders(answer({ canEdit: undefined })).canEdit).toBe(
      false,
    );
  });

  it('does not know a state that it has never seen', () => {
    const data = normalizeSmsProviders(
      answer({
        providers: providers('sleeps', 'toString'),
        countries: [country('ZM', 'Zambia', { codesNow: 'maybe' })],
      }),
    );
    expect(data.providers.map(({ state }) => state)).toEqual([
      'unknown',
      'unknown',
    ]);
    expect(data.countries[0].codesNow).toBe('unknown');
  });

  it('never guesses a route', () => {
    for (const raw of [
      null,
      '<html></html>',
      {},
      answer({ countries: [] }),
      answer({ countries: [country('ZM', 'Zambia', { firstProvider: 'x' })] }),
      answer({ countries: [country('ZM', 'Zambia', { fallback: 'none' })] }),
    ])
      expect(() => normalizeSmsProviders(raw)).toThrow();
  });
});

describe('changeRoute', () => {
  const ready = {
    ...routeOf(zambia),
    africasTalkingConfirmed: true,
    testCodeArrived: true,
  };

  it("takes Twilio as the fallback of Africa's Talking", () => {
    expect(
      changeRoute(ready, { firstProvider: 'africas_talking' }),
    ).toMatchObject({ firstProvider: 'africas_talking', fallback: 'twilio' });
  });

  it("goes back to Twilio alone when Africa's Talking is no longer confirmed", () => {
    expect(
      changeRoute(routeOf(malawi), { testCodeArrived: false }),
    ).toMatchObject({ firstProvider: 'twilio', fallback: null });
    expect(
      changeRoute(
        { ...ready, fallback: 'africas_talking' },
        { africasTalkingConfirmed: false },
      ).fallback,
    ).toBeNull();
  });

  it('has no fallback without codes and keeps the boxes', () => {
    expect(
      changeRoute(
        { ...ready, fallback: 'africas_talking' },
        { firstProvider: 'none' },
      ),
    ).toEqual({ ...ready, firstProvider: 'none', fallback: null });
  });

  it('keeps the revision that the form started from', () => {
    const start = { ...ready, revision: AT };
    expect(changeRoute(start, { fallback: 'africas_talking' }).revision).toBe(
      AT,
    );
  });
});

describe('describeSmsState', () => {
  const state = (
    africasTalking: string,
    twilio: string,
    countries?: object[],
  ) =>
    describeSmsState(
      normalizeSmsProviders(
        answer({
          providers: providers(africasTalking, twilio),
          ...(countries ? { countries } : {}),
        }),
      ),
    );

  it('says nothing while both work', () => {
    expect(state('works', 'works')).toEqual([]);
  });

  it('names who gets no code', () => {
    const [notice] = state('works', 'refuses_key', [
      answer().countries[0],
      country('ZM', 'Zambia', { codesNow: 'not_sent' }),
    ]);
    expect(notice.tone).toBe('error');
    expect(notice.text).toContain('Twilio refuses our key.');
    expect(notice.text).toContain(
      'People with a number from Zambia get no code and cannot sign up.',
    );
    expect(notice.text).toContain('Malawi has no working fallback.');
  });

  it('says when a fallback does the work', () => {
    const [notice] = state('no_credit', 'works');
    expect(notice.text).toContain('has no money left.');
    expect(notice.text).toContain(
      'Malawi gets its codes through the fallback.',
    );
    expect(notice.text).not.toContain('get no code');
  });

  it('does not blame a provider for a country that we switched off', () => {
    const [notice] = state('works', 'refuses_key', [
      country('ZM', 'Zambia', { firstProvider: 'none', codesNow: 'not_sent' }),
    ]);
    expect(notice.text).not.toContain('Zambia');
  });

  it('stays calm right after the update', () => {
    const notices = state('unknown', 'unknown');
    expect(notices.map(({ tone }) => tone)).toEqual(['info']);
    expect(notices[0].text).toContain('Talking or Twilio yet.');
  });
});

describe('the question before we save', () => {
  it('asks only when the first provider changes', () => {
    expect(
      routeQuestion(zambia, { ...routeOf(zambia), testCodeArrived: true }),
    ).toBeNull();
    expect(
      routeQuestion(zambia, {
        ...routeOf(zambia),
        firstProvider: 'africas_talking',
        fallback: 'twilio',
      })?.text,
    ).toContain('start with +260');
  });

  it('says what "None" means for people and for other SMS', () => {
    const none = { ...routeOf(zambia), firstProvider: 'none' as const };
    const question = routeQuestion(zambia, none);
    expect(question?.title).toBe('Send no codes to Zambia?');
    expect(question?.text).toContain('cannot sign up or sign in by SMS');
    expect(question?.text).toContain('Other SMS, such as ride and safety');
    expect(describeRoute('Zambia', none)).toContain(
      'cannot sign up or sign in',
    );
  });
});

describe('other SMS while a country gets no codes', () => {
  const text = (otherSmsProvider: unknown, otherSmsFallback: unknown) => {
    const [read] = normalizeSmsProviders(
      answer({
        countries: [
          country('ZM', 'Zambia', { otherSmsProvider, otherSmsFallback }),
        ],
      }),
    ).countries;
    // The open panel shows another route; only what we read counts.
    return routeQuestion(read, { ...routeOf(malawi), firstProvider: 'none' })
      ?.text;
  };

  it('names the provider and its fallback', () => {
    expect(text('africas_talking', 'twilio')).toMatch(
      /Other SMS go through Africa.s Talking\. If it refuses, Twilio sends them\.$/,
    );
  });

  it('names only the provider without a fallback', () => {
    expect(text('twilio', null)).toMatch(/Other SMS go through Twilio\.$/);
    expect(text('twilio', 'twilio')).toMatch(/Other SMS go through Twilio\.$/);
  });

  it('names nobody when the API does not say', () => {
    expect(text(undefined, undefined)).toMatch(/keep going as before\.$/);
    expect(text('none', null)).toMatch(/keep going as before\.$/);
  });
});

describe('outcomeOfSave', () => {
  const route = {
    ...routeOf(zambia),
    africasTalkingConfirmed: true,
    testCodeArrived: true,
  };

  it('knows our own route again, so nobody else gets the blame', () => {
    expect(
      outcomeOfSave(route, zambia, { ...zambia, ...route, revision: AT }),
    ).toBe('saved');
  });

  it('says that we saved nothing while the revision is the same', () => {
    expect(outcomeOfSave(route, zambia, zambia)).toBe('not_saved');
    // Also when the form asks for nothing new.
    expect(outcomeOfSave(routeOf(zambia), zambia, zambia)).toBe('not_saved');
  });

  it('sees the route of somebody else', () => {
    for (const other of [
      { firstProvider: 'none' as const },
      { fallback: 'africas_talking' as const },
      { africasTalkingConfirmed: false },
      { testCodeArrived: false },
    ])
      expect(
        outcomeOfSave(route, zambia, {
          ...zambia,
          ...route,
          ...other,
          revision: AT,
        }),
      ).toBe('changed');
  });
});

describe('describeSaveProblem', () => {
  it('puts each refusal beside its field', () => {
    const kind = (status: number, code: string) =>
      describeSaveProblem(refusal(status, { code, error: 'Why.' })).kind;
    expect(kind(409, 'route_changed')).toBe('changed');
    expect(kind(400, 'africas_talking_not_confirmed')).toBe('boxes');
    expect(kind(400, 'same_provider')).toBe('fallback');
    expect(kind(400, 'none_has_no_fallback')).toBe('fallback');
    expect(kind(400, 'none_not_allowed')).toBe('other');
    expect(kind(403, 'super_admin_only')).toBe('other');
  });

  it('does not know if we saved when the answer is lost', () => {
    for (const error of [new Error('Network Error'), refusal(502, '')])
      expect(describeSaveProblem(error).kind).toBe('lost');
    expect(describeSaveProblem(refusal(400, {})).kind).toBe('other');
  });

  it('shows the sentence of the API only for a refusal of the contract', () => {
    expect(
      describeSaveProblem(
        refusal(403, { code: 'super_admin_only', error: 'Why.' }),
      ).text,
    ).toBe('Why.');
    for (const error of [
      new Error('socket hang up'),
      refusal(500, { code: 'x', error: 'NpgsqlException' }),
      refusal(400, { title: 'Bad Request' }),
    ])
      expect(describeSaveProblem(error).text).toMatch(/^We could not save/);
  });
});

it('knows the settings that do not belong in the general list', () => {
  expect(isSmsRouteConfig('Sms:CountryRoute:ZM')).toBe(true);
  expect(isSmsRouteConfig('Sms:ProviderState:twilio')).toBe(true);
  expect(isSmsRouteConfig('Sms:MalawiPhoneNumberSmsRouter')).toBe(false);
});

it('shows the tab and replaces the setting for Malawi only when our server offers it', () => {
  expect(PAGE_SOURCE).toContain("useOfferedFeature('sms_providers')");
  expect(PAGE_SOURCE).toContain(
    "...(offersSmsProviders\n      ? [{ value: 'sms_providers' as const, label: 'SMS Providers' }]",
  );
  expect(PAGE_SOURCE).toContain(
    '(offersSmsProviders && key === MALAWI_SMS_ROUTER_KEY)',
  );
  // The section itself asks for the routes, so without the tab nobody asks.
  expect(PAGE_SOURCE).not.toContain('getSmsProviders');
});
