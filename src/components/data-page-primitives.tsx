import {
  Children,
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';

type SortDirection = 'ascending' | 'descending';

type TableSortContextValue = {
  column: number | null;
  direction: SortDirection;
  toggleColumn: (column: number) => void;
};

const TableSortContext = createContext<TableSortContextValue | null>(null);

function textContent(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join(' ');
  if (isValidElement<{ children?: ReactNode }>(node)) return textContent(node.props.children);
  return '';
}

function compareCellValues(left: string, right: string): number {
  const numericPattern = /^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?$/;
  const normalizedLeft = left.replace(/^(?:MWK|MK|\$)\s*/i, '').trim();
  const normalizedRight = right.replace(/^(?:MWK|MK|\$)\s*/i, '').trim();

  if (numericPattern.test(normalizedLeft) && numericPattern.test(normalizedRight)) {
    return Number(normalizedLeft.replace(/[,%]/g, '')) - Number(normalizedRight.replace(/[,%]/g, ''));
  }

  const hasDateShape = /\d{1,4}[/-]\d|\d{1,2}:\d{2}/;
  if (hasDateShape.test(left) && hasDateShape.test(right)) {
    const leftDate = Date.parse(left);
    const rightDate = Date.parse(right);
    if (!Number.isNaN(leftDate) && !Number.isNaN(rightDate)) return leftDate - rightDate;
  }

  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
}

function sortableRowValue(row: ReactNode, column: number): string | null {
  if (!isValidElement<{ children?: ReactNode }>(row)) return null;

  // Some tables use a row component for touch interactions, while expandable
  // tables group a primary row and its detail row in a Fragment. Sort the
  // visible primary row while keeping its wrapper/group intact.
  const sortableRow =
    row.type === Fragment
      ? Children.toArray(row.props.children).find(
          (child) => isValidElement<{ children?: ReactNode }>(child) && child.type === 'tr',
        )
      : row;
  if (!isValidElement<{ children?: ReactNode }>(sortableRow)) return null;

  const cells = Children.toArray(sortableRow.props.children);
  return cells[column] === undefined ? null : textContent(cells[column]);
}

function sortTableRows(children: ReactNode, column: number, direction: SortDirection): ReactNode {
  const rows = Children.toArray(children);
  const sortableRows = rows.map((row, index) => ({ row, index, value: sortableRowValue(row, column) }));
  if (sortableRows.some(({ value }) => value === null)) return children;

  return sortableRows
    .sort((left, right) => {
      const comparison = compareCellValues(left.value!, right.value!);
      return comparison === 0 ? left.index - right.index : direction === 'ascending' ? comparison : -comparison;
    })
    .map(({ row }) => row);
}

const AlignmentMap = {
  center: 'items-center justify-center',
  left: 'items-start justify-start',
  right: 'items-end justify-end',
};

export const toTitleCase = (str: string): string => {
  if (!str) return '';

  // List of standard minor words to keep lowercase
  const minorWords = new Set([
    'a',
    'an',
    'the',
    'and',
    'but',
    'or',
    'for',
    'nor',
    'on',
    'in',
    'at',
    'to',
    'by',
    'of',
    'up',
    'as',
    'is',
    'with',
    'from',
  ]);

  return str
    .toLowerCase()
    .split(/\s+/) // Splits by any spacing or multiple spaces
    .map((word, index) => {
      // Always capitalize the first word, otherwise check exceptions
      if (index > 0 && minorWords.has(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
};

// Page header
export function PageHeader({
  title,
  subtitle,
  right,
  align = 'left',
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  align?: 'left' | 'center' | 'right';
}) {
  const textAlignment = align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left';
  return (
    <div
      data-tour="page-header"
      className={`flex min-w-0 flex-col gap-4 mb-2 sm:flex-row sm:justify-between ${AlignmentMap[align]}`}
    >
      <div className={`min-w-0 ${textAlignment}`}>
        <h1 className="text-base font-semibold tracking-tight text-foreground">{title}</h1>
        {subtitle ? <p className="text-xs">{subtitle}</p> : null}
      </div>
      {right ? (
        <div data-tour="page-primary-action" className="min-w-0 max-w-full">
          {right}
        </div>
      ) : null}
    </div>
  );
}

export function MetricsGrid({ children }: { children: ReactNode }) {
  return (
    <div
      data-tour="page-metrics"
      className="grid grid-cols-2 gap-4 sm:grid-cols-2 xl:grid-cols-4 border-t border-border pt-4 -mx-5 px-5"
    >
      {children}
    </div>
  );
}

export function MetricsGridFive({ children }: { children: ReactNode }) {
  return (
    <div
      data-tour="page-metrics"
      className="grid grid-cols-2 gap-4 sm:grid-cols-2 xl:grid-cols-5 border-t border-border pt-4 -mx-5 px-5"
    >
      {children}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="bg-card flex flex-col shadow-0 space-y-0 pb-0.5 border-l-4 border-teal-600 pl-3">
      {/* <div className="mb-1 flex items-center gap-2 text-muted-foreground">
        {icon ? <span className="text-primary">{icon}</span> : null}
      </div> */}
      <span className="text-xl font-semibold text-foreground">{value}</span>
      <span className="text-xs">{label}</span>
      {note ? <span className="mt-0.5 text-xs text-muted-foreground">{note}</span> : null}
    </div>
  );
}

export function DataCard({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} data-tour="page-data" className={`min-w-0 space-y-4 pb-4 shadow-0 ${className}`}>
      {children}
    </section>
  );
}

export function DataCardHeader({ children }: { children: ReactNode }) {
  return (
    <div data-tour="page-filters" className="space-y-3">
      {children}
    </div>
  );
}

export function TableSurface({
  children,
  className = '',
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div
      id={id}
      data-tour="page-table"
      className={`admin-table-surface overflow-x-auto rounded-md border border-border ${className}`}
    >
      {children}
    </div>
  );
}

export function StandardTable({
  children,
  className = 'w-full min-w-[980px] table-fixed text-sm',
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const headerSignature = useMemo(() => {
    const thead = Children.toArray(children).find(
      (child) => isValidElement<{ children?: ReactNode }>(child) && child.type === StandardTableHead,
    );
    return textContent(thead).replace(/\s+/g, ' ').trim().toLowerCase() || 'table';
  }, [children]);
  const storageKey = `admin-table-sort:${window.location.pathname}:${headerSignature}`;
  const storedSort = useMemo(() => {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') as {
        column?: unknown;
        direction?: unknown;
      } | null;
      return parsed &&
        typeof parsed.column === 'number' &&
        (parsed.direction === 'ascending' || parsed.direction === 'descending')
        ? { column: parsed.column, direction: parsed.direction as SortDirection }
        : null;
    } catch {
      return null;
    }
  }, [storageKey]);
  const [sortColumn, setSortColumn] = useState<number | null>(storedSort?.column ?? null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(storedSort?.direction ?? 'ascending');
  useEffect(() => {
    setSortColumn(storedSort?.column ?? null);
    setSortDirection(storedSort?.direction ?? 'ascending');
  }, [storageKey, storedSort]);
  useEffect(() => {
    if (sortColumn === null) return;
    sessionStorage.setItem(storageKey, JSON.stringify({ column: sortColumn, direction: sortDirection }));
  }, [sortColumn, sortDirection, storageKey]);
  const sortedChildren = useMemo(
    () =>
      Children.map(children, (child) => {
        if (sortColumn === null || !isValidElement<{ children?: ReactNode }>(child) || child.type !== 'tbody')
          return child;
        return cloneElement(child, undefined, sortTableRows(child.props.children, sortColumn, sortDirection));
      }),
    [children, sortColumn, sortDirection],
  );
  const toggleColumn = (column: number) => {
    if (sortColumn === column) {
      setSortDirection((current) => (current === 'ascending' ? 'descending' : 'ascending'));
      return;
    }
    setSortColumn(column);
    setSortDirection('ascending');
  };

  return (
    <TableSortContext.Provider value={{ column: sortColumn, direction: sortDirection, toggleColumn }}>
      <table id={id} className={`standard-data-table w-full table-fixed ${className}`}>
        {sortedChildren}
      </table>
    </TableSortContext.Provider>
  );
}

export function StandardTableHead({ children }: { children: ReactNode }) {
  return (
    <thead className="sticky top-0 z-10 bg-muted-fg-bg-color text-foreground border-b border-border">{children}</thead>
  );
}

export function StandardHeadCell({
  children,
  className = '',
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const headerRef = useRef<HTMLTableCellElement>(null);
  const sorting = useContext(TableSortContext);
  const column = headerRef.current?.cellIndex ?? null;
  const isSorted = column !== null && sorting?.column === column;
  const direction = isSorted ? sorting.direction : null;

  const justifyClass = className.includes('text-right')
    ? 'justify-end text-right'
    : className.includes('text-center')
      ? 'justify-center text-center'
      : 'justify-start text-left';
  return (
    <th
      ref={headerRef}
      scope="col"
      aria-sort={direction ?? 'none'}
      className={`px-4 py-2 text-xs font-medium uppercase tracking-wider ${className}`}
    >
      <button
        type="button"
        onClick={() => {
          onClick?.();
          const cellIndex = headerRef.current?.cellIndex;
          if (cellIndex !== undefined) sorting?.toggleColumn(cellIndex);
        }}
        className={`inline-flex w-full items-center gap-1 text-inherit hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${justifyClass}`}
      >
        <span>{children}</span>
        {!onClick && (
          <span
            aria-hidden="true"
            className={`text-sm normal-case ${isSorted ? 'text-primary' : 'text-muted-foreground/60'}`}
          >
            {direction === 'ascending' ? '↑' : direction === 'descending' ? '↓' : '↕'}
          </span>
        )}
      </button>
    </th>
  );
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
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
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
              className="btn-secondary inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5.5 text-xs text-foreground hover:bg-muted font-medium transition-colors"
            >
              <span>{pageSize}</span>
              {menu.isOpen ? (
                <KeyboardArrowUpIcon aria-hidden="true" className="text-muted-foreground" sx={{ fontSize: 16 }} />
              ) : (
                <KeyboardArrowDownIcon aria-hidden="true" className="text-muted-foreground" sx={{ fontSize: 16 }} />
              )}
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
