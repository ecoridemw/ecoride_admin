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
import type { ReactNode, MouseEventHandler, TdHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import {
  TABLE_STYLE_ROW_ACTIONS,
  TABLE_STYLE_ROW_ACTIONS_CELL,
} from './row-actions-menu';
import {
  compareTableValues,
  type TableSortValue,
  type TableSortDirection as SortDirection,
} from '../utils/table-sort';

export type StandardTableSort = {
  key: string;
  direction: SortDirection;
};

export type StandardTableSorting = {
  sortMode?: 'client' | 'server' | 'none';
  sort?: StandardTableSort;
  onSortChange?: (sort: StandardTableSort) => void;
};

type TableSortContextValue = {
  mode: 'client' | 'server' | 'none';
  column: number | null;
  key?: string;
  direction: SortDirection;
  toggleColumn: (column: number, key?: string) => void;
};

const TableSortContext = createContext<TableSortContextValue | null>(null);

function textContent(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join(' ');
  if (isValidElement<{ children?: ReactNode }>(node))
    return textContent(node.props.children);
  return '';
}

function sortableRowValue(
  row: ReactNode,
  column: number,
): TableSortValue | null {
  if (!isValidElement<{ children?: ReactNode }>(row)) return null;

  // Some tables use a row component for touch interactions, while expandable
  // tables group a primary row and its detail row in a Fragment. Sort the
  // visible primary row while keeping its wrapper/group intact.
  const sortableRow =
    row.type === Fragment
      ? Children.toArray(row.props.children).find(
          (child) =>
            isValidElement<{ children?: ReactNode }>(child) &&
            child.type === 'tr',
        )
      : row;
  if (!isValidElement<{ children?: ReactNode }>(sortableRow)) return null;

  const cells = Children.toArray(sortableRow.props.children);
  const cell = cells[column];
  if (
    !isValidElement<{
      children?: ReactNode;
      'data-sort-value'?: string | number;
      'data-sort-type'?: 'date' | 'text';
    }>(cell)
  )
    return null;
  return {
    value:
      cell.props['data-sort-value'] !== undefined
        ? String(cell.props['data-sort-value'])
        : textContent(cell),
    type: cell.props['data-sort-type'],
  };
}

function sortTableRows(
  children: ReactNode,
  column: number,
  direction: SortDirection,
): ReactNode {
  const rows = Children.toArray(children);
  const sortableRows = rows.map((row, index) => ({
    row,
    index,
    value: sortableRowValue(row, column),
  }));
  if (sortableRows.some(({ value }) => value === null)) return children;

  return sortableRows
    .sort((left, right) => {
      const comparison = compareTableValues(
        left.value!,
        right.value!,
        direction,
      );
      return comparison === 0 ? left.index - right.index : comparison;
    })
    .map(({ row }) => row);
}

const AlignmentMap = {
  center: 'w-full items-center justify-center text-center sm:justify-center',
  left: 'items-start justify-start sm:justify-between',
  right: 'items-end justify-end sm:justify-between',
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
    .split(/[\s_]+/) // Splits by whitespace, underscores, or runs of both
    .filter(Boolean) // Prevents empty strings from leading/trailing delimiters
    .map((word, index) => {
      // Always capitalize the first word, otherwise check exceptions
      if (index > 0 && minorWords.has(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
};

export type PageHeaderProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  align?: 'left' | 'center' | 'right';
  props?: React.HTMLAttributes<HTMLDivElement>;
  microProps?: React.HTMLAttributes<HTMLDivElement>;
};

// Page header
export function PageHeader({
  title,
  subtitle,
  right,
  align = 'left',
  props: titleProps,
  microProps,
}: PageHeaderProps) {
  const isCentered = align === 'center';
  const textAlignment = isCentered
    ? 'text-center'
    : align === 'right'
      ? 'text-right'
      : 'text-left';
  return (
    <div
      data-tour="page-header"
      className={`flex min-w-0 flex-col gap-4 mb-2 ${
        isCentered
          ? 'w-full items-center justify-center sm:justify-center'
          : 'sm:flex-row sm:justify-between'
      } ${AlignmentMap[align]}`}
    >
      <div className={`min-w-0 ${isCentered ? 'w-full' : ''} ${textAlignment}`}>
        <h1
          className={`text-base font-medium tracking-tight ${titleProps?.className || ''}`}
        >
          {title}
        </h1>
        {subtitle ? (
          <div className={`${microProps?.className || 'text-xs'}`}>
            {subtitle}
          </div>
        ) : null}
      </div>
      {right ? (
        <div
          data-tour="page-primary-action"
          className="min-w-0 max-w-full max-sm:w-full max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-2 max-sm:[&>.flex]:flex-wrap max-sm:[&>.inline-flex]:flex-wrap max-sm:[&>*]:min-w-0 max-sm:[&>*]:max-w-full"
        >
          {right}
        </div>
      ) : null}
    </div>
  );
}

// Literal class names so Tailwind generates every column count.
const METRICS_GRID_COLUMNS = {
  3: 'xl:grid-cols-3',
  4: 'xl:grid-cols-4',
  5: 'xl:grid-cols-5',
} as const;

export type MetricsGridSize = keyof typeof METRICS_GRID_COLUMNS;

export function MetricsGrid({
  extraClass,
  gridSize = 4,
  children,
}: {
  extraClass?: string;
  gridSize?: MetricsGridSize;
  children: ReactNode;
}) {
  return (
    <div
      data-tour="page-metrics"
      className={`grid grid-cols-2 max-[359px]:grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 ${METRICS_GRID_COLUMNS[gridSize]} ${extraClass || 'border-t border-border pt-4'} -mx-gutter px-gutter [&>*]:min-w-0`}
    >
      {children}
    </div>
  );
}

export function MetricsGridFive({
  extraClass,
  children,
}: {
  extraClass?: string;
  children: ReactNode;
}) {
  return (
    <MetricsGrid
      gridSize={5}
      extraClass={`${extraClass || 'border-t border-border'} pt-4`}
    >
      {children}
    </MetricsGrid>
  );
}

export function MetricCard({
  variant = 'default',
  label,
  value,
  note,
  link,
  onClick,
}: {
  variant?: 'default' | 'favorite-driver';
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ReactNode;
  link?: string;
  onClick?: MouseEventHandler<HTMLButtonElement | HTMLDivElement>;
}) {
  const content = (
    <div
      className={`bg-card flex min-w-0 flex-col shadow-0 space-y-0 pb-0.5 border-l-4 pl-3 text-left ${variant === 'favorite-driver' ? 'w-full border-primary-500' : 'border-teal-600'}`}
    >
      {/* <div className="mb-1 flex items-center gap-2 text-muted-foreground">
        {icon ? <span className="text-primary">{icon}</span> : null}
      </div> */}
      <span className="admin-text-metric break-words">{value}</span>
      <span className="admin-text-body">{label}</span>
      {note ? (
        <div className="mt-0.5 text-xs text-muted-foreground max-sm:hidden">
          {note}
        </div>
      ) : null}
    </div>
  );

  if (link) {
    return (
      <Link
        className="block w-full"
        to={link}
      >
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        className="min-w-0 cursor-pointer focus:outline-none"
        onClick={onClick}
      >
        {content}
      </button>
    );
  }

  return content;
}

export function DataCard({
  children,
  className = '',
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      data-tour="page-data"
      className={`min-w-0 space-y-4 pb-4 shadow-0 ${className}`}
    >
      {children}
    </section>
  );
}

export function DataCardHeader({ children }: { children: ReactNode }) {
  return (
    <div
      data-tour="page-filters"
      className="admin-filter-rows space-y-3"
    >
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
      className={`admin-table-surface overflow-x-auto overscroll-x-contain rounded-md border border-border ${className}`}
    >
      {children}
    </div>
  );
}

export function StandardTable({
  children,
  className = 'w-full min-w-0 sm:min-w-[980px] table-fixed text-sm',
  id,
  sortMode = 'client',
  sort,
  onSortChange,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
} & StandardTableSorting) {
  const headerSignature = useMemo(() => {
    const thead = Children.toArray(children).find(
      (child) =>
        isValidElement<{ children?: ReactNode }>(child) &&
        (child.type === 'thead' || child.type === StandardTableHead),
    );
    return (
      textContent(thead).replace(/\s+/g, ' ').trim().toLowerCase() || 'table'
    );
  }, [children]);
  const storageKey = `admin-table-sort:${window.location.pathname}:${id ?? headerSignature}`;
  const storedSort = useMemo(() => {
    try {
      const parsed = JSON.parse(
        sessionStorage.getItem(storageKey) ?? 'null',
      ) as {
        column?: number | null;
        direction?: SortDirection;
      } | null;
      if (
        parsed &&
        (typeof parsed.column === 'number' || parsed.column === null) &&
        (parsed.direction === 'ascending' || parsed.direction === 'descending')
      ) {
        return {
          column: parsed.column,
          direction: parsed.direction,
        };
      }
    } catch {
      // Storage unavailable or invalid payload.
    }
    return null;
  }, [storageKey]);
  const [sortColumn, setSortColumn] = useState<number | null>(
    () => storedSort?.column ?? null,
  );
  const [sortDirection, setSortDirection] = useState<SortDirection>(
    () => storedSort?.direction ?? 'ascending',
  );
  useEffect(() => {
    setSortColumn(storedSort?.column ?? null);
    setSortDirection(storedSort?.direction ?? 'ascending');
  }, [storageKey, storedSort]);
  useEffect(() => {
    if (sortMode !== 'client' || sortColumn === null) return;
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          column: sortColumn,
          direction: sortDirection,
        }),
      );
    } catch {
      // Sorting remains usable when browser storage is disabled or full.
    }
  }, [sortColumn, sortDirection, storageKey, sortMode]);
  const sortedChildren = useMemo(
    () =>
      Children.map(children, (child) => {
        if (
          sortMode !== 'client' ||
          sortColumn === null ||
          !isValidElement<{ children?: ReactNode }>(child) ||
          child.type !== 'tbody'
        )
          return child;
        return cloneElement(
          child,
          undefined,
          sortTableRows(child.props.children, sortColumn, sortDirection),
        );
      }),
    [children, sortColumn, sortDirection, sortMode],
  );
  const toggleColumn = (column: number, key?: string) => {
    if (sortMode === 'none') return;
    if (sortMode === 'server') {
      if (key)
        onSortChange?.({
          key,
          direction:
            sort?.key === key && sort.direction === 'ascending'
              ? 'descending'
              : 'ascending',
        });
      return;
    }
    if (sortColumn === column) {
      setSortDirection((current) =>
        current === 'ascending' ? 'descending' : 'ascending',
      );
      return;
    }
    setSortColumn(column);
    setSortDirection('ascending');
  };

  return (
    <TableSortContext.Provider
      value={{
        mode: sortMode,
        column: sortColumn,
        key: sort?.key,
        direction: sort?.direction ?? sortDirection,
        toggleColumn,
      }}
    >
      <table
        id={id}
        className={`standard-data-table w-full table-fixed ${className}`}
      >
        {sortedChildren}
      </table>
    </TableSortContext.Provider>
  );
}

