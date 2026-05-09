import type { ReactNode } from 'react';

function joinClasses(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export function ResponsiveDataSurface({
  mobile,
  desktop,
  className,
  mobileClassName,
  desktopClassName,
}: {
  mobile: ReactNode;
  desktop: ReactNode;
  className?: string;
  mobileClassName?: string;
  desktopClassName?: string;
}) {
  return (
    <div className={joinClasses('border-none rounded-[8px]', className)}>
      <div className={joinClasses('sm:hidden', mobileClassName ?? 'divide-y divide-gray-200')}>{mobile}</div>
      <div className={joinClasses('hidden sm:block', desktopClassName)}>{desktop}</div>
    </div>
  );
}