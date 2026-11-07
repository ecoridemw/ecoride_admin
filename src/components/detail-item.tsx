import type { ReactNode } from 'react';

export function DetailItem({
  label,
  value,
  noteValue,
  mono = false,
}: {
  label: string;
  value: ReactNode;
  noteValue?: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground mb-1">
        {label}
      </p>
      <div
        className={`break-words text-xs text-foreground ${mono ? 'font-mono text-[12px]' : ''}`}
      >
        {value || '—'}
        {/* A real space keeps value and note separate for copy and screen readers. */}
        {noteValue && ' '}
        {noteValue && (
          <span className="text-xs pl-2 text-red-600 font-bold">
            {noteValue}
          </span>
        )}
      </div>
    </div>
  );
}