export function StandardTableHead({ children }: { children: ReactNode }) {
  return (
    <thead className="sticky top-0 z-10 bg-muted-fg-bg-color text-foreground border-b border-border">
      {children}
    </thead>
  );
}

/**
 * Class set of a body cell in a numeric column (amounts, counts, rates):
 * right-aligned with equal-width digits so figures line up. Pair it with
 * `<StandardHeadCell numeric>` on the column head.
 */
export const TABLE_NUMERIC_CELL = 'text-right tabular-nums';

export function StandardHeadCell({
  children,
  className = '',
  numeric = false,
  onClick,
  sortKey,
  sortable = true,
}: {
  children: ReactNode;
  className?: string;
  /** Right-aligns the head for a numeric column; body cells use `TABLE_NUMERIC_CELL`. */
  numeric?: boolean;
  onClick?: () => void;
  sortKey?: string;
  sortable?: boolean;
}) {
  const headerRef = useRef<HTMLTableCellElement>(null);
  const sorting = useContext(TableSortContext);
  const column = headerRef.current?.cellIndex ?? null;
  const canSort =
    sortable &&
    (Boolean(onClick) ||
      (sorting?.mode === 'server'
        ? Boolean(sortKey)
        : sorting?.mode === 'client'));
  const isSorted =
    canSort &&
    (sorting?.mode === 'server'
      ? sorting.key === sortKey
      : column !== null && sorting?.column === column);
  const direction = isSorted ? sorting?.direction : null;

  const justifyClass =
    numeric || className.includes('text-right')
      ? 'justify-end text-right'
      : className.includes('text-center')
        ? 'justify-center text-center'
        : 'justify-start text-left';

  return (
    <th
      ref={headerRef}
      aria-sort={direction ?? 'none'}
      className={`px-4 py-2 text-xs font-medium tracking-wider ${numeric ? 'text-right' : ''} ${className}`}
    >
      {canSort ? (
        <button
          type="button"
          onClick={() => {
            if (onClick) {
              onClick();
              return;
            }
            const cellIndex = headerRef.current?.cellIndex;
            if (cellIndex !== undefined)
              sorting?.toggleColumn(cellIndex, sortKey);
          }}
          className={`inline-flex w-full items-center gap-1 text-inherit hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary max-sm:min-h-11 ${justifyClass}`}
        >
          <span>{children}</span>
          {!onClick && (
            <span
              aria-hidden="true"
              className={`text-xs sm:text-sm normal-case ${isSorted ? 'text-primary' : 'text-muted-foreground/60'}`}
            >
              {direction === 'ascending'
                ? '↑'
                : direction === 'descending'
                  ? '↓'
                  : '↕'}
            </span>
          )}
        </button>
      ) : (
        <span>{children}</span>
      )}
    </th>
  );
}

