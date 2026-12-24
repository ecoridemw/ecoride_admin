import { afterEach, describe, expect, it, vi } from 'vitest';
import api, { getServerLoad, normalizeServerLoad } from '../../api';
import type { ServerLoad, ServerLoadRange } from '../../types';
import {
  axisTicks,
  describeDay,
  describeOutage,
  describeServerNow,
  emptyAreas,
  levelOfPoint,
  serverLoadFreshness,
  summarizeMetric,
  timeTicks,
  worstPoint,
} from './server-load';
import PAGE_SOURCE from './system-configs-page.tsx?raw';

// The examples of contract version 1 (ecoridemw/ecoride#760).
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

  it.each([null, '<!doctype html>', {}, { ...ANSWER, state: 'ok' }, { ...ANSWER, points: null }])(
    'refuses an answer that is not a server load',
    (raw) => {
      expect(() => normalizeServerLoad(raw, 'hour')).toThrow();
    },
  );

  it.each([null, { worse: 'high', high: null, critical: null }])(
    'knows no limit when the API sends none',
    (limit) => {
      const load = answer({ limits: { ...ANSWER.limits, requests: limit } });
      expect(load.limits.requests).toBeNull();
    },
  );
});

describe('levels', () => {
  const levelAt = (figures: object, metric: Parameters<typeof levelOfPoint>[0]) => {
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
      text: 'Yes. Our server and database have enough room, and everything answers quickly.',
    });
  });

  it('names the outages of the last hour', () => {
    const outage = { minutes: 1, ongoing: false, openingSeconds: 15.02, failed: 7, errors: 3 };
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
      text: 'It answers, but memory is almost full: 75 MB of 841 MB is available. The database failed twice in the last hour, at 10:48 and 10:51.',
    });
  });

  it('says no while the database refuses connections', () => {
    const result = now(recently(point('09:05'), point('09:06', OUTAGE)));
    expect(result.level).toBe('critical');
    expect(result.text).toMatch(/^No\. The database refuses connections/);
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
      'It answers, but memory is almost full: 60 MB of 841 MB is available, and the processor has too much work: 95%. 2 more figures are critical.',
    );
  });

  it.each(['memory', 'processor', 'disk', 'connections', 'opening', 'errors'])(
    'does not say fine when we could not measure %s',
    (metric) => {
      const result = now(recently(point('09:06', { [metric]: null })));
      expect(result.level).toBe('unknown');
      expect(result.text).toMatch(/^We cannot say/);
    },
  );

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
  it('keeps the levels for a short while after a failed request', () => {
    expect(age(60, true)).toEqual({ state: 'known', ageMinutes: 2 });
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
  const summary = (load: ServerLoad, metric: Parameters<typeof summarizeMetric>[0]) =>
    summarizeMetric(metric, load, load, known);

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
    expect(result.text).toContain('The database did not answer');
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
  const browser = Date.parse(ANSWER.now);
  const outage = {
    at: at('08:48'),
    minutes: 1,
    ongoing: false,
    openingSeconds: 15.02,
    failed: 7,
    errors: 3,
  };

  it('describes one outage', () => {
    expect(describeOutage(outage, browser)).toEqual({
      when: '10:48',
      text: 'The database took up to 15 s to open a connection, and 7 connections and 3 requests failed.',
    });
    expect(
      describeOutage({ ...outage, failed: 1, errors: 0, minutes: 3 }, browser),
    ).toEqual({
      when: '10:48 to 10:50',
      text: 'The database took up to 15 s to open a connection, and 1 connection failed.',
    });
    expect(describeOutage({ ...outage, ongoing: true }, browser).when).toBe('Since 10:48');
    expect(
      describeOutage({ ...outage, at: '2026-12-23T15:22:00Z' }, browser).when,
    ).toBe('Wed 23 17:22');
  });

  const day = { at: ANSWER.now, outages: 0, measuredMinutes: 1440, missingMinutes: 0 };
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
    expect(describeDay({ ...day, ...changes }, historyAvailable).text).toBe(text);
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
  expect(PAGE_SOURCE).toContain("{ value: 'server_load', label: 'Server Load' }");
  expect(PAGE_SOURCE).toContain("{activeTab === 'server_load' && <ServerLoadSection />}");
});
