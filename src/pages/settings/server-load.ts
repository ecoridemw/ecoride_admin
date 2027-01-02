// What the "Server Load" tab says about the figures of the API: levels, plain
// sentences and chart scales. Sizes, limits and usual peaks come from the API.
import type {
  ServerLoad,
  ServerLoadCause,
  ServerLoadDay,
  ServerLoadMetric,
  ServerLoadOutage,
  ServerLoadPoint,
  ServerLoadRange,
} from '../../types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** We ask once a minute. Older than this, a request failed or was not sent. */
const EXPECTED_AGE = 1.5 * MINUTE;

/** `none`: we know the figure but not its limit. `unknown`: we have no figure. */
export type ServerLoadLevel = 'none' | 'unknown' | 'fine' | 'high' | 'critical';
type JudgedLevel = 'fine' | 'high' | 'critical';

const RANK: Record<ServerLoadLevel, number> = {
  none: 0,
  unknown: 0,
  fine: 1,
  high: 2,
  critical: 3,
};

function formatTime(at: number, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Blantyre',
    ...options,
  }).format(at);
}
export const formatClock = (at: number) =>
  formatTime(at, { hour: '2-digit', minute: '2-digit' });
export const formatDay = (at: number) =>
  formatTime(at, { weekday: 'short', day: '2-digit' });
