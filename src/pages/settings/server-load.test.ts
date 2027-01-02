import { afterEach, describe, expect, it, vi } from 'vitest';
import api, { getServerLoad, normalizeServerLoad } from '../../api';
import type {
  ServerLoad,
  ServerLoadMetric,
  ServerLoadRange,
} from '../../types';
import {
  SERVER_LOAD_METRICS,
  axisTicks,
  describeDay,
  describeOutage,
  describeServerNow,
  emptyAreas,
  emptyReason,
  lastOf,
  levelOfPoint,
  serverLoadFreshness,
  summarizeMetric,
  timeTicks,
  worstPoint,
} from './server-load';
import SECTION_SOURCE from './server-load-section.tsx?raw';
import TEXT_SOURCE from './server-load.ts?raw';
import PAGE_SOURCE from './system-configs-page.tsx?raw';

// The examples of the contract (ecoridemw/ecoride#760).
const FIGURES = {
  missingMinutes: 0,
  memory: 182,
  swap: 655,
  processor: 34,
  disk: 11240,
  connections: 14,
  opening: 0.05,
  failed: 0,
  requests: 121,
  slow: 0,
  errors: 0,
  phones: 148,
  redis: 9,
};
const EMPTY = Object.fromEntries(
  Object.keys(FIGURES).map((key) => [key, key === 'missingMinutes' ? 1 : null]),
);
const OUTAGE = {
  ...FIGURES,
  memory: 61,
  connections: null,
  opening: 15.02,
  failed: 7,
  slow: 11,
  errors: 3,
};
const at = (clock: string) => `2026-12-24T${clock}:00Z`;
const point = (clock: string, figures: object = {}) => ({
  ...FIGURES,
  ...figures,
  at: at(clock),
});

const ANSWER = {
  range: 'hour',
  bucketMinutes: 1,
  now: '2026-12-24T09:07:12Z',
  from: at('08:07'),
  state: 'measuring',
  lastMeasuredAt: at('09:06'),
  staleAfterMinutes: 3,
  historyAvailable: true,
  sizes: { memory: 841, swap: 4096, disk: 29600, connections: 50 },
  usual: { requests: 160, phones: 230 },
  limits: {
    memory: { worse: 'low', high: 150, critical: 80 },
    swap: { worse: 'high', high: 2048, critical: 3277 },
    processor: { worse: 'high', high: 70, critical: 90 },
    disk: { worse: 'low', high: 5920, critical: 2960 },
    connections: { worse: 'high', high: 35, critical: 45 },
    opening: { worse: 'high', high: 0.5, critical: 3 },
    slow: { worse: 'high', high: 3, critical: 8 },
    errors: { worse: 'high', high: 1, critical: 2 },
    requests: { worse: 'high', high: 320, critical: 640 },
    phones: { worse: 'high', high: 460, critical: 920 },
  } as Record<string, unknown>,
  recent: [point('09:06')] as object[],
  points: [point('09:05'), point('09:06')] as object[],
  outages: [] as object[],
  outageCount: 0,
  days: [] as object[],
};

const answer = (
  changes: Partial<typeof ANSWER> = {},
  range: ServerLoadRange = 'hour',
): ServerLoad => normalizeServerLoad({ ...ANSWER, ...changes }, range);
/** An answer whose last 5 minutes are these points. */
const recently = (...recent: object[]) => answer({ recent, points: recent });

const known = { state: 'known', ageMinutes: 1 } as const;
/** The figures that "Yes" speaks about. */
const NEEDED = [
  'memory',
  'processor',
  'disk',
  'connections',
  'opening',
  'errors',
  'slow',
];
const now = (load: ServerLoad) => describeServerNow(load, known);

afterEach(() => vi.restoreAllMocks());

