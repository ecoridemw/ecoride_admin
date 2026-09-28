import type { ReactNode } from 'react';

export function DetailItem({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: ReactNode;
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
      </div>
    </div>
  );
}
