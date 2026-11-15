import { useEffect, useRef, useState } from 'react';

/**
 * Tracks whether a horizontally scrolling strip has more content before or after
 * the visible part, so it can show an edge fade (`.admin-scroll-fade`) that tells
 * the reader a cut-off label is scrollable.
 */
export function useScrollFade<TElement extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<TElement>(null);
  const [fade, setFade] = useState({ start: false, end: false });

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const update = () => {
      const maxScroll = element.scrollWidth - element.clientWidth;
      const next = {
        start: element.scrollLeft > 1,
        end: element.scrollLeft < maxScroll - 1,
      };
      setFade((current) =>
        current.start === next.start && current.end === next.end
          ? current
          : next,
      );
    };
    update();
    element.addEventListener('scroll', update, { passive: true });
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(update);
    observer?.observe(element);
    if (element.firstElementChild) observer?.observe(element.firstElementChild);
    return () => {
      element.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, []);

  return {
    ref,
    fadeProps: {
      'data-fade-start': fade.start ? 'true' : undefined,
      'data-fade-end': fade.end ? 'true' : undefined,
    },
  };
}
