import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Renders children at a fixed design size and scales them to fit the available space,
 * so the device always fills the screen with no scrolling at any window size.
 */
export function FitToScreen({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      setScale(Math.max(0.1, Math.min(r.width / width, r.height / height) * 0.99));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);

  return (
    <div ref={ref} className="fit">
      <div
        className="fit-inner"
        style={{ width, height, transform: `translate(-50%, -50%) scale(${scale})`, visibility: scale ? 'visible' : 'hidden' }}
      >
        {children}
      </div>
    </div>
  );
}
