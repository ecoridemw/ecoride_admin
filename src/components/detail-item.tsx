import type { ReactNode } from 'react';

export function DetailItem({
  label,
  value,
  noteValue,
  mono = false,
}: {
  label: string;
  value: ReactNode;
  noteValue?: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <div
        className={`mt-1 break-words text-xs text-foreground ${mono ? 'font-mono text-[12px]' : ''}`}
      >
        {value || '—'}
        {noteValue && (
          <span className="text-xs pl-2 text-red-600 font-bold">
            {noteValue}
          </span>
        )}
      </div>
    </div>
  );
}