describe('getServerLoad', () => {
  it('asks for the range and maps the answer', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: ANSWER });
    const load = await getServerLoad('hour');
    expect(get).toHaveBeenCalledWith('/admin/server-load', {
      params: { range: 'hour' },
      signal: undefined,
    });
    expect(load.sizes.swap).toBe(4096);
    expect(load.points).toHaveLength(2);
  });

  it('never turns an unknown figure into 0', () => {
    const load = recently(point('09:06', { memory: null, phones: undefined }));
    expect(load.recent[0].memory).toBeNull();
    expect(load.recent[0].phones).toBeNull();
  });

  it.each([
    null,
    '<!doctype html>',
    {},
    { ...ANSWER, state: 'ok' },
    { ...ANSWER, points: null },
  ])('refuses an answer that is not a server load', (raw) => {
    expect(() => normalizeServerLoad(raw, 'hour')).toThrow();
  });

  it.each([null, { worse: 'high', high: null, critical: null }])(
    'knows no limit when the API sends none',
    (limit) => {
      const load = answer({ limits: { ...ANSWER.limits, requests: limit } });
      expect(load.limits.requests).toBeNull();
    },
  );
});

describe('levels', () => {
  const levelAt = (
    figures: object,
    metric: Parameters<typeof levelOfPoint>[0],
  ) => {
    const load = recently(point('09:06', figures));
    return levelOfPoint(metric, load.recent[0], load);
  };

  it.each([
    ['memory', 150, 'fine'],
    ['memory', 149, 'high'],
    ['memory', 80, 'high'],
    ['memory', 79, 'critical'],
    ['disk', 5920, 'fine'],
    ['disk', 5919, 'high'],
    ['disk', 2959, 'critical'],
    ['processor', 69, 'fine'],
    ['processor', 70, 'high'],
    ['processor', 90, 'critical'],
    ['slow', 2, 'fine'],
    ['slow', 3, 'high'],
    ['slow', 8, 'critical'],
    ['errors', 1, 'high'],
    ['errors', 2, 'critical'],
    ['opening', 0.49, 'fine'],
    ['opening', 3, 'critical'],
    ['phones', null, 'unknown'],
  ] as const)('%s at %s is %s', (metric, value, level) => {
    expect(levelAt({ [metric]: value }, metric)).toBe(level);
  });

  it('calls a refused connection critical, also when the answer came at once', () => {
    expect(levelAt({ opening: 0.01, failed: 1 }, 'opening')).toBe('critical');
  });

  it('gives no level without a limit', () => {
    const load = answer({ limits: { ...ANSWER.limits, requests: null } });
    expect(levelOfPoint('requests', load.recent[0], load)).toBe('none');
  });

  it('finds the lowest memory and the highest processor load', () => {
    const load = recently(
      point('09:04', { memory: 90, processor: 20 }),
      point('09:05', { memory: null, processor: null }),
      point('09:06', { memory: 120, processor: 60 }),
    );
    expect(worstPoint('memory', load.points, load)?.memory).toBe(90);
    expect(worstPoint('processor', load.points, load)?.processor).toBe(60);
  });
});

