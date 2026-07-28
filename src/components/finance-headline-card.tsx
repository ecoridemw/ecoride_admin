import type { ReactNode } from 'react';

export interface FinanceHeadlineCardProps {
  label: string;
  value: ReactNode;
  deltaPercent: number;
  previousValue?: ReactNode;
  previousLabel?: string;
  count?: number;
}

function getDeltaClasses(deltaPercent: number) {
  if (deltaPercent > 0) {
    return 'border border-green-600/80 bg-green-600/80 text-white';
  }

  if (deltaPercent < 0) {
    return 'border border-red-600/80 bg-red-600/80 text-white';
  }

  return 'border border-border bg-transparent text-gray-600 dark:border-[var(--admin-dark-border)] dark:text-white/80';
}

export function FinanceHeadlineCard({
  label,
  value,
  deltaPercent,
  previousValue,
  previousLabel = 'Previous',
  count = 0,
}: FinanceHeadlineCardProps) {
  const deltaLabel = `${deltaPercent >= 0 ? '+' : ''}${deltaPercent.toFixed(1)}%`;

  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-foreground">{label}</div>
          <div className="mb-0 text-lg font-semibold text-foreground">{value}</div>
        </div>
      </div>

      <p className='text-xs text-muted-foreground mb-1'>{count > 0 ? `${previousValue !== undefined ? ' from ' : ''}${count.toLocaleString()} entries` : ''}</p>

      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${getDeltaClasses(deltaPercent)}`}>
        {deltaLabel}
      </span>

      {previousValue !== undefined || count > 0 ? (
        <div className="mt-1 text-xs text-muted-foreground">
          {previousValue !== undefined ? (
            <>
              {previousLabel}: <strong className="font-bold text-foreground">{previousValue}</strong>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
