import { useEffect, useState } from 'react';

const MALAWI_TIME_ZONE = 'Africa/Blantyre';

const twentyFourHourFormat = new Intl.DateTimeFormat(
  'en-US',
  {
    timeZone: MALAWI_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  },
);

const twelveHourFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: MALAWI_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

/**
 * Live Malawi (Africa/Blantyre) clock, HH:MM:SS. Selecting it switches
 * between the 24-hour and 12-hour formats.
 */
export function MalawiClock() {
  const [now, setNow] = useState(() => new Date());
  const [twelveHour, setTwelveHour] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(
      () => setNow(new Date()),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);

  const time = (
    twelveHour ? twelveHourFormat : twentyFourHourFormat
  ).format(now);
  const nextFormat = twelveHour ? '24-hour' : '12-hour';

  return (
    <button
      type="button"
      title={`Switch to ${nextFormat} clock`}
      onClick={() => setTwelveHour((current) => !current)}
      className="text-left sm:text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
    >
      <span className="block text-xs text-muted-foreground">
        Malawi time
      </span>
      <time
        dateTime={now.toISOString()}
        className="block text-lg font-semibold tabular-nums text-foreground"
      >
        {time}
      </time>
      <span className="sr-only">
        Select to switch to the {nextFormat} clock.
      </span>
    </button>
  );
}
