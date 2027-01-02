import type { ReactNode } from 'react';
import { StatusPill } from '../../../components';
import type { StatePill } from './driver-detail-model';

export const TABLE_CELL = 'px-4 py-2 align-top';
export const RED_OUTLINE_BUTTON = 'btn-outline btn-outline-danger';
/** The figures of a section: two columns on a phone, up to six on a wide screen. */
export const FACT_GRID = 'grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6';

export function Pill({ pill }: { pill: StatePill }) {
  return <StatusPill tone={pill.tone}>{pill.label}</StatusPill>;
}

export function SectionTitle({
  children,
  right,
}: {
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <h2 className="admin-text-section">{children}</h2>
      {right ? (
        <div className="flex flex-wrap items-center gap-2">{right}</div>
      ) : null}
    </div>
  );
}

/** Label and value on one line each, under a small group title. */
export function SettingGroup({
  title,
  rows,
}: {
  title: string;
  rows: Array<[label: string, value: ReactNode]>;
}) {
  return (
    <section aria-label={title}>
      <h3 className="mb-1 text-xs font-medium text-foreground">{title}</h3>
      <dl className="divide-y divide-border border-t border-border">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-center justify-between gap-2 py-1.5 text-xs"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