describe('the line at the top', () => {
  it('says yes when all is fine', () => {
    expect(now(answer())).toEqual({
      level: 'fine',
      text: 'Yes. Our server and database have enough room, and few answers are slow.',
    });
  });

  it('names the outages of the last hour', () => {
    const outage = {
      minutes: 1,
      ongoing: false,
      openingSeconds: 15.02,
      failed: 7,
      errors: 3,
    };
    const load = answer({
      recent: [point('09:06', { memory: 75 })],
      outages: [
        { ...outage, at: at('06:00') },
        { ...outage, at: at('08:48') },
        { ...outage, at: at('08:51') },
      ],
      outageCount: 3,
    });
    expect(now(load)).toEqual({
      level: 'critical',
      text: 'It answers, but memory is almost full: 75 MB of 841 MB is available. Database connections failed twice in the last hour, at 10:48 and 10:51.',
    });
  });

  it('says no while the database refuses connections', () => {
    const result = now(recently(point('09:05'), point('09:06', OUTAGE)));
    expect(result.level).toBe('critical');
    expect(result.text).toMatch(
      /^No\. We could not connect to the database, and the apps show errors\./,
    );
  });

  it('says when a problem of the last 5 minutes is over', () => {
    const load = recently(point('09:03', { memory: 70 }), point('09:06'));
    expect(now(load).level).toBe('critical');
    expect(now(load).text).toContain('70 MB of 841 MB is available (at 11:03)');
  });

  it('names two causes and counts the others', () => {
    const load = recently(
      point('09:06', { memory: 60, processor: 95, slow: 9, disk: 1000 }),
    );
    expect(now(load).text).toBe(
      'It answers, but memory is almost full: 60 MB of 841 MB is available, and the processor is almost fully busy: 95%. 2 more figures are critical.',
    );
  });

  it.each(NEEDED)(
    'does not say fine when we could not measure %s',
    (metric) => {
      const result = now(recently(point('09:06', { [metric]: null })));
      expect(result.level).toBe('unknown');
      expect(result.text).toMatch(/^We cannot say/);
    },
  );

  it.each(NEEDED)(
    'does not say fine when we do not know the limit for %s',
    (metric) => {
      const result = now(
        answer({ limits: { ...ANSWER.limits, [metric]: null } }),
      );
      expect(result.level).toBe('unknown');
      expect(result.text).toMatch(
        /^We cannot say\. We do not know the limit for: [^:]+\.$/,
      );
    },
  );

  it('names a missing figure and a missing limit apart', () => {
    const load = answer({
      limits: { ...ANSWER.limits, disk: null },
      recent: [point('09:06', { memory: null })],
    });
    expect(now(load).text).toMatch(
      /^We cannot say\. We could not measure: [^:.]*memory[^:.]*\. We do not know the limit for: [^:.]*disk[^:.]*\.$/,
    );
  });

  it('still says what is wrong when another limit is missing', () => {
    const load = answer({
      limits: { ...ANSWER.limits, disk: null },
      recent: [point('09:06', { memory: 60 })],
    });
    expect(now(load).level).toBe('critical');
  });

  it('needs no limit for swap, requests and phones', () => {
    const limits = {
      ...ANSWER.limits,
      swap: null,
      requests: null,
      phones: null,
    };
    expect(now(answer({ limits })).level).toBe('fine');
  });

  it('does not say fine without any figure of the last 5 minutes', () => {
    expect(now(answer({ recent: [] })).level).toBe('unknown');
  });

  it('says that it does not know when the measuring stopped', () => {
    const load = answer({ state: 'stopped', lastMeasuredAt: at('08:52') });
    const freshness = serverLoadFreshness(load, {
      fetchedAt: 0,
      browserNow: 0,
      failed: false,
    });
    expect(freshness).toEqual({ state: 'stopped', ageMinutes: 15 });
    expect(describeServerNow(load, freshness)).toEqual({
      level: 'unknown',
      text: 'We cannot say. The last measurement is from 10:52, so our server or the measuring may have stopped.',
    });
  });
});

describe('age of the figures', () => {
  const age = (seconds: number, failed: boolean) =>
    serverLoadFreshness(answer(), {
      fetchedAt: 1_000_000,
      browserNow: 1_000_000 + seconds * 1000,
      failed,
    });

  it('trusts the last answer between two requests', () => {
    expect(age(75, false).state).toBe('known');
  });
  it('knows no level as soon as a request has failed', () => {
    expect(age(60, true)).toEqual({ state: 'late', ageMinutes: 2 });
  });
  it('no longer knows after 3 minutes, also when no request was sent', () => {
    expect(age(130, true).state).toBe('late');
    expect(age(600, false)).toEqual({ state: 'late', ageMinutes: 11 });
  });
  it('never calls old figures fine', () => {
    const late = age(600, true);
    expect(describeServerNow(answer(), late).level).toBe('unknown');
    const summary = summarizeMetric('memory', answer(), answer(), late);
    expect(summary).toMatchObject({
      level: 'unknown',
      value: '182 MB',
      text: 'This figure is old, from 11:06.',
    });
  });
});

