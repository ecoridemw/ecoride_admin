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

  return 'border border-border bg-transparent text-muted-foreground dark:border-[var(--admin-dark-border)] dark:text-white/80';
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
    <div className="min-w-0 bg-card shadow-0 space-y-0 pb-0.5 border-l-4 border-teal-600 pl-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs text-foreground">{label}</div>
          <div className="mb-0 break-words text-base font-medium text-foreground sm:text-xl">
            {value}
          </div>
        </div>
      </div>

      <div className="space-y-0">
        <div className="flex items-start justify-start gap-1">
          <span className="text-xs text-muted-foreground">
            {previousValue !== undefined ? 'From ' : ''}
          </span>
          <p className="text-xs underline font-medium text-foreground mb-1">
            {count > 0 ? `${count.toLocaleString()}` : ''}
          </p>
          <span className="text-xs text-muted-foreground">
            {count > 0 ? 'entries' : ''}
          </span>
        </div>

        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${getDeltaClasses(deltaPercent)}`}
        >
          {deltaLabel}
        </span>

        {previousValue !== undefined || count > 0 ? (
          <div className="pt-1 text-xs text-muted-foreground">
            {previousValue !== undefined ? (
              <>
                {previousLabel}:{' '}
                <strong className="font-medium text-foreground">
                  {previousValue}
                </strong>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
