import Link from '@mui/material/Link';
import type { ReactNode } from 'react';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';

const AlignmentMap = {
  center: 'items-center justify-center',
  left: 'items-start justify-start',
  right: 'items-end justify-end',
}

// Page header
export function PageHeader({ title, subtitle, right, align='left' }: { title: string; subtitle?: string; right?: ReactNode, align?: 'left' | 'center' | 'right'}) {
  return (
    <div className={`flex min-w-0 flex-col gap-3 mb-2 sm:flex-row sm:justify-between ${AlignmentMap[align]}`}>
      <div className="min-w-0">
        <h1 className="text-lg font-semibold tracking-tight text-foreground">{title}</h1>
        {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
      </div>
      {right ? <div className="min-w-0 max-w-full">{right}</div> : null}
    </div>
  );
}

export function MetricsGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

export function MetricsGridFive({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">{children}</div>;
}

export function MetricCard({ label, value, note, icon }: { label: string; value: ReactNode; note?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2 text-muted-foreground">
        {icon ? <span className="text-primary">{icon}</span> : null}
        <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-lg font-semibold text-foreground">{value}</p>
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
  pageSize,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  totalCount,
}: {
  page: number;
  totalPages: number;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  summary?: ReactNode;
  pageSize?: number;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  totalCount?: number;
}) {
  const menu = useDropdownMenu();

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
      <div>
        {summary ? (
          summary
        ) : totalCount !== undefined && pageSize !== undefined ? (
          <p>
            Showing <span className="font-medium text-foreground">{(page - 1) * pageSize + 1}</span> to{' '}
            <span className="font-medium text-foreground">{Math.min(page * pageSize, totalCount)}</span> of{' '}
            <span className="font-medium text-foreground">{totalCount}</span> entries
          </p>
        ) : (
          <p>
            Page <span className="font-medium text-foreground">{page}</span> of{' '}
            <span className="font-medium text-foreground">{Math.max(totalPages, 1)}</span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        {pageSize !== undefined && onPageSizeChange && (
          <div ref={menu.menuRef} className="relative flex items-center gap-2">
            <span>Rows per page:</span>
            <button
              type="button"
              onClick={menu.toggleMenu}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5.5 text-xs text-foreground hover:bg-muted font-medium transition-colors"
            >
              <span>{pageSize}</span>
              <svg
                className={`h-3 w-3 text-muted-foreground transition-transform ${menu.isOpen ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {menu.isOpen && (
              <div className="absolute bottom-full right-0 z-30 mb-1 min-w-[70px] rounded-md border border-border bg-white p-1 shadow-lg dark:bg-slate-950">
                {pageSizeOptions.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      onPageSizeChange(option);
                      menu.closeMenu();
                    }}
                    className={`flex w-full items-center justify-center rounded px-2 py-0.5 text-center text-xs hover:bg-muted font-medium ${
                      option === pageSize ? 'bg-primary/10 text-primary font-semibold' : 'text-foreground'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onPrev}
            disabled={!canPrev}
            className="rounded-md border border-border bg-background px-2 py-0.5.5 text-xs text-foreground disabled:opacity-40 hover:bg-muted transition-colors"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={!canNext}
            className="rounded-md border border-border bg-background px-2 py-0.5.5 text-xs text-foreground disabled:opacity-40 hover:bg-muted transition-colors"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
