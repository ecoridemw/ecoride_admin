export const SUBTITLE_STYLE_3 =
  'text-sm font-semibold text-foreground';
export const SUBTITLE_STYLE_2 =
  'text-base font-semibold text-foreground';
export const SUBTITLE_STYLE_4_SUPER =
  'text-xl font-semibold text-foreground';
export const TITLE_STYLE_1 =
  'text-lg font-semibold text-foreground';
export const PANEL_BOTTOM_STYLE =
  'flex justify-end gap-3 bg-muted border-y border-border py-4 px-4 -mx-4';
export const GRID_STYLE_PROMOS =
  'grid grid-cols-2 gap-2 pt-4 pb-2 border-t border-border px-4 -mx-4';
export const GRID_STYLE_PROMOS_NO_BORDER =
  'grid grid-cols-2 gap-2 pt-0 pb-0 px-4 -mx-4';
export const GRID_STYLE_PROMOS_2 =
  'grid grid-cols-2 gap-2 pt-4 pb-2 border-t border-border px-5 -mx-5';
export const LINK_STYLE_1 =
  'text-xs font-medium underline text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300';
export const ERROR_CARD =
  'rounded-md border border-red-200 bg-red-100 p-3 text-xs text-red-700';
export const CARDED_NUMBERS =
  'text-xs font-semibold bg-muted text-foreground px-2 py-1 rounded-full';

// Border
export type BorderPosition = 'l' | 'r' | 'b' | 't';
export type BorderPositions =
  | [BorderPosition, BorderPosition]
  | [BorderPosition, BorderPosition, BorderPosition]
  | [
      BorderPosition,
      BorderPosition,
      BorderPosition,
      BorderPosition,
    ];

const BORDER_CLASS_MAP: Record<BorderPosition, string> = {
  l: 'border-l',
  r: 'border-r',
  b: 'border-b',
  t: 'border-t',
};

export function getBorderClasses(
  position?: BorderPosition,
  positions?: BorderPositions,
): string {
  const activePositions: BorderPosition[] =
    positions ?? (position ? [position] : []);
  if (activePositions.length === 0) {
    return 'border-border';
  }
  const borderClasses = Array.from(new Set(activePositions))
    .map((pos) => BORDER_CLASS_MAP[pos])
    .join(' ');
  return `${borderClasses} border-border`;
}