describe('summarizeMetric', () => {
  const summary = (
    load: ServerLoad,
    metric: Parameters<typeof summarizeMetric>[0],
  ) => summarizeMetric(metric, load, load, known);

  it('gives the value, the size and the sentence', () => {
    expect(summary(answer(), 'disk')).toEqual({
      level: 'fine',
      value: '11.0 GB',
      size: 'of 28.9 GB',
      text: 'The server has enough room to store new data.',
      peak: null,
    });
  });

  it('names the worst moment when it was worse than now', () => {
    const load = answer({
      points: [point('08:48', { opening: 25, failed: 3 }), point('09:06')],
    });
    expect(summary(load, 'opening').peak).toBe('Critical at 10:48: 25 s.');
    const week = answer(
      {
        bucketMinutes: 60,
        points: [
          { ...FIGURES, at: '2026-12-21T15:00:00Z', processor: 94 },
          point('09:00'),
        ],
      },
      'week',
    );
    expect(summary(week, 'processor').peak).toBe(
      'Critical on Mon 21 between 17:00 and 18:00: 94%.',
    );
  });

  it('explains why the connections are not known during an outage', () => {
    const load = recently(point('09:05'), point('09:06', OUTAGE));
    const result = summary(load, 'connections');
    expect(result.level).toBe('unknown');
    expect(result.value).toBeNull();
    expect(result.text).toContain('We could not connect to the database');
  });

  it('has no level without a usual peak or a size', () => {
    const load = answer({
      limits: { ...ANSWER.limits, requests: null, swap: null },
      sizes: { ...ANSWER.sizes, swap: null as unknown as number },
    });
    expect(summary(load, 'requests')).toMatchObject({
      level: 'none',
      value: '121',
      text: 'We can say what is usual after three full days of measurements.',
    });
    expect(summary(load, 'swap')).toMatchObject({ level: 'none', size: null });
    expect(now(load).level).toBe('fine');
  });
});

describe('outages and days', () => {
  const outage = {
    at: at('08:48'),
    minutes: 1,
    ongoing: false,
    openingSeconds: 15.02,
    failed: 7,
    errors: 3,
    causes: [],
  };

  it('describes one outage', () => {
    expect(describeOutage(outage, answer())).toEqual({
      when: '10:48',
      text: 'Getting a connection took up to 15 s, and 7 connections and 3 requests failed.',
    });
    expect(
      describeOutage({ ...outage, failed: 1, errors: 0, minutes: 3 }, answer()),
    ).toEqual({
      when: '10:48 to 10:50',
      text: 'Getting a connection took up to 15 s, and 1 connection failed.',
    });
    expect(describeOutage({ ...outage, ongoing: true }, answer()).when).toBe(
      'Since 10:48',
    );
    expect(
      describeOutage({ ...outage, at: '2026-12-23T15:22:00Z' }, answer()).when,
    ).toBe('Wed 23 17:22');
  });

  const day = {
    at: ANSWER.now,
    outages: 0,
    measuredMinutes: 1440,
    missingMinutes: 0,
  };
  it.each([
    [{}, true, 'No outage'],
    [{ missingMinutes: 4 }, true, 'No outage'],
    [{ missingMinutes: 12 }, true, '12 min not measured'],
    [{ missingMinutes: 300 }, true, '5 h not measured'],
    [{ measuredMinutes: 0, missingMinutes: 1440 }, true, 'Not measured'],
    [{ outages: 1, missingMinutes: 300 }, true, '1 outage'],
    [{ outages: 2 }, false, '2 outages'],
    [{}, false, 'Not known'],
  ])('describes the day %o', (changes, historyAvailable, text) => {
    expect(describeDay({ ...day, ...changes }, historyAvailable).text).toBe(
      text,
    );
  });
});

describe('charts', () => {
  it('uses round steps from 0', () => {
    expect(axisTicks(150)).toEqual([0, 50, 100, 150]);
    expect(axisTicks(100)).toEqual([0, 25, 50, 75, 100]);
    expect(axisTicks(4096)).toEqual([0, 2000, 4000, 6000]);
    expect(axisTicks(0)).toEqual([0, 1]);
  });

  it('puts the days at midnight in Malawi', () => {
    const from = Date.parse('2026-12-17T22:00:00Z');
    expect(timeTicks('week', from, Date.parse(ANSWER.now))[0]).toBe(from);
  });

  it('tells a gap, an outage and lost figures apart', () => {
    const load = answer({
      from: at('08:46'),
      historyAvailable: false,
      points: [
        point('08:48', OUTAGE),
        { ...EMPTY, at: at('08:49') },
        { ...EMPTY, at: at('08:50') },
        point('08:51'),
      ],
    });
    const minutes = (area: { from: number; to: number; reason: string }) => [
      new Date(area.from).toISOString().slice(11, 16),
      new Date(area.to).toISOString().slice(11, 16),
      area.reason,
    ];
    expect(emptyAreas('connections', load).map(minutes)).toEqual([
      ['08:46', '08:48', 'lost'],
      ['08:48', '08:49', 'outage'],
      ['08:49', '08:51', 'gap'],
    ]);
    expect(emptyAreas('memory', load).map(minutes)).toEqual([
      ['08:46', '08:48', 'lost'],
      ['08:49', '08:51', 'gap'],
    ]);
  });
});

