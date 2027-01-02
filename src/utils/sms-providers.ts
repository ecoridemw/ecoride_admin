// What the "SMS Providers" tab knows and says about the routes of our sign-up
// codes (ecoridemw/ecoride#777). The API decides; the page only explains.
import { isAxiosError } from 'axios';
import { formatDate } from './formatters';

export type SmsProviderId = 'africas_talking' | 'twilio';
/** `none`: a super administrator switched codes off for this country. */
export type SmsFirstProvider = SmsProviderId | 'none';
export type SmsProviderState =
  'works' | 'refuses_key' | 'no_credit' | 'unknown';
export type SmsCodesNow = 'sent' | 'not_sent' | 'unknown';

export interface SmsProvider {
  id: SmsProviderId;
  state: SmsProviderState;
  since: string | null;
  firstProviderFor: number;
}

export interface SmsCountryRoute {
  firstProvider: SmsFirstProvider;
  fallback: SmsProviderId | null;
  africasTalkingConfirmed: boolean;
  testCodeArrived: boolean;
  revision: string | null;
}

export interface SmsCountry extends SmsCountryRoute {
  code: string;
  name: string;
  prefix: string;
  codesNow: SmsCodesNow;
  isDefault: boolean;
  /** Who sends all SMS except codes; `null` when the API does not say. */
  otherSmsProvider: SmsProviderId | null;
  otherSmsFallback: SmsProviderId | null;
  updatedAt: string | null;
}

export interface SmsProviders {
  canEdit: boolean;
  providers: SmsProvider[];
  countries: SmsCountry[];
}

export const AFRICAS_TALKING = 'Africa\u2019s Talking';
export const SMS_PROVIDER_NAMES: Record<SmsFirstProvider, string> = {
  africas_talking: AFRICAS_TALKING,
  twilio: 'Twilio',
  none: 'None',
};

export const SMS_STATE_TEXT: Record<
  SmsProviderState,
  { label: string; tone: 'success' | 'danger' | 'neutral' }
> = {
  works: { label: 'Works', tone: 'success' },
  refuses_key: { label: 'Refuses our key', tone: 'danger' },
  no_credit: { label: 'No money left', tone: 'danger' },
  unknown: { label: 'No answer seen yet', tone: 'neutral' },
};
export const SMS_CODES_TEXT: Record<
  SmsCodesNow,
  { label: string; tone: 'success' | 'danger' | 'neutral' }
> = {
  sent: { label: 'Sent', tone: 'success' },
  not_sent: { label: 'Not sent', tone: 'danger' },
  unknown: { label: 'Not known', tone: 'neutral' },
};

/** Settings that this tab replaces or that only the API writes. */
export const isSmsRouteConfig = (key: string): boolean =>
  key.startsWith('Sms:CountryRoute:') || key.startsWith('Sms:ProviderState:');
