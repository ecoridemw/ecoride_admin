import type { ReactNode } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';

function joinClasses(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

/** Below the `sm` breakpoint (640px) the mobile surface replaces the desktop one. */
const PHONE_QUERY = '(max-width: 639px)';

export function ResponsiveDataSurface({
  mobile,
  desktop,
  className,
  mobileClassName,
  desktopClassName,
  id,
}: {
  mobile: ReactNode;
  desktop: ReactNode;
  className?: string;
  mobileClassName?: string;
  desktopClassName?: string;
  id?: string;
}) {
  // Render only the active child: the other one would double the DOM and the
  // queries that find rows by selector (page tours, tests) would see both.
  const isPhone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  return (
    <div
      id={id}
      data-tour="page-data"
      className={joinClasses(
        'min-w-0 overflow-hidden rounded-[var(--admin-radius)] bg-card',
        className,
      )}
    >
      {isPhone ? (
        <div className={joinClasses('divide-y divide-border', mobileClassName)}>
          {mobile}
        </div>
      ) : (
        <div className={desktopClassName}>{desktop}</div>
      )}
    </div>
  );
}
