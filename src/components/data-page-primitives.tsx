import Link from '@mui/material/Link';
import type { ReactNode } from 'react';

const AlignmentMap = {
  center: 'items-center justify-center',
  left: 'items-start justify-start',
  right: 'items-end justify-end',
}

// Page header
export function PageHeader({ title, subtitle, right, align='left' }: { title: string; subtitle?: string; right?: ReactNode, align?: 'left' | 'center' | 'right'}) {
  return (
    <div className={`flex flex-col gap-3 mb-2 sm:flex-row ${AlignmentMap[align]}`}>
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-foreground">{title}</h1>
        {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
      </div>
      {right ? <div>{right}</div> : null}
    </div>
  );
}

export function MetricsGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

export function MetricsGridFive({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">{children}</div>;
}

export function MetricCard({ label, value, note }: { label: string; value: ReactNode; note?: string; icon?: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2 text-muted-foreground">
        {/* {icon} */}
        <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-2xl font-semibold text-foreground">{value}</p>
      {note ? <p className="mt-1 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

export function DataCard({ children }: { children: ReactNode }) {
  return <section className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-3 shadow-sm">{children}</section>;
}

export function DataCardHeader({ children }: { children: ReactNode }) {
  return <div className="space-y-3">{children}</div>;
}

export function TableSurface({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto rounded-md border border-border">{children}</div>;
}

export function StandardTable({ children, className = 'w-full min-w-[980px] table-fixed text-sm' }: { children: ReactNode; className?: string }) {
  return <table className={className}>{children}</table>;
}

export function StandardTableHead({ children }: { children: ReactNode }) {
  return <thead className="sticky top-0 z-10 bg-gray-100 dark:bg-slate-600/50 text-muted-foreground dark:text-white-900">{children}</thead>;
}

export function StandardHeadCell({ children, linkTo = '', className = '' }: { children: ReactNode; linkTo?: string; className?: string }) {
  return <th className={`px-4 py-2 text-left text-xs font-medium uppercase tracking-wider ${className}`}>
    {linkTo ? (
      <Link href={linkTo}>{children}</Link>
    ) : (
      children
    )}
  </th>;
}

export function DataPagination({
  page,
  totalPages,
  canPrev,
  canNext,
  onPrev,
  onNext,
  summary,
}: {
  page: number;
  totalPages: number;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  summary?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
      <p>{summary ?? `Page ${page} of ${Math.max(totalPages, 1)}`}</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onPrev}
          disabled={!canPrev}
          className="rounded-md border border-border bg-background px-3 py-1.5 text-xs text-foreground disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!canNext}
          className="rounded-md border border-border bg-background px-3 py-1.5 text-xs text-foreground disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
