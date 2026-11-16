export const SUBTITLE_STYLE_3 = 'text-sm max-sm:text-xs font-medium text-foreground';
export const SUBTITLE_STYLE_2 = 'text-base max-sm:text-xs font-medium text-foreground';
export const SUBTITLE_STYLE_4_SUPER = 'text-xl max-sm:text-base font-medium text-foreground';
export const TITLE_STYLE_1 = 'text-lg max-sm:text-base font-medium text-foreground';
/**
 * Footer of a side panel (Save, Cancel and other actions). Put it in an element with this class as the
 * LAST child of the panel's scrolling content and it stays on the bottom edge of the `AdminSidePanel` while
 * the form scrolls above it, at every width.
 * - `sticky bottom-0` needs the panel itself to be the scroll container, so `.admin-panel-footer` is also the
 *   hook for the `index.css` rules that stop the wrappers around it (`min-h-full` + `overflow-y-auto` /
 *   `overflow-hidden`) from shrinking and scrolling on their own.
 * - `!bottom-0` replaces the older per-panel `max-sm:bottom-[-1rem]` offsets that hid the footer padding.
 * - `-mx-4 px-4` bleeds the bar to the panel edges (the panel content sits on `p-4`; phones use the 16px gutter).
 * - Phones add the bottom safe-area inset to the padding so the buttons clear the home indicator.
 * `mt-auto` pins the footer to the bottom of a short panel when its wrapper is a flex column.
 * An opaque `bg-muted` keeps scrolled content from showing through. Do not add `sticky` in the consumer.
 */
export const PANEL_BOTTOM_STYLE =
  'admin-panel-footer sticky !bottom-0 z-10 mt-auto flex justify-end gap-2 bg-muted border-y border-border py-4 px-4 -mx-4 max-sm:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]';
export const GRID_STYLE_PROMOS =
  'grid grid-cols-1 gap-2 sm:grid-cols-2 pt-4 pb-2 border-t border-border px-4 -mx-4';
export const GRID_STYLE_PROMOS_NO_BORDER =
  'grid grid-cols-1 gap-2 sm:grid-cols-2 pt-0 pb-0 px-4 -mx-4';
export const GRID_STYLE_PROMOS_2 =
  'grid grid-cols-1 gap-2 sm:grid-cols-2 pt-4 pb-2 border-t border-border px-gutter -mx-gutter';
// Full-bleed page blocks. `gutter` is the page gutter (16px on phones, 20px from `sm`),
// so these replace the inline `-mx-5 px-5` pairs that overflowed the 16px phone gutter.
export const PAGE_BLEED_X = '-mx-gutter px-gutter';
export const PAGE_TAB_WRAPPER =
  'mb-0 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between border-b border-border -mx-gutter pb-5';
export const PAGE_TAB_NAV = 'px-gutter';
export const LINK_STYLE_1 =
  'text-xs font-medium underline text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300';
export const ERROR_CARD =
  'rounded-md border border-red-200 bg-red-100 p-3 text-xs text-red-700';
export const CARDED_NUMBERS =
  'text-xs font-medium bg-muted text-foreground px-2 py-1 rounded-full';
export const CARDS_1 =
  'space-y-4 rounded-lg border border-border bg-muted/40 p-4';
export const CARDS_2 =
  'pl-4 space-y-4 py-4 -my-4';
export const CARD_TITLE_1 = 'text-sm max-sm:text-xs z-10 bg-muted-fg-bg-color text-foreground font-medium rounded-t-md -mx-4 -mt-4 px-4 pt-3 pb-2 -mb-2';

// Border
export type BorderPosition = 'l' | 'r' | 'b' | 't';
export type BorderPositions =
  | [BorderPosition, BorderPosition]
  | [BorderPosition, BorderPosition, BorderPosition]
  | [BorderPosition, BorderPosition, BorderPosition, BorderPosition];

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