export const MALAWI_SMS_ROUTER_KEY = 'Sms:MalawiPhoneNumberSmsRouter';
export const smsRouteKey = (code: string): string => `Sms:CountryRoute:${code}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null =>
  typeof value === 'string' && value ? value : null;
const isProvider = (value: unknown): value is SmsProviderId =>
  value === 'africas_talking' || value === 'twilio';

/** Throws for an answer that is not a list of routes. Never guesses a route. */
export function normalizeSmsProviders(raw: unknown): SmsProviders {
  const invalid = () => new Error('The answer is not a list of SMS routes.');
  if (
    !isRecord(raw) ||
    !Array.isArray(raw.providers) ||
    !Array.isArray(raw.countries) ||
    !raw.countries.length
  )
    throw invalid();
  return {
    canEdit: raw.canEdit === true,
    providers: raw.providers.map((entry: unknown) => {
      if (!isRecord(entry) || !isProvider(entry.id)) throw invalid();
      const state = String(entry.state);
      return {
        id: entry.id,
        state: Object.keys(SMS_STATE_TEXT).includes(state)
          ? (state as SmsProviderState)
          : 'unknown',
        since: text(entry.since),
        firstProviderFor: Number(entry.firstProviderFor) || 0,
      };
    }),
    countries: raw.countries.map((entry: unknown) => {
      if (!isRecord(entry)) throw invalid();
      const code = text(entry.code);
      const name = text(entry.name);
      const { firstProvider, fallback } = entry;
      if (
        !code ||
        !name ||
        !(isProvider(firstProvider) || firstProvider === 'none') ||
        !(isProvider(fallback) || fallback == null)
      )
        throw invalid();
      const codesNow = String(entry.codesNow);
      return {
        code,
        name,
        prefix: text(entry.prefix) ?? '',
        firstProvider,
        fallback: fallback ?? null,
        africasTalkingConfirmed: entry.africasTalkingConfirmed === true,
        testCodeArrived: entry.testCodeArrived === true,
        codesNow: Object.keys(SMS_CODES_TEXT).includes(codesNow)
          ? (codesNow as SmsCodesNow)
          : 'unknown',
        isDefault: entry.isDefault === true,
        otherSmsProvider: isProvider(entry.otherSmsProvider)
          ? entry.otherSmsProvider
          : null,
        otherSmsFallback: isProvider(entry.otherSmsFallback)
          ? entry.otherSmsFallback
          : null,
        revision: text(entry.revision),
        updatedAt: text(entry.updatedAt),
      };
    }),
  };
}

/** Both boxes are ticked, so Africa's Talking may send to this country. */
export const isConfirmed = (
  route: Pick<SmsCountryRoute, 'africasTalkingConfirmed' | 'testCodeArrived'>,
): boolean => route.africasTalkingConfirmed && route.testCodeArrived;

/** The fields that we save, and only those. */
export const routeOf = (country: SmsCountry): SmsCountryRoute => ({
  firstProvider: country.firstProvider,
  fallback: country.fallback,
  africasTalkingConfirmed: country.africasTalkingConfirmed,
  testCodeArrived: country.testCodeArrived,
  revision: country.revision,
});

/** The form after one change. It never holds a route that the API refuses. */
export function changeRoute(
  route: SmsCountryRoute,
  change: Partial<SmsCountryRoute>,
): SmsCountryRoute {
  const next = { ...route, ...change };
  if (!isConfirmed(next)) {
    if (next.firstProvider === 'africas_talking') {
      next.firstProvider = 'twilio';
      next.fallback = null;
    }
    if (next.fallback === 'africas_talking') next.fallback = null;
  }
  if (change.firstProvider && change.firstProvider !== route.firstProvider)
    next.fallback =
      change.firstProvider === 'africas_talking' ? 'twilio' : null;
  if (next.firstProvider === 'none' || next.fallback === next.firstProvider)
    next.fallback = null;
  return next;
}

const inOneSentence = (parts: string[]): string =>
  parts.length > 1
    ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
    : (parts[0] ?? '');
/** Up to two names; above that a number, so that the sentence stays short. */
const countriesText = (countries: SmsCountry[]): string =>
  countries.length > 2
    ? `${countries.length} countries`
    : inOneSentence(countries.map(({ name }) => name));

/** The sentences above the table, only when a provider does not simply work. */
export function describeSmsState({
  providers,
  countries,
}: SmsProviders): { tone: 'error' | 'info'; text: string }[] {
  const failing = providers.filter(
    ({ state }) => state === 'refuses_key' || state === 'no_credit',
  );
  const silent = providers.filter(({ state }) => state === 'unknown');
  const notices: { tone: 'error' | 'info'; text: string }[] = [];
  if (failing.length) {
    const fails = (id: SmsFirstProvider | null) =>
      failing.some((provider) => provider.id === id);
    const cut = countries.filter(
      ({ codesNow, firstProvider }) =>
        codesNow === 'not_sent' && firstProvider !== 'none',
    );
    const viaFallback = countries.filter(
      ({ codesNow, firstProvider }) =>
        codesNow === 'sent' && fails(firstProvider),
    );
    const noFallback = countries.filter(
      ({ codesNow, fallback }) => codesNow === 'sent' && fails(fallback),
    );
    const sentences = failing.map(({ id, state, since }) => {
      const name = SMS_PROVIDER_NAMES[id];
      const what =
        state === 'no_credit'
          ? `Our account at ${name} has no money left.`
          : `${name} refuses our key.`;
      return since
        ? `${what} We first saw it on ${formatDate(since, { mode: 'date' })} at ${formatDate(since).slice(-8, -3)}.`
        : what;
    });
    if (cut.length)
      sentences.push(
        `People with a number from ${countriesText(cut)} get no code and cannot sign up.`,
      );
    if (viaFallback.length)
      sentences.push(
        `${countriesText(viaFallback)} ${viaFallback.length === 1 ? 'gets its' : 'get their'} codes through the fallback.`,
      );
    if (noFallback.length)
      sentences.push(
        `${countriesText(noFallback)} ${noFallback.length === 1 ? 'has' : 'have'} no working fallback.`,
      );
    notices.push({ tone: 'error', text: sentences.join(' ') });
  }
  if (silent.length)
    notices.push({
      tone: 'info',
      text: `We have not seen an answer from ${silent.map(({ id }) => SMS_PROVIDER_NAMES[id]).join(' or ')} yet. The state shows here after the next message. We send nothing only to find out.`,
    });
  return notices;
}

/** What people in this country notice with the route in the form. */
export function describeRoute(name: string, route: SmsCountryRoute): string {
  if (route.firstProvider === 'none')
    return `People with a number from ${name} cannot sign up or sign in by SMS.`;
  const first = SMS_PROVIDER_NAMES[route.firstProvider];
  return route.fallback
    ? `If ${first} refuses or does not answer, ${SMS_PROVIDER_NAMES[route.fallback]} sends a new code and the older one stops working.`
    : `If ${first} fails, people in ${name} get no code and cannot sign up.`;
}

/** What "None: send no codes" leaves as it is. */
function describeOtherSms({
  otherSmsProvider,
  otherSmsFallback,
}: SmsCountry): string {
  if (!otherSmsProvider)
    return 'Other SMS, such as ride and safety messages, keep going as before.';
  const through = `Other SMS go through ${SMS_PROVIDER_NAMES[otherSmsProvider]}.`;
  return otherSmsFallback && otherSmsFallback !== otherSmsProvider
    ? `${through} If it refuses, ${SMS_PROVIDER_NAMES[otherSmsFallback]} sends them.`
    : through;
}

/** The question before the first provider changes, or `null`. */
export function routeQuestion(
  country: SmsCountry,
  route: SmsCountryRoute,
): { text: string; title: string; confirmLabel: string } | null {
  if (route.firstProvider === country.firstProvider) return null;
  if (route.firstProvider === 'none')
    return {
      title: `Send no codes to ${country.name}?`,
      confirmLabel: 'Send no codes',
      text: `People with a number from ${country.name} cannot sign up or sign in by SMS until we choose a provider again. ${describeOtherSms(country)}`,
    };
  const name = SMS_PROVIDER_NAMES[route.firstProvider];
  const start = `New codes to numbers that start with ${country.prefix} go through ${name}.`;
  return {
    title: `Switch ${country.name} to ${name}?`,
    confirmLabel: `Switch to ${name}`,
    text: `${start} If it refuses or does not answer, ${route.fallback ? `${SMS_PROVIDER_NAMES[route.fallback]} sends a new code` : 'the person gets no code'}.`,
  };
}

/**
 * What became of our save when its answer was lost or refused as out of date.
 * `start` is the country from when the panel opened, `fresh` the one of now.
 */
export function outcomeOfSave(
  route: SmsCountryRoute,
  start: SmsCountry,
  fresh: SmsCountry,
): 'saved' | 'changed' | 'not_saved' {
  if (fresh.revision === start.revision) return 'not_saved';
  return fresh.firstProvider === route.firstProvider &&
    fresh.fallback === route.fallback &&
    fresh.africasTalkingConfirmed === route.africasTalkingConfirmed &&
    fresh.testCodeArrived === route.testCodeArrived
    ? 'saved'
    : 'changed';
}

export type SmsSaveProblem = {
  /**
   * `changed`: somebody else saved this country first. `lost`: we do not know
   * yet whether our save arrived.
   */
  kind: 'changed' | 'lost' | 'boxes' | 'fallback' | 'other';
  text: string;
};

const NOT_SAVED =
  'We could not save the route. Your choices are still here, so you can try again.';

/** Why a route was not saved, and where the page says so. */
export function describeSaveProblem(error: unknown): SmsSaveProblem {
  const response = isAxiosError(error) ? error.response : undefined;
  const data: unknown = response?.data;
  const code = isRecord(data) ? data.code : undefined;
  const sentence = isRecord(data) ? text(data.error) : null;
  if (response?.status === 409 && code === 'route_changed')
    return { kind: 'changed', text: '' };
  // Only the refusals of the contract carry a sentence for the page.
  if (
    response &&
    response.status >= 400 &&
    response.status < 500 &&
    typeof code === 'string' &&
    sentence
  )
    return {
      kind:
        code === 'africas_talking_not_confirmed'
          ? 'boxes'
          : code === 'same_provider' || code === 'none_has_no_fallback'
            ? 'fallback'
            : 'other',
      text: sentence,
    };
  return {
    // A problem of our API or the connection can also hit the answer to a save that worked.
    kind: response && response.status < 500 ? 'other' : 'lost',
    text: NOT_SAVED,
  };
}
