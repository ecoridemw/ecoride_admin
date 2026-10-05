import type { FloatingOptions } from 'react-joyride';
import type { PageTourTarget } from './page-tour-registry';

const MARGIN = 16;

export function resolvePageTourTarget(
  target: PageTourTarget,
): HTMLElement | null {
  const element =
    typeof target === 'string'
      ? document.querySelector(target)
      : typeof target === 'function'
        ? target()
        : target.current;
  if (
    !(element instanceof HTMLElement) ||
    !element.getClientRects().length
  )
    return null;
  const style = getComputedStyle(element);
  return style.visibility === 'hidden' ||
    style.display === 'none'
    ? null
    : element;
}

export function waitForTourTarget(
  target: PageTourTarget,
  signal: AbortSignal,
): Promise<HTMLElement> {
  return new Promise((resolve, reject) => {
    let frame = 0;
    const deadline = performance.now() + 15_000;
    const cleanup = () => {
      cancelAnimationFrame(frame);
      signal.removeEventListener('abort', abort);
    };
    const abort = () => {
      cleanup();
      reject(
        new DOMException(
          'Page guide cancelled',
          'AbortError',
        ),
      );
    };
    const check = () => {
      if (signal.aborted) {
        abort();
        return;
      }
      const element = resolvePageTourTarget(target);
      if (element) {
        cleanup();
        resolve(element);
      } else if (performance.now() >= deadline) {
        cleanup();
        reject(new Error('Page guide target unavailable'));
      } else frame = requestAnimationFrame(check);
    };
    signal.addEventListener('abort', abort, { once: true });
    check();
  });
}

function settled(
  element: HTMLElement,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve) => {
    let frame = 0,
      stable = 0;
    let lastTop = element.scrollTop,
      lastLeft = element.scrollLeft;
    const started = performance.now();
    const finish = () => {
      cancelAnimationFrame(frame);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const check = () => {
      if (signal.aborted) {
        finish();
        return;
      }
      const unchanged =
        Math.abs(element.scrollTop - lastTop) < 0.5 &&
        Math.abs(element.scrollLeft - lastLeft) < 0.5;
      stable = unchanged ? stable + 1 : 0;
      lastTop = element.scrollTop;
      lastLeft = element.scrollLeft;
      if (
        (stable >= 3 &&
          performance.now() - started > 100) ||
        performance.now() - started > 1600
      )
        finish();
      else frame = requestAnimationFrame(check);
    };
    signal.addEventListener('abort', finish, {
      once: true,
    });
    frame = requestAnimationFrame(check);
  });
}

/** Reveal partially clipped targets as well as fully off-screen ones, inside every scroll ancestor. */
export async function revealTourTarget(
  target: HTMLElement,
  signal: AbortSignal,
): Promise<void> {
  const ancestors: HTMLElement[] = [];
  for (
    let node = target.parentElement;
    node;
    node = node.parentElement
  ) {
    const style = getComputedStyle(node);
    if (
      /(auto|scroll|hidden)/.test(
        style.overflowX + style.overflowY,
      ) &&
      (node.scrollHeight > node.clientHeight ||
        node.scrollWidth > node.clientWidth)
    )
      ancestors.push(node);
  }
  const root = document.scrollingElement;
  if (
    root instanceof HTMLElement &&
    !ancestors.includes(root)
  )
    ancestors.push(root);
  const behavior = matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches
    ? 'instant'
    : 'smooth';
  for (const ancestor of ancestors) {
    if (signal.aborted || !target.isConnected) return;
    const rect = target.getBoundingClientRect();
    const viewport =
      ancestor === root
        ? {
            top: 0,
            left: 0,
            bottom: innerHeight,
            right: innerWidth,
          }
        : ancestor.getBoundingClientRect();
    const top =
      Math.max(viewport.top + ancestor.clientTop, 0) +
      MARGIN;
    const bottom =
      Math.min(viewport.bottom, innerHeight) - MARGIN;
    const left =
      Math.max(viewport.left + ancestor.clientLeft, 0) +
      MARGIN;
    const right =
      Math.min(viewport.right, innerWidth) - MARGIN;
    // An ancestor can itself be below the viewport; scroll its contents first using its own dimensions.
    const availableHeight =
      bottom > top
        ? bottom - top
        : ancestor.clientHeight - MARGIN * 2;
    const availableWidth =
      right > left
        ? right - left
        : ancestor.clientWidth - MARGIN * 2;
    const deltaY =
      rect.top < top || rect.bottom > bottom
        ? rect.height > availableHeight
          ? rect.top - top
          : rect.top -
            top -
            (availableHeight - rect.height) / 2
        : 0;
    const deltaX =
      rect.left < left || rect.right > right
        ? rect.width > availableWidth
          ? rect.left - left
          : rect.left -
            left -
            (availableWidth - rect.width) / 2
        : 0;
    if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1)
      continue;
    ancestor.scrollTo({
      top: ancestor.scrollTop + deltaY,
      left: ancestor.scrollLeft + deltaX,
      behavior,
    });
    await settled(ancestor, signal);
  }
}

/** Keep the existing large-target card centred in the visible content area. */
export const pageTourFloatingOptions: FloatingOptions = {
  strategy: 'fixed',
  hideArrow: true,
  autoUpdate: { ancestorScroll: true, elementResize: true },
  middleware: [
    {
      name: 'ecoride-visible-card',
      fn({ x, y, rects, elements }) {
        const target = elements.reference;
        const content =
          target instanceof HTMLElement
            ? target.closest('[data-tour="page-content"]')
            : null;
        const area = content?.getBoundingClientRect();
        const left = Math.max(MARGIN, area?.left ?? MARGIN);
        const right = Math.min(
          innerWidth - MARGIN,
          area?.right ?? innerWidth - MARGIN,
        );
        const top = Math.max(MARGIN, area?.top ?? MARGIN);
        const bottom = Math.min(
          innerHeight - MARGIN,
          area?.bottom ?? innerHeight - MARGIN,
        );
        const large =
          rects.reference.height >= innerHeight * 0.5;
        return {
          x: Math.max(
            left,
            Math.min(
              large
                ? (left + right - rects.floating.width) / 2
                : x,
              right - rects.floating.width,
            ),
          ),
          y: Math.max(
            top,
            Math.min(
              large
                ? (top + bottom - rects.floating.height) / 2
                : y,
              bottom - rects.floating.height,
            ),
          ),
        };
      },
    },
  ],
};
