import { useLayoutEffect, useState } from 'react';

/**
 * On wide screens (three-column instructor layout), caps a scrolling list so its card ends at
 * the bottom of the window instead of making the whole page scroll. Narrower layouts keep the
 * CSS max-height. Returns a callback ref for the list.
 */
export function useFitHeight({ minPx = 160, bottomPx = 40, minWidth = 1200 } = {}) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!el) return;
    const fit = () => {
      if (window.innerWidth < minWidth) {
        el.style.maxHeight = '';
        return;
      }
      const top = el.getBoundingClientRect().top + window.scrollY;
      // leave room for any cards below this one in its column (e.g. Monitor Brand under the notes)
      let below = 0;
      for (let n = el.closest('.card')?.nextElementSibling; n; n = n.nextElementSibling) below += n.getBoundingClientRect().height + 14;
      el.style.maxHeight = `${Math.max(minPx, Math.floor(window.innerHeight - top - bottomPx - below))}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    // cards above it open, close and grow (collapsibles, the shock "Convert" row, the header)
    const ro = new ResizeObserver(fit);
    const grid = el.closest('.host-grid');
    const head = document.querySelector('.host-head');
    if (grid) ro.observe(grid);
    if (head) ro.observe(head);
    return () => {
      window.removeEventListener('resize', fit);
      ro.disconnect();
    };
  }, [el, minPx, bottomPx, minWidth]);
  return setEl;
}
