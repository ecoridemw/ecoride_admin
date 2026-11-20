import { useId, useState, type ReactNode } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { InputControl } from './form-controls';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  type StandardTableSorting,
} from './data-page-primitives';

export type StandardColumn<Row> = {
  key: string;
  label: string;
  render: (row: Row) => ReactNode;
  sortable?: boolean;
  headerClassName?: string;
  cellClassName?: string;
};

/** Opt-in keyed columns; hiding/reordering never changes a column's server sort identity. */
export function StandardColumnTable<Row>({
  columns,
  rows,
  visibleKeys,
  rowKey,
  id,
  sort,
  onSortChange,
  sortMode = 'server',
  emptyMessage = 'No matching rows.',
  className,
}: {
  columns: StandardColumn<Row>[];
  rows: Row[];
  visibleKeys: string[];
  rowKey: (row: Row, index: number) => string;
  id?: string;
  emptyMessage?: string;
  className?: string;
} & StandardTableSorting) {
  const visible = visibleKeys.flatMap((key) => {
    const column = columns.find((item) => item.key === key);
    return column ? [column] : [];
  });
  const selected = visible.length ? visible : columns.slice(0, 1);
  return (
    <TableSurface id={id}>
      <StandardTable
        sortMode={sortMode}
        sort={sort}
        onSortChange={onSortChange}
        className={className}
      >
        <StandardTableHead>
          <tr>
            {selected.map((column) => (
              <StandardHeadCell
                key={column.key}
                sortKey={column.key}
                sortable={column.sortable !== false}
                className={column.headerClassName}
              >
                {column.label}
              </StandardHeadCell>
            ))}
          </tr>
        </StandardTableHead>
        <tbody className="divide-y divide-border">
          {rows.length ? (
            rows.map((row, index) => (
              <tr key={rowKey(row, index)}>
                {selected.map((column) => (
                  <td
                    key={column.key}
                    className={`px-4 py-2 text-sm max-sm:text-xs ${column.cellClassName ?? ''}`}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td
                colSpan={Math.max(1, selected.length)}
                className="p-10 text-center text-xs text-muted-foreground"
              >
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </StandardTable>
    </TableSurface>
  );
}

export function StandardColumnPicker({
  columns,
  visibleKeys,
  onChange,
  disabled = false,
}: {
  columns: Array<{ key: string; label: string }>;
  visibleKeys: string[];
  onChange: (keys: string[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const valid = visibleKeys.filter((key) =>
    columns.some((column) => column.key === key),
  );
  const visible = valid.length ? valid : columns.map((column) => column.key);
  return (
    <>
      <button
        type="button"
        className="btn-secondary"
        disabled={disabled || columns.length === 0}
        onClick={() => setOpen(true)}
      >
        Columns ({visible.length}/{columns.length})
      </button>
      {open && (
        <AdminSidePanel
          labelledBy={titleId}
          size="sm"
          onClose={() => setOpen(false)}
        >
          <div className="flex min-h-full flex-col px-6 pt-6 max-sm:px-4 max-sm:pt-4">
            <h2
              id={titleId}
              className="text-lg max-sm:text-base font-medium text-foreground"
            >
              Visible columns
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Choose the columns shown in the table and included in exports.
              Keep at least one selected.
            </p>
            <div className="my-6 flex-1 space-y-3">
              {columns.map((column) => (
                <label
                  key={column.key}
                  className="flex items-center gap-2 text-sm max-sm:text-xs text-foreground"
                >
                  <InputControl
                    type="checkbox"
                    checked={visible.includes(column.key)}
                    disabled={
                      disabled ||
                      (visible.length === 1 && visible.includes(column.key))
                    }
                    onChange={(event) =>
                      onChange(
                        event.target.checked
                          ? [...visible, column.key]
                          : visible.filter((key) => key !== column.key),
                      )
                    }
                  />
                  {column.label}
                </label>
              ))}
            </div>
            <div className={`${PANEL_BOTTOM_STYLE} !-mx-6 !px-6 max-sm:!-mx-gutter max-sm:!px-gutter`}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}
    </>
  );
}
