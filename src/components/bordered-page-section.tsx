import type { ReactNode } from 'react';
import { PAGE_BLEED_X } from './shared-classes-2';

/** Which horizontal dividers frame the section. */
export type BorderedPageSectionDividers = 'top' | 'bottom' | 'both' | 'none';

/** Vertical padding inside the frame (the side gutter is always applied). */
export type BorderedPageSectionPadding = 'none' | 'top' | 'y';

const DIVIDER_CLASS: Record<BorderedPageSectionDividers, string> = {
  top: 'border-t border-border',
  bottom: 'border-b border-border',
  both: 'border-y border-border',
  none: '',
};

const PADDING_CLASS: Record<BorderedPageSectionPadding, string> = {
  none: '',
  top: 'pt-5',
  y: 'py-5',
};

// Between cells: horizontal dividers while stacked, vertical dividers from `md`.
const CELL_DIVIDER_CLASS = 'divide-y md:divide-y-0 md:divide-x divide-border';

/**
 * Heading row used inside a `BorderedPageSection`, or on its own inside a cell of
 * one (the dashboard KPI cells). The title uses the `admin-text-section` role
 * (14/20 on desktop, 12/16 on phones); `right` is a link, pill or control kept at
 * the end of the row.
 */
export function BorderedPageSectionHeader({
  title,
  right,
}: {
  title?: ReactNode;
  right?: ReactNode;
}) {
  const heading =
    title === undefined ? (
      <span />
    ) : (
      <h3 className="admin-text-section mb-1">{title}</h3>
    );
  if (!right) return heading;
  return (
    <div className="flex items-start justify-between gap-2 max-sm:items-center">
      {heading}
      {right}
    </div>
  );
}

/**
 * The standard bordered page section: a full-bleed block that reaches the page
 * edges, is framed by divider borders (no rounded card, layout rule 1) and keeps
 * the page gutter as inner padding on every screen size.
 *
 * Use it for a block of a page that is not a record list or a tile row: the
 * dashboard's KPI row and chart block, settings groups, form groups, a chart or
 * map with its own heading. Use `DataCard` (+ `DataCardHeader` and `TableSurface`)
 * for filters and records shown in a standard table, and `MetricsGrid` /
 * `MetricCard` for a row of metric tiles; those carry their own top border.
 *
 * - `title` / `right`: optional heading row (see `BorderedPageSectionHeader`).
 *   Omit both when the content draws its own headings, as the dashboard cells do.
 * - `dividers`: `top` (default), `bottom`, `both` or `none`.
 * - `padding`: `top` (default, `pt-5`), `y` (`py-5`) or `none` when the cells pad
 *   themselves.
 * - `divideCells`: dividers between the direct children (horizontal while
 *   stacked, vertical from `md`), as in the dashboard KPI row.
 * - `className`: added to the frame. With no heading, put the grid classes here
 *   (the children then are the grid items). With a heading, use `contentClassName`
 *   so the grid starts below it; the Tailwind classes must be written in full at
 *   the call site.
 */
export function BorderedPageSection({
  title,
  right,
  dividers = 'top',
  padding = 'top',
  divideCells = false,
  className = '',
  contentClassName,
  id,
  children,
}: {
  title?: ReactNode;
  right?: ReactNode;
  dividers?: BorderedPageSectionDividers;
  padding?: BorderedPageSectionPadding;
  divideCells?: boolean;
  className?: string;
  contentClassName?: string;
  id?: string;
  children: ReactNode;
}) {
  const hasHeading = title !== undefined || right !== undefined;
  const frameClass = [
    DIVIDER_CLASS[dividers],
    PAGE_BLEED_X,
    PADDING_CLASS[padding],
    divideCells ? CELL_DIVIDER_CLASS : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      id={id}
      className={frameClass}
    >
      {hasHeading ? (
        <BorderedPageSectionHeader
          title={title}
          right={right}
        />
      ) : null}
      {contentClassName ? (
        <div className={contentClassName}>{children}</div>
      ) : (
        children
      )}
    </div>
  );
}