export const formatDate = (at: number) =>
  formatTime(at, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).replace(/\//g, '-');

export function lastOf<T>(
  items: readonly T[],
  matches: (item: T) => boolean = () => true,
): T | undefined {
  return [...items].reverse().find(matches);
}

const count = (value: number) => value.toLocaleString('en-GB');
const megabytes = (value: number) => `${count(Math.round(value))} MB`;
const gigabytes = (value: number) => `${(value / 1024).toFixed(1)} GB`;
const percent = (value: number) => `${count(value)}%`;
const seconds = (value: number) =>
  value >= 1 ? `${Math.round(value)} s` : `${value.toFixed(2)} s`;
const plural = (value: number, one: string, many: string) =>
  `${count(value)} ${value === 1 ? one : many}`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const inOneSentence = (parts: string[]) =>
  parts.length > 1
    ? `${parts.slice(0, -1).join(', ')}, and ${lastOf(parts)}`
    : (parts[0] ?? '');

export interface ServerLoadMetricView {
  title: string;
  /** Column name that fits the table. */
  short: string;
  chart: 'line' | 'bar';
  format: (value: number) => string;
  size?: 'memory' | 'swap' | 'disk' | 'connections';
  /** One step on the axis in the unit of the API, when it is not 1. */
  axisUnit?: number;
  /** Always in view on the axis, so that a calm chart looks calm. */
  top: (load: ServerLoad) => number;
  /** Beside the dashed line. */
  limit: (value: number) => string;
  sentence: Record<JudgedLevel, string>;
  /** Part of the line at the top: "It answers, but …". */
  cause: Record<
    'high' | 'critical',
    (value: string, load: ServerLoad) => string
  >;
}

const ofSize = (
  value: string,
  size: number | null,
  format: (v: number) => string,
) => (size === null ? value : `${value} of ${format(size)}`);

export const SERVER_LOAD_METRICS: Record<
  ServerLoadMetric,
  ServerLoadMetricView
> = {
  memory: {
    title: 'Memory available',
    short: 'Memory',
    chart: 'line',
    format: megabytes,
    size: 'memory',
    top: (load) => load.limits.memory?.high ?? 0,
    limit: (value) => `below ${megabytes(value)}`,
    sentence: {
      fine: 'The server has enough working space for busy moments.',
      high: 'Little working space is left, so a busy moment can slow us down.',
      critical:
        'Almost no working space is left, so a busy moment can stop the server.',
    },
    cause: {
      high: (value, load) =>
        `memory is getting full: ${ofSize(value, load.sizes.memory, megabytes)} is available`,
      critical: (value, load) =>
        `memory is almost full: ${ofSize(value, load.sizes.memory, megabytes)} is available`,
    },
  },
  swap: {
    title: 'Swap in use',
    short: 'Swap',
    chart: 'line',
    format: megabytes,
    size: 'swap',
    top: (load) => load.sizes.swap ?? 0,
    limit: (value) => `from ${megabytes(value)}`,
    sentence: {
      fine: 'Less than half of the reserve on the disk is in use.',
      high: 'The server uses the slow disk in place of memory, which can make answers slower.',
      critical: 'The reserve for memory on the disk is almost full.',
    },
    cause: {
      high: () => 'the server uses the slow disk in place of memory',
      critical: () => 'the reserve for memory on the disk is almost full',
    },
  },
  disk: {
    title: 'Free disk space',
    short: 'Disk',
    chart: 'line',
    format: gigabytes,
    size: 'disk',
    axisUnit: 1024,
    top: (load) => load.limits.disk?.high ?? 0,
    limit: (value) => `below ${gigabytes(value)}`,
    sentence: {
      fine: 'The server has enough room to store new data.',
      high: 'The disk is filling up, so we should make room soon.',
      critical: 'The disk is almost full, and a full disk stops the server.',
    },
    cause: {
      high: (value) => `the disk is filling up: ${value} is free`,
      critical: (value) => `the disk is almost full: ${value} is free`,
    },
  },
  processor: {
    title: 'Processor load',
    short: 'Processor',
    chart: 'line',
    format: percent,
    top: () => 100,
    limit: (value) => `from ${percent(value)}`,
    sentence: {
      fine: 'The server has time left for more work.',
      high: 'The server is busy, and answers can take a little longer.',
      critical:
        'The processor is almost fully busy, so people may have to wait.',
    },
    cause: {
      high: (value) => `the processor is busy: ${value}`,
      critical: (value) => `the processor is almost fully busy: ${value}`,
    },
  },
  connections: {
    title: 'Database connections in use',
    short: 'Database',
    chart: 'line',
    format: count,
    size: 'connections',
    top: (load) => load.sizes.connections ?? 0,
    limit: (value) => `from ${count(value)}`,
    sentence: {
      fine: 'The database has room for more work at the same time.',
      high: 'Most places at the database are taken.',
      critical:
        'Nearly all places at the database are taken, so new work can be refused.',
    },
    cause: {
      high: (value, load) =>
        `most database connections are in use: ${ofSize(value, load.sizes.connections, count)}`,
      critical: (value, load) =>
        `nearly all database connections are in use: ${ofSize(value, load.sizes.connections, count)}`,
    },
  },
  opening: {
    title: 'Time to open a database connection',
    short: 'Opening',
    chart: 'line',
    format: seconds,
    top: () => 5,
    limit: (value) => `from ${count(value)} s`,
    sentence: {
      fine: 'The database answers at once.',
      // The time holds the wait for a free connection of our own API too.
      high: 'Getting a database connection took long, so the apps can feel slower.',
      critical:
        'Getting a database connection took very long, so people may have to wait.',
    },
    cause: {
      high: (value) => `getting a database connection took long: ${value}`,
      critical: (value) =>
        `getting a database connection took very long: ${value}`,
    },
  },
  requests: {
    title: 'Requests per minute',
    short: 'Requests',
    chart: 'line',
    format: count,
    top: (load) => load.usual.requests ?? 0,
    limit: (value) => `from ${count(value)}`,
    sentence: {
      fine: 'The apps ask for less than twice our usual peak.',
      high: 'The apps ask for at least twice our usual peak.',
      critical: 'The apps ask for at least four times our usual peak.',
    },
    cause: {
      high: () => 'the apps ask for at least twice our usual peak',
      critical: () => 'the apps ask for at least four times our usual peak',
    },
  },
  slow: {
    title: 'Slow answers per minute',
    short: 'Slow',
    chart: 'bar',
    format: count,
    top: () => 10,
    limit: (value) => `from ${count(value)}`,
    sentence: {
      fine: 'Few answers took longer than 2 seconds.',
      high: 'Some answers took longer than 2 seconds.',
      critical: 'Many answers took longer than 2 seconds.',
    },
    cause: {
      high: () => 'some answers take longer than 2 seconds',
      critical: () => 'many answers take longer than 2 seconds',
    },
  },
  errors: {
    title: 'Server errors per minute',
    short: 'Errors',
    chart: 'bar',
    format: count,
    top: () => 4,
    limit: (value) => `from ${count(value)}`,
    sentence: {
      fine: 'Our server answers without errors.',
      high: 'A request failed because of our server.',
      critical: 'Several requests failed because of our server.',
    },
    cause: {
      high: () => 'a request failed because of our server',
      critical: () => 'several requests failed because of our server',
    },
  },
  phones: {
    title: 'Phones with a live connection',
    short: 'Phones',
    chart: 'line',
    format: count,
    top: (load) => load.usual.phones ?? 0,
    limit: (value) => `from ${count(value)}`,
    sentence: {
      fine: 'Less than twice as many phones as at our usual peak are connected.',
      high: 'At least twice as many phones as at our usual peak follow rides live.',
      critical:
        'At least four times as many phones as at our usual peak follow rides live.',
    },
    cause: {
      high: () =>
        'at least twice as many phones as at our usual peak are connected',
      critical: () =>
        'at least four times as many phones as at our usual peak are connected',
    },
  },
};

const CAUSES: Record<ServerLoadCause, string> = {
  full: 'all database connections were taken',
  timeout: 'the database did not answer in time',
  refused: 'the database refused connections',
  pool: 'all connections of our API or worker were in use',
};

/** The causes in plain words, or `null` when we do not know them. */
function describeCauses(causes: ServerLoadCause[]): string | null {
  // `pool` is often only the result of another cause.
  const named = causes.filter(
    (cause) => cause !== 'pool' || causes.length === 1,
  );
  if (!named.length) return null;
  return inOneSentence(
    named.map((cause, index) =>
      cause === 'refused' && named[index - 1] === 'timeout'
        ? 'it refused connections'
        : CAUSES[cause],
    ),
  );
}

/** The order in which the line at the top names what is wrong. */
const CAUSE_ORDER: ServerLoadMetric[] = [
  'opening',
  'errors',
  'memory',
  'connections',
  'processor',
  'disk',
  'slow',
  'swap',
  'requests',
  'phones',
];
/** Without one of these figures, or its limit, we do not say that all is fine. */
const NEEDED: ServerLoadMetric[] = [
  'memory',
  'processor',
  'disk',
  'connections',
  'opening',
  'errors',
  'slow',
];

export function levelOfPoint(
  metric: ServerLoadMetric,
  point: ServerLoadPoint,
  load: ServerLoad,
): ServerLoadLevel {
  // A refused connection is an outage, however quickly the answer came.
  if (metric === 'opening' && (point.failed ?? 0) > 0) return 'critical';
  const value = point[metric];
  if (value === null) return 'unknown';
  if (metric === 'swap' && load.sizes.swap === 0) return 'none';
  const limit = load.limits[metric];
  if (!limit) return 'none';
  const reached = (from: number) =>
    limit.worse === 'low' ? value < from : value >= from;
  return reached(limit.critical)
    ? 'critical'
    : reached(limit.high)
      ? 'high'
      : 'fine';
}

/** The point with the worst level and, among those, the worst value. */
export function worstPoint(
  metric: ServerLoadMetric,
  points: ServerLoadPoint[],
  load: ServerLoad,
): ServerLoadPoint | null {
  const low = metric === 'memory' || metric === 'disk';
  return points.reduce<ServerLoadPoint | null>((worst, point) => {
    const level = RANK[levelOfPoint(metric, point, load)];
    const value = point[metric];
    if (value === null && level === 0) return worst;
    if (!worst) return point;
    const worstLevel = RANK[levelOfPoint(metric, worst, load)];
    if (level !== worstLevel) return level > worstLevel ? point : worst;
    const worstValue = worst[metric];
    if (value === null || worstValue === null)
      return value === null ? worst : point;
    return (low ? value < worstValue : value > worstValue) ? point : worst;
  }, null);
}

export type ServerLoadFreshness = {
  /** `late`: we have no new answer from the API. `stopped`: the API measures no more. */
  state: 'known' | 'late' | 'stopped';
  /** Whole minutes since the last measured minute. */
  ageMinutes: number;
};

/** Whether the figures still say something about now. */
export function serverLoadFreshness(
  load: ServerLoad,
  request: { fetchedAt: number; browserNow: number; failed: boolean },
): ServerLoadFreshness {
  const waited = Math.max(0, request.browserNow - request.fetchedAt);
  const measured = Date.parse(load.lastMeasuredAt ?? load.from);
  const age = Math.max(0, Date.parse(load.now) - measured) + waited;
  const ageMinutes = Math.floor(age / MINUTE);
  if (load.state !== 'measuring') return { state: 'stopped', ageMinutes };
  // After a failed request we do not know how our server is now.
  const late =
    request.failed ||
    (waited > EXPECTED_AGE && age > load.staleAfterMinutes * MINUTE);
  return { state: late ? 'late' : 'known', ageMinutes };
}

function recentPoints(load: ServerLoad): ServerLoadPoint[] {
  return load.state === 'measuring' ? load.recent : [];
}

function latestPoint(
  metric: ServerLoadMetric,
  points: ServerLoadPoint[],
): ServerLoadPoint | null {
  // While the database does not answer, an older figure says nothing about now.
  const measured = lastOf(points, (point) => point.failed !== null);
  if (measured && (measured.failed ?? 0) > 0 && measured[metric] === null)
    return null;
  return lastOf(points, (point) => point[metric] !== null) ?? null;
}

function recentLevel(
  metric: ServerLoadMetric,
  load: ServerLoad,
): ServerLoadLevel {
  const worst = worstPoint(metric, recentPoints(load), load);
  return worst ? levelOfPoint(metric, worst, load) : 'unknown';
}

function describePeak(
  metric: ServerLoadMetric,
  point: ServerLoadPoint,
  load: ServerLoad,
): string {
  const at = Date.parse(point.at);
  const when =
    load.range === 'hour'
      ? `at ${formatClock(at)}`
      : `${formatDate(at) === formatDate(Date.parse(load.now)) ? 'today' : `on ${formatDay(at)}`} between ${formatClock(at)} and ${formatClock(at + load.bucketMinutes * MINUTE)}`;
  return `${when}: ${describeValue(metric, point, load)}.`;
}

/** The last measured minute, when database connections failed in it. */
function failingPoint(load: ServerLoad): ServerLoadPoint | null {
  const newest = lastOf(recentPoints(load), (point) => point.failed !== null);
  return newest && (newest.failed ?? 0) > 0 ? newest : null;
}

/** The causes of one minute that is over: those of the outage it belongs to. */
function causesAt(point: ServerLoadPoint, load: ServerLoad): ServerLoadCause[] {
  const at = Date.parse(point.at);
  const outage = load.outages.find((entry) => {
    const start = Date.parse(entry.at);
    return at >= start && at < start + entry.minutes * MINUTE;
  });
  return outage?.causes ?? [];
}

/** The figure of one point. A quick refusal is a failure and not a time. */
function describeValue(
  metric: ServerLoadMetric,
  point: ServerLoadPoint,
  load: ServerLoad,
): string {
  const value = point[metric];
  const failed = point.failed ?? 0;
  const limit = load.limits[metric];
  if (metric === 'opening' && failed > 0) {
    const slow = value !== null && limit !== null && value >= limit.critical;
    if (!slow) return `${plural(failed, 'connection', 'connections')} failed`;
  }
  return value === null
    ? 'could not connect'
    : SERVER_LOAD_METRICS[metric].format(value);
}

export interface ServerLoadMetricSummary {
  level: ServerLoadLevel;
  value: string | null;
  size: string | null;
  text: string;
  /** The worst moment of the range, when it was worse than the last figure. */
  peak: string | null;
}

const LEVEL_LABELS: Record<JudgedLevel, string> = {
  fine: 'Fine',
  high: 'High',
  critical: 'Critical',
};
export const serverLoadLevelLabel = (level: ServerLoadLevel) =>
  level === 'unknown' || level === 'none' ? 'Not known' : LEVEL_LABELS[level];

function describeFailure(
  point: ServerLoadPoint,
  causes: ServerLoadCause[],
): string {
  const cause = describeCauses(causes);
  const failed = `${plural(point.failed ?? 0, 'connection', 'connections')} failed.`;
  const errors = (point.errors ?? 0) > 0 ? ' The apps show errors.' : '';
  return `${cause ? `${capital(cause)}, so ` : ''}${failed}${errors}`;
}

/** One sentence for a level of the last 5 minutes and a better last minute. */
function describeRecovery(
  metric: ServerLoadMetric,
  latest: ServerLoadPoint,
  latestLevel: ServerLoadLevel,
  load: ServerLoad,
): string {
  const worst = worstPoint(metric, recentPoints(load), load) ?? latest;
  const at = formatClock(Date.parse(worst.at));
  const last =
    latest.at === load.lastMeasuredAt
      ? 'in the last minute'
      : `at ${formatClock(Date.parse(latest.at))}`;
  if (metric === 'errors') {
    const requests = (value: number) =>
      value ? plural(value, 'request', 'requests') : 'No request';
    return `${requests(latest.errors ?? 0)} failed ${last}, but ${requests(worst.errors ?? 0)} failed at ${at}.`;
  }
  if (metric === 'opening' && (worst.failed ?? 0) > 0)
    return `Getting a connection took up to ${seconds(latest.opening ?? 0)} ${last}, but ${plural(worst.failed ?? 0, 'connection', 'connections')} failed at ${at}.`;
  const level = levelOfPoint(metric, worst, load);
  return `${serverLoadLevelLabel(latestLevel)} ${last}, but ${serverLoadLevelLabel(level).toLowerCase()} at ${at}: ${describeValue(metric, worst, load)}.`;
}

/** `load` holds the points of the range, `newest` the newest answer of any range. */
export function summarizeMetric(
  metric: ServerLoadMetric,
  load: ServerLoad,
  newest: ServerLoad,
  freshness: ServerLoadFreshness,
): ServerLoadMetricSummary {
  const view = SERVER_LOAD_METRICS[metric];
  const recent = recentPoints(newest);
  const latest = latestPoint(metric, recent);
  const latestLevel = latest ? levelOfPoint(metric, latest, newest) : 'unknown';
  const size = view.size ? newest.sizes[view.size] : null;
  const failing = failingPoint(newest);
  const level: ServerLoadLevel =
    freshness.state === 'known' && (latest || metric === 'opening')
      ? recentLevel(metric, newest)
      : 'unknown';

  const sentence = () => {
    if (freshness.state === 'stopped')
      return `Nothing was measured in the last ${newest.staleAfterMinutes} minutes.`;
    if (!latest) {
      if (freshness.state === 'late') return 'We have no new figure.';
      if (failing && metric === 'opening')
        return describeFailure(failing, newest.currentCauses);
      if (failing && metric === 'connections')
        return newest.currentCauses.includes('full')
          ? 'All database connections are taken, but we do not know how many there are.'
          : `${capital(describeCauses(newest.currentCauses) ?? 'we could not connect to the database')}, so we could not count the connections in use.`;
      return failing
        ? 'We did not measure this in the last minute.'
        : 'We could not measure this in the last 5 minutes.';
    }
    if (freshness.state === 'late')
      return `This figure is old, from ${formatClock(Date.parse(latest.at))}.`;
    if (metric === 'swap' && size === 0) return 'This server has no swap.';
    if (metric === 'opening' && failing)
      return describeFailure(failing, newest.currentCauses);
    if (RANK[level] > RANK[latestLevel])
      return describeRecovery(metric, latest, latestLevel, newest);
    if (
      metric === 'connections' &&
      size !== null &&
      (latest.connections ?? 0) >= size
    )
      return `All ${count(size)} database connections are taken, so new work ${
        failing && newest.currentCauses.includes('full') ? 'is' : 'can be'
      } refused.`;
    if (latestLevel === 'none' || latestLevel === 'unknown')
      return view.size
        ? 'We do not know the full size, so we cannot say if this is fine.'
        : 'We can say what is usual after three full days of measurements.';
    return view.sentence[latestLevel];
  };

  const worst = worstPoint(metric, load.points, load);
  const worstLevel = worst ? levelOfPoint(metric, worst, load) : 'unknown';
  return {
    level,
    value: latest ? view.format(latest[metric] as number) : null,
    size: latest && size ? `of ${view.format(size)}` : null,
    text: sentence(),
    peak:
      worst &&
      (worstLevel === 'high' || worstLevel === 'critical') &&
      RANK[worstLevel] > RANK[level]
        ? `${LEVEL_LABELS[worstLevel]} ${describePeak(metric, worst, load)}`
        : null,
  };
}

function describeRecentOutages(load: ServerLoad): string {
  const now = Date.parse(load.now);
  const past = load.outages.filter(
    (outage) => !outage.ongoing && now - Date.parse(outage.at) <= HOUR + MINUTE,
  );
  if (!past.length) return '';
  const clocks = past.map((outage) => formatClock(Date.parse(outage.at)));
  const times =
    past.length === 1
      ? 'once'
      : past.length === 2
        ? 'twice'
        : `${past.length} times`;
  const at =
    past.length > 3
      ? `last at ${lastOf(clocks)}`
      : `at ${clocks.length > 1 ? `${clocks.slice(0, -1).join(', ')} and ` : ''}${lastOf(clocks)}`;
  return ` Database connections failed ${times} in the last hour, ${at}.`;
}

/** Part of the line at the top about one figure that is high or critical. */
function describeCause(
  metric: ServerLoadMetric,
  level: 'high' | 'critical',
  point: ServerLoadPoint,
  load: ServerLoad,
): string {
  const failed = point.failed ?? 0;
  if (metric === 'opening' && failed > 0)
    return describeFailedConnections(failed, causesAt(point, load));
  const { connections } = load.sizes;
  if (
    metric === 'connections' &&
    connections !== null &&
    (point.connections ?? 0) >= connections
  )
    return `all ${count(connections)} database connections are taken`;
  return SERVER_LOAD_METRICS[metric].cause[level](
    describeValue(metric, point, load),
    load,
  );
}

function describeFailedConnections(
  failed: number,
  causes: ServerLoadCause[],
): string {
  const cause = describeCauses(causes);
  return `${plural(failed, 'database connection', 'database connections')} failed${cause ? `: ${cause}` : ''}`;
}

/** `answers` is false when we do not know that the database still answers. */
function describeDatabaseNow(
  point: ServerLoadPoint,
  load: ServerLoad,
): { answers: boolean; text: string } {
  const causes = load.currentCauses;
  const size = load.sizes.connections;
  const { connections } = point;
  if (
    causes.includes('full') &&
    (connections === null || size === null || connections >= size)
  ) {
    const all = `all ${size === null ? '' : `${count(size)} `}database connections`;
    // With a second cause we do not know that the database still answers.
    const others = describeCauses(
      causes.filter((cause) => cause === 'timeout' || cause === 'refused'),
    );
    return others
      ? { answers: false, text: `${all} were taken and ${others}` }
      : { answers: true, text: `${all} are taken` };
  }
  if (connections === null && causes[0] !== 'pool')
    return {
      answers: false,
      text: describeCauses(causes) ?? 'we could not connect to the database',
    };
  return {
    answers: true,
    text: describeFailedConnections(point.failed ?? 0, causes),
  };
}

/** The line that answers "Is our server all right now?". */
export function describeServerNow(
  load: ServerLoad,
  freshness: ServerLoadFreshness,
): { level: ServerLoadLevel; text: string } {
  const last = load.lastMeasuredAt
    ? formatClock(Date.parse(load.lastMeasuredAt))
    : null;
  if (freshness.state === 'stopped')
    return {
      level: 'unknown',
      text: last
        ? `We cannot say. The last measurement is from ${last}, so our server or the measuring may have stopped.`
        : 'We cannot say. We have no measurement.',
    };
  if (freshness.state === 'late')
    return {
      level: 'unknown',
      text: `We cannot say. We could not load figures newer than ${last}, so our server may be down.`,
    };

  const outages = describeRecentOutages(load);
  const recent = recentPoints(load);
  const failing = failingPoint(load);
  const levels = CAUSE_ORDER.map((metric) => ({
    metric,
    level: recentLevel(metric, load),
  }));
  const level = levels.reduce<ServerLoadLevel>(
    (worst, entry) => (RANK[entry.level] > RANK[worst] ? entry.level : worst),
    'unknown',
  );
  if (level === 'high' || level === 'critical') {
    const database = failing ? describeDatabaseNow(failing, load) : null;
    const errorsNow = (failing?.errors ?? 0) > 0;
    const causes = levels
      .filter((entry) => entry.level === level)
      .filter(
        ({ metric }) =>
          !database ||
          !(
            metric === 'opening' ||
            (metric === 'errors' && errorsNow) ||
            (metric === 'connections' && load.currentCauses.includes('full'))
          ),
      )
      .map(({ metric }) => {
        const latest = latestPoint(metric, recent);
        const isNow = latest && levelOfPoint(metric, latest, load) === level;
        const point = isNow ? latest : worstPoint(metric, recent, load);
        const text = point
          ? describeCause(metric, level, point, load)
          : SERVER_LOAD_METRICS[metric].title.toLowerCase();
        return isNow || !point
          ? text
          : `${text} (at ${formatClock(Date.parse(point.at))})`;
      });
    if (errorsNow) causes.unshift('the apps show errors');
    if (database) causes.unshift(database.text);
    const more = causes.length - 2;
    const named = causes.slice(0, 2).join(', and ');
    return {
      level,
      text: `${database?.answers === false ? `No. ${capital(named)}` : `It answers, but ${named}`}.${
        more > 0
          ? ` ${plural(more, 'more figure is', 'more figures are')} ${level}.`
          : ''
      }${outages}`,
    };
  }

  const neededWith = (wanted: ServerLoadLevel) =>
    NEEDED.filter((metric) =>
      levels.some((entry) => entry.metric === metric && entry.level === wanted),
    )
      .map((metric) => SERVER_LOAD_METRICS[metric].title.toLowerCase())
      .join(', ');
  const unmeasured = neededWith('unknown');
  const unjudged = neededWith('none');
  if (unmeasured || unjudged)
    return {
      level: 'unknown',
      text: `We cannot say.${unmeasured ? ` We could not measure: ${unmeasured}.` : ''}${
        unjudged ? ` We do not know the limit for: ${unjudged}.` : ''
      }${outages}`,
    };
  return {
    level: 'fine',
    text: `Yes. Our server and database have enough room, and few answers are slow.${outages}`,
  };
}

export function describeOutage(
  outage: ServerLoadOutage,
  load: ServerLoad,
): { when: string; text: string } {
  const at = Date.parse(outage.at);
  const day =
    formatDate(at) === formatDate(Date.parse(load.now))
      ? ''
      : `${formatDay(at)} `;
  const end = outage.minutes > 1 ? at + (outage.minutes - 1) * MINUTE : null;
  const when = outage.ongoing
    ? `${day}Since ${formatClock(at)}`
    : `${day}${formatClock(at)}${end ? ` to ${formatClock(end)}` : ''}`;
  const failures = [
    outage.failed ? plural(outage.failed, 'connection', 'connections') : null,
    outage.errors ? plural(outage.errors, 'request', 'requests') : null,
  ].filter(Boolean);
  const failed = failures.length
    ? `${failures.join(' and ')} failed.`
    : 'A connection could not be opened.';
  const cause = describeCauses(outage.causes);
  const limit = load.limits.opening;
  // A quick refusal says nothing about the time.
  const slow =
    outage.openingSeconds !== null &&
    (!limit || outage.openingSeconds >= limit.critical);
  const opening = slow
    ? `Getting a connection took up to ${seconds(outage.openingSeconds as number)}, and `
    : '';
  const what = failures.length || !opening ? failed : failed.replace(/^A/, 'a');
  return {
    when,
    text: `${cause ? `${capital(cause)}. ` : ''}${opening}${what}`,
  };
}

/** Restarts of the API leave short gaps. We name a gap from 5 minutes on. */
const NAMED_GAP_MINUTES = 5;

export function describeDay(
  day: ServerLoadDay,
  historyAvailable: boolean,
): { tone: 'danger' | 'success' | 'neutral'; text: string } {
  if (day.outages > 0)
    return { tone: 'danger', text: plural(day.outages, 'outage', 'outages') };
  if (!historyAvailable) return { tone: 'neutral', text: 'Not known' };
  if (day.measuredMinutes === 0)
    return { tone: 'neutral', text: 'Not measured' };
  if (day.missingMinutes >= NAMED_GAP_MINUTES)
    return {
      tone: 'neutral',
      text:
        day.missingMinutes >= 60
          ? `${Math.floor(day.missingMinutes / 60)} h not measured`
          : `${day.missingMinutes} min not measured`,
    };
  return { tone: 'success', text: 'No outage' };
}

/** Round steps from 0 to a value that is not below `highest`, at most four. */
export function axisTicks(highest: number): number[] {
  const wanted = Math.max(highest, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(wanted));
  const step = Math.max(
    1,
    [1, 2, 2.5, 5, 10]
      .map((size) => size * power)
      .find((size) => size >= wanted && Number.isInteger(size)) ?? 1,
  );
  return Array.from(
    { length: Math.ceil(Math.max(highest, 1) / step) + 1 },
    (_, index) => index * step,
  );
}

/** Full quarters of an hour, quarters of a day, or days in Malawi. */
export function timeTicks(
  range: ServerLoadRange,
  from: number,
  to: number,
): number[] {
  const step = { hour: 15 * MINUTE, day: 6 * HOUR, week: 24 * HOUR }[range];
  const offset = 2 * HOUR; // Malawi is always two hours before UTC.
  const ticks: number[] = [];
  for (
    let at = Math.ceil((from + offset) / step) * step - offset;
    at <= to;
    at += step
  )
    ticks.push(at);
  return ticks;
}

export interface ServerLoadArea {
  from: number;
  to: number;
  /** `outage`: we could not connect to the database. `lost`: our store does not answer. */
  reason: 'gap' | 'outage' | 'lost';
}

/** Failed connections explain only the missing figures of the database. */
export function emptyReason(
  metric: ServerLoadMetric,
  point: ServerLoadPoint,
): 'gap' | 'outage' {
  const ofDatabase = metric === 'connections' || metric === 'opening';
  return ofDatabase && (point.failed ?? 0) > 0 ? 'outage' : 'gap';
}

/** The parts of a chart without a figure, joined when they touch. */
export function emptyAreas(
  metric: ServerLoadMetric,
  load: ServerLoad,
): ServerLoadArea[] {
  const step = load.bucketMinutes * MINUTE;
  const areas: ServerLoadArea[] = [];
  const start = Date.parse(load.from);
  const first = load.points.length ? Date.parse(load.points[0].at) : start;
  if (first > start)
    areas.push({
      from: start,
      to: first,
      reason: load.historyAvailable ? 'gap' : 'lost',
    });
  for (const point of load.points) {
    if (point[metric] !== null) continue;
    const from = Date.parse(point.at);
    const reason = emptyReason(metric, point);
    const last = lastOf(areas);
    if (last && last.to === from && last.reason === reason)
      last.to = from + step;
    else areas.push({ from, to: from + step, reason });
  }
  return areas;
}
