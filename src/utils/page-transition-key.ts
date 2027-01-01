import type { Location } from 'react-router-dom';

const DRIVER_PAGE = /^\/drivers\/[^/]+\/?$/;

/**
 * The layout builds a page anew when this key changes. On the driver page the tab belongs to the page that is
 * open, so it stays out of the key: focus, messages and scroll position survive a change of tab.
 * Other pages with `?tab=` need the rebuild: Marketing Messages carries its feedback through it, and Pending
 * Approvals reads its tab once.
 */
export function pageTransitionKey({
  pathname,
  search,
  hash,
}: Pick<Location, 'pathname' | 'search' | 'hash'>): string {
  if (!DRIVER_PAGE.test(pathname)) return `${pathname}${search}${hash}`;
  const params = new URLSearchParams(search);
  params.delete('tab');
  return `${pathname}?${params}${hash}`;
}
