import type { ReactNode } from 'react';

function joinClasses(
  ...classes: Array<string | false | null | undefined>
) {
  return classes.filter(Boolean).join(' ');
}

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
  return (
    <div
      id={id}
      data-tour="page-data"
      className={joinClasses(
        'min-w-0 overflow-hidden rounded-[var(--admin-radius)] bg-card',
        className,
      )}
    >
      <div
        className={joinClasses(
          'sm:hidden divide-y divide-border',
          mobileClassName,
        )}
      >
        {mobile}
      </div>
      <div
        className={joinClasses(
          'hidden sm:block',
          desktopClassName,
        )}
      >
        {desktop}
      </div>
    </div>
  );
}