it('is a tab of System Configs that every administrator sees', () => {
  expect(PAGE_SOURCE).toContain(
    "...(offersServerLoad\n      ? [{ value: 'server_load' as const, label: 'Server Load' }]",
  );
  expect(PAGE_SOURCE).toContain(
    "{activeTab === 'server_load' && <ServerLoadSection />}",
  );
});

describe('review of 24 December: causes and levels (contract version 2)', () => {
  const failing = (
    causes: unknown,
    figures: object = {},
    outage: object = {},
    changes: object = {},
  ) => {
    const minute = point('09:06', {
      failed: 1,
      connections: null,
      opening: 0.13,
      ...figures,
    });
    return normalizeServerLoad(
      {
        ...ANSWER,
        recent: [point('09:05'), minute],
        points: [point('09:05'), minute],
        outages: [
          {
            at: at('09:06'),
            minutes: 1,
            ongoing: true,
            openingSeconds: 0.13,
            failed: 1,
            errors: 0,
            causes,
            ...outage,
          },
        ],
        outageCount: 1,
        currentCauses: causes,
        ...changes,
      },
      'hour',
    );
  };
  const opening = (load: ServerLoad) =>
    summarizeMetric('opening', load, load, known);
  const connections = (load: ServerLoad) =>
    summarizeMetric('connections', load, load, known);

  describe('the line at the top', () => {
    it.each([
      [
        'full',
        ['full'],
        { connections: 50 },
        'It answers, but all 50 database connections are taken.',
      ],
      [
        'full, but some became free in that minute',
        ['full'],
        { connections: 17, failed: 3 },
        'It answers, but 3 database connections failed: all database connections were taken.',
      ],
      [
        'timeout',
        ['timeout'],
        { opening: 15.02 },
        'No. The database did not answer in time.',
      ],
      [
        'timeout, but the database answered our test',
        ['timeout'],
        { opening: 15.02, connections: 20 },
        'It answers, but 1 database connection failed: the database did not answer in time.',
      ],
      ['refused', ['refused'], {}, 'No. The database refused connections.'],
      [
        'pool',
        ['pool'],
        { connections: 20 },
        'It answers, but 1 database connection failed: all connections of our API or worker were in use.',
      ],
      [
        'more than one cause',
        ['timeout', 'refused'],
        {},
        'No. The database did not answer in time, and it refused connections.',
      ],
      [
        'pool as the result of another cause',
        ['full', 'pool'],
        { connections: 50 },
        'It answers, but all 50 database connections are taken.',
      ],
      ['an empty list', [], {}, 'No. We could not connect to the database.'],
      [
        'a new cause',
        ['moon'],
        {},
        'No. We could not connect to the database.',
      ],
      [
        'a new cause beside a known one',
        ['moon', 'refused'],
        {},
        'No. The database refused connections.',
      ],
      ['version 1', undefined, {}, 'No. We could not connect to the database.'],
      [
        'a broken list',
        'full',
        {},
        'No. We could not connect to the database.',
      ],
      [
        'an empty list, but the database answered our test',
        [],
        { connections: 20 },
        'It answers, but 1 database connection failed.',
      ],
    ])('names %s', (_name, causes, figures, text) => {
      expect(now(failing(causes, figures))).toEqual({
        level: 'critical',
        text,
      });
    });

    it('names no number of places that we do not know', () => {
      const load = failing(
        ['full'],
        {},
        {},
        {
          sizes: { ...ANSWER.sizes, connections: null },
        },
      );
      expect(now(load).text).toBe(
        'It answers, but all database connections are taken.',
      );
    });

    it('says that the apps show errors only when we counted some', () => {
      expect(now(failing(['timeout'], { opening: 15, errors: 3 })).text).toBe(
        'No. The database did not answer in time, and the apps show errors.',
      );
      for (const errors of [0, null])
        expect(now(failing(['timeout'], { errors })).text).not.toContain(
          'apps',
        );
    });

    it('still says that other figures are critical', () => {
      expect(now(failing(['full'], { connections: 50, memory: 40 })).text).toBe(
        'It answers, but all 50 database connections are taken, and memory is almost full: 40 MB of 841 MB is available.',
      );
    });

    it('names the cause of an outage that is over', () => {
      const load = normalizeServerLoad(
        {
          ...ANSWER,
          recent: [
            point('09:04', { failed: 2, connections: 50, opening: 0.13 }),
            point('09:06'),
          ],
          outages: [
            {
              at: at('09:04'),
              minutes: 1,
              ongoing: false,
              openingSeconds: 0.13,
              failed: 2,
              errors: 0,
              causes: ['full'],
            },
          ],
          currentCauses: [],
        },
        'hour',
      );
      const { text } = now(load);
      expect(text).toContain(
        '2 database connections failed: all database connections were taken (at 11:04)',
      );
      expect(text).toContain(
        'Database connections failed once in the last hour',
      );
      expect(text).not.toContain('in time');
    });
  });

  describe('the charts of the database', () => {
    it.each([
      [
        ['full'],
        { connections: 50 },
        'All database connections were taken, so 1 connection failed.',
      ],
      [
        ['refused'],
        {},
        'The database refused connections, so 1 connection failed.',
      ],
      [
        ['timeout'],
        { opening: 15 },
        'The database did not answer in time, so 1 connection failed.',
      ],
      [
        ['pool'],
        { connections: 20, failed: 4 },
        'All connections of our API or worker were in use, so 4 connections failed.',
      ],
      [[], {}, '1 connection failed.'],
      [undefined, {}, '1 connection failed.'],
    ])('opening time with %j', (causes, figures, text) => {
      const result = opening(failing(causes, figures));
      expect(result.level).toBe('critical');
      expect(result.text).toBe(text);
    });

    it('adds the errors of the apps only when we counted some', () => {
      expect(opening(failing(['refused'], { errors: 2 })).text).toBe(
        'The database refused connections, so 1 connection failed. The apps show errors.',
      );
      const slow = recently(point('09:06', { opening: 4 }));
      expect(opening(slow).text).not.toContain('error');
      expect(now(slow).text).toBe(
        'It answers, but getting a database connection took very long: 4 s.',
      );
    });

    it('says why connections could not be counted', () => {
      expect(connections(failing(['full'], { connections: 50 })).text).toBe(
        'All 50 database connections are taken, so new work is refused.',
      );
      expect(connections(failing(['refused'])).text).toBe(
        'The database refused connections, so we could not count the connections in use.',
      );
      expect(connections(failing([])).text).toBe(
        'We could not connect to the database, so we could not count the connections in use.',
      );
    });

    it('does not call a quick refusal slow in the worst moment', () => {
      const past = point('08:30', {
        failed: 1,
        connections: null,
        opening: 0.13,
      });
      const load = answer({ points: [past, point('09:06')] });
      expect(opening(load).peak).toBe(
        'Critical at 10:30: 1 connection failed.',
      );
    });
  });

  it.each([
    [
      ['full'],
      0.13,
      0,
      'All database connections were taken. 2 connections failed.',
    ],
    [
      ['refused'],
      0.04,
      1,
      'The database refused connections. 2 connections and 1 request failed.',
    ],
    [
      ['timeout'],
      15.02,
      3,
      'The database did not answer in time. Getting a connection took up to 15 s, and 2 connections and 3 requests failed.',
    ],
    [
      ['pool'],
      15,
      0,
      'All connections of our API or worker were in use. Getting a connection took up to 15 s, and 2 connections failed.',
    ],
    [
      ['full', 'timeout'],
      15,
      0,
      'All database connections were taken, and the database did not answer in time. Getting a connection took up to 15 s, and 2 connections failed.',
    ],
    [[], 0.13, 0, '2 connections failed.'],
    [
      ['moon'],
      15,
      0,
      'Getting a connection took up to 15 s, and 2 connections failed.',
    ],
    [
      undefined,
      15,
      0,
      'Getting a connection took up to 15 s, and 2 connections failed.',
    ],
  ])('the list of outages with %j', (causes, openingSeconds, errors, text) => {
    const load = failing(causes, {}, { openingSeconds, errors, failed: 2 });
    expect(describeOutage(load.outages[0], load).text).toBe(text);
  });

  it('does not say "Fine" after a failed refresh', () => {
    const load = answer();
    const fetchedAt = 1_000_000;
    const freshness = serverLoadFreshness(load, {
      fetchedAt,
      browserNow: fetchedAt + 1000,
      failed: true,
    });
    expect(freshness.state).toBe('late');
    expect(describeServerNow(load, freshness).level).toBe('unknown');
    expect(summarizeMetric('memory', load, load, freshness).level).toBe(
      'unknown',
    );
  });

  it('knows a server without swap', () => {
    const swap = (size: number | null, limit: unknown) => {
      const load = answer({
        sizes: { ...ANSWER.sizes, swap: size } as typeof ANSWER.sizes,
        limits: { ...ANSWER.limits, swap: limit },
        recent: [point('09:06', { swap: 0 })],
      });
      return summarizeMetric('swap', load, load, known);
    };
    for (const limit of [
      null,
      { worse: 'high', high: null, critical: null },
      { worse: 'high', high: 0, critical: 0 },
    ])
      expect(swap(0, limit)).toMatchObject({
        level: 'none',
        size: null,
        text: 'This server has no swap.',
      });
    expect(swap(null, null)).toMatchObject({
      level: 'none',
      text: 'We do not know the full size, so we cannot say if this is fine.',
    });
  });

  it('has one sentence that fits the level and the last minute', () => {
    const text = (
      metric: 'errors' | 'opening' | 'memory',
      bad: object,
      last: object = {},
    ) => {
      const load = recently(point('09:04', bad), point('09:06', last));
      const result = summarizeMetric(metric, load, load, known);
      expect(result.level).toBe('critical');
      expect(result.peak).toBeNull();
      return result.text;
    };
    expect(text('errors', { errors: 6 })).toBe(
      'No request failed in the last minute, but 6 requests failed at 11:04.',
    );
    expect(text('errors', { errors: 6 }, { errors: 1 })).toBe(
      '1 request failed in the last minute, but 6 requests failed at 11:04.',
    );
    expect(text('opening', { failed: 7, opening: 0.13 })).toBe(
      'Getting a connection took up to 0.05 s in the last minute, but 7 connections failed at 11:04.',
    );
    expect(text('memory', { memory: 55 })).toBe(
      'Fine in the last minute, but critical at 11:04: 55 MB.',
    );
  });

  it('takes the levels of memory from the API', () => {
    const load = answer({
      sizes: { ...ANSWER.sizes, memory: 3900 },
      limits: {
        ...ANSWER.limits,
        memory: { worse: 'low', high: 390, critical: 195 },
      },
      recent: [point('09:06', { memory: 182 })],
    });
    expect(summarizeMetric('memory', load, load, known).level).toBe('critical');
    expect(now(load).text).toContain('182 MB of 3,900 MB');
  });

  it('has no level for memory in its own code', () => {
    for (const source of [TEXT_SOURCE, SECTION_SOURCE])
      expect(source).not.toMatch(/\b(80|150|195|390)\b(?!%)/);
  });
});

