import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Renders children at a fixed design size and scales them to fit the available space,
 * so the device always fills the screen with no scrolling at any window size.
 */
export function FitToScreen({
  width,
  height,
  offsetY = 0,
  children,
}: {
  width: number;
  /** Visible height in design pixels. */
  height: number;
  /** Design pixels cropped off the top of the drawing (empty space above the case). */
  offsetY?: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      // Floor to whole pixels so rounding never pushes the device one pixel past the edge.
      setScale(Math.max(0.1, Math.min(Math.floor(r.width) / width, Math.floor(r.height) / height)));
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
        <div style={offsetY ? { marginTop: -offsetY } : undefined}>{children}</div>
      </div>
    </div>
  );
}