/**
 * Head of the actions column (the last column, holding `RowActionsMenu`):
 * sticky to the right edge and not sortable.
 */
export function StandardActionsHead({
  children = 'Actions',
  className = '',
  sortable = false,
}: {
  children?: ReactNode;
  className?: string;
  sortable?: boolean;
}) {
  return (
    <StandardHeadCell
      className={`${TABLE_STYLE_ROW_ACTIONS} ${className}`}
      sortable={sortable}
    >
      {children}
    </StandardHeadCell>
  );
}

/** Body cell of the actions column, sticky to the right edge like its head. */
export function StandardActionsCell({
  children,
  className = '',
  ...cellProps
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      {...cellProps}
      className={`${TABLE_STYLE_ROW_ACTIONS_CELL} ${className}`}
    >
      {children}
    </td>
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
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
      <div>
        {summary ? (
          summary
        ) : totalCount !== undefined && pageSize !== undefined ? (
          <p>
            Showing{' '}
            <span className="font-medium text-foreground">
              {(page - 1) * pageSize + 1}
            </span>{' '}
            to{' '}
            <span className="font-medium text-foreground">
              {Math.min(page * pageSize, totalCount)}
            </span>{' '}
            of <span className="font-medium text-foreground">{totalCount}</span>{' '}
            entries
          </p>
        ) : (
          <p>
            Page <span className="font-medium text-foreground">{page}</span> of{' '}
            <span className="font-medium text-foreground">
              {Math.max(totalPages, 1)}
            </span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 max-sm:justify-between sm:gap-4">
        {pageSize !== undefined && onPageSizeChange && (
          <div
            ref={menu.menuRef}
            className="relative flex items-center gap-2"
          >
            <span>Rows per page:</span>
            <button
              type="button"
              onClick={menu.toggleMenu}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 text-xs text-foreground hover:bg-muted font-medium transition-colors"
            >
              <span>{pageSize}</span>
              {menu.isOpen ? (
                <KeyboardArrowUpIcon
                  aria-hidden="true"
                  className="text-muted-foreground"
                  sx={{ fontSize: 16 }}
                />
              ) : (
                <KeyboardArrowDownIcon
                  aria-hidden="true"
                  className="text-muted-foreground"
                  sx={{ fontSize: 16 }}
                />
              )}
            </button>

            {menu.isOpen && (
              <div className="admin-popover-enter absolute bottom-full right-0 z-30 mb-1 min-w-[70px] rounded-md border border-border bg-white p-1 shadow-lg dark:bg-slate-950">
                {pageSizeOptions.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      onPageSizeChange(option);
                      menu.closeMenu();
                    }}
                    className={`admin-touch-target flex w-full items-center justify-center rounded px-2 py-0.5 text-center text-xs hover:bg-muted font-medium ${
                      option === pageSize
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'text-foreground'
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
            className="admin-touch-target rounded-md border border-border bg-background px-2 max-sm:min-h-11 max-sm:px-4 text-xs text-foreground disabled:opacity-40 hover:bg-muted transition-colors"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={!canNext}
            className="admin-touch-target rounded-md border border-border bg-background px-2 max-sm:min-h-11 max-sm:px-4 text-xs text-foreground disabled:opacity-40 hover:bg-muted transition-colors"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