describe('review of 24 December: the page says only what the figures prove', () => {
  const minuteOf = (figures: object, causes: string[] = []) =>
    answer({
      recent: [point('09:05'), point('09:06', figures)],
      points: [point('09:05'), point('09:06', figures)],
      currentCauses: causes,
    } as Partial<typeof ANSWER>);
  const text = (
    metric: Parameters<typeof summarizeMetric>[0],
    load: ServerLoad,
  ) => summarizeMetric(metric, load, load, known).text;

  // The time holds the wait for a free connection of our own API too.
  it.each([
    [
      1,
      'It answers, but getting a database connection took long: 1 s.',
      'Getting a database connection took long, so the apps can feel slower.',
    ],
    [
      3.86,
      'It answers, but getting a database connection took very long: 4 s.',
      'Getting a database connection took very long, so people may have to wait.',
    ],
  ])('does not blame the database for %d s', (opening, top, chart) => {
    const load = recently(point('09:06', { opening }));
    expect(now(load).text).toBe(top);
    expect(text('opening', load)).toBe(chart);
  });

  const away = { failed: 2, connections: null, opening: null, memory: null };

  it('says "Could not connect" only for the figures of the database', () => {
    const load = minuteOf({ ...away, phones: null });
    const [, minute] = load.points;
    for (const metric of ['connections', 'opening'] as const) {
      expect(emptyReason(metric, minute)).toBe('outage');
      expect(lastOf(emptyAreas(metric, load))?.reason).toBe('outage');
    }
    for (const metric of ['memory', 'phones'] as const) {
      expect(emptyReason(metric, minute)).toBe('gap');
      expect(lastOf(emptyAreas(metric, load))?.reason).toBe('gap');
    }
    expect(SECTION_SOURCE).toContain('AREA_LABELS[emptyReason(metric, point)]');
  });

  it('does not say that 5 minutes are missing when only the last one is', () => {
    expect(text('memory', minuteOf(away))).toBe(
      'We did not measure this in the last minute.',
    );
    expect(text('memory', recently(point('09:06', { memory: null })))).toBe(
      'We could not measure this in the last 5 minutes.',
    );
  });

  it.each([
    [
      ['full', 'timeout'],
      { connections: 50 },
      'No. All 50 database connections were taken and the database did not answer in time.',
    ],
    [
      ['full', 'timeout', 'pool'],
      { connections: 50, errors: 3 },
      'No. All 50 database connections were taken and the database did not answer in time, and the apps show errors.',
    ],
    [
      ['full', 'refused'],
      { connections: 50 },
      'No. All 50 database connections were taken and the database refused connections.',
    ],
    [
      ['full', 'timeout'],
      { connections: 17 },
      'It answers, but 2 database connections failed: all database connections were taken, and the database did not answer in time.',
    ],
  ])('names both causes for %j', (causes, figures, line) => {
    const load = minuteOf({ failed: 2, opening: 10, ...figures }, causes);
    expect(now(load).text).toBe(line);
  });

  it('says nothing about now without a new answer', () => {
    const load = minuteOf({ failed: 2, connections: null }, ['full']);
    const late = { state: 'late', ageMinutes: 2 } as const;
    expect(summarizeMetric('connections', load, load, late).text).toBe(
      'We have no new figure.',
    );
  });
});

it('says only what each figure shows', () => {
  const sentences = (metric: ServerLoadMetric) =>
    SERVER_LOAD_METRICS[metric].sentence;
  expect(sentences('swap').fine).toBe(
    'Less than half of the reserve on the disk is in use.',
  );
  expect(sentences('swap').high).toContain('which can make answers slower.');
  expect(sentences('swap').critical).toBe(
    'The reserve for memory on the disk is almost full.',
  );
  expect(sentences('processor').critical).toBe(
    'The processor is almost fully busy, so people may have to wait.',
  );
  expect(sentences('requests').fine).toBe(
    'The apps ask for less than twice our usual peak.',
  );
  expect(sentences('phones').fine).toBe(
    'Less than twice as many phones as at our usual peak are connected.',
  );
  expect(sentences('slow')).toEqual({
    fine: 'Few answers took longer than 2 seconds.',
    high: 'Some answers took longer than 2 seconds.',
    critical: 'Many answers took longer than 2 seconds.',
  });
});

it('asks only a server that offers the figures', () => {
  expect(PAGE_SOURCE).toContain("useOfferedFeature('server_load')");
});
