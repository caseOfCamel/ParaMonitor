import { useEffect, useRef } from 'react';
import { SAMPLE_HZ, type Channel, type MonitorEngine } from './engine';

export interface StripProps {
  engine: MonitorEngine;
  channel: Channel;
  color: string;
  /** Show the trace. When false the strip is blank (sensor not connected). */
  enabled: boolean;
  /** Visible trace width in mm; with sweep speed this sets seconds on screen. */
  widthMm?: number;
  sweepMmPerSec?: number;
  /** Value at the bottom and top of the strip. */
  range: [number, number];
  lineWidth?: number;
  /** Fill under the trace (capnography on some monitors). */
  fill?: boolean;
  className?: string;
}

/**
 * Classic sweep display: the trace is drawn left to right and an erase bar clears the old
 * trace just ahead of the write point. Default 25 mm/s over a ~115 mm wide trace.
 */
export function WaveformStrip({ engine, channel, color, enabled, widthMm = 115, sweepMmPerSec = 25, range, lineWidth = 2, fill = false, className }: StripProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cfg = useRef({ color, enabled, range, widthMm, sweepMmPerSec, lineWidth, fill });
  cfg.current = { color, enabled, range, widthMm, sweepMmPerSec, lineWidth, fill };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    let ratio = 1;
    let frame = 0;
    let lastIdx = -1;
    let lastX = 0;
    let lastY = 0;
    let wasEnabled = cfg.current.enabled;

    // Draw in layout pixels; the backing store follows the on-screen size, which can
    // differ from layout size when the device is CSS-scaled to fit the window.
    const resize = () => {
      const lw = Math.max(1, canvas.clientWidth);
      const lh = Math.max(1, canvas.clientHeight);
      const r = canvas.getBoundingClientRect();
      const nextRatio = (window.devicePixelRatio || 1) * (r.width > 0 ? r.width / lw : 1);
      if (lw === w && lh === h && Math.abs(nextRatio - ratio) < 0.01) return;
      w = lw;
      h = lh;
      ratio = nextRatio;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      lastIdx = -1;
      lastX = 0;
      lastY = 0;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawer = {
      draw: (eng: MonitorEngine) => {
        const c = cfg.current;
        if (++frame % 30 === 0) resize();
        if (!c.enabled) {
          if (wasEnabled) ctx.clearRect(0, 0, w, h);
          wasEnabled = false;
          lastIdx = -1;
          lastX = 0;
          lastY = 0;
          return;
        }
        wasEnabled = true;
        const pxPerSec = (w / c.widthMm) * c.sweepMmPerSec;
        const sweepSec = w / pxPerSec;
        const head = eng.head - 1;
        if (head < 0) return;
        if (lastIdx < 0 || lastIdx < eng.oldest()) lastIdx = Math.max(eng.oldest(), head - 2);
        if (head <= lastIdx) return;

        const [lo, hi] = c.range;
        const yOf = (v: number) => {
          const f = (v - lo) / (hi - lo);
          return Math.min(h - 1, Math.max(1, h - f * h));
        };
        const xOf = (i: number) => {
          const t = i / SAMPLE_HZ;
          return ((t % sweepSec) / sweepSec) * w;
        };

        // erase ahead of the write point
        const gap = Math.max(10, w * 0.03);
        const x0 = xOf(lastIdx);
        const x1 = xOf(head);
        const eraseFrom = x0 + 1;
        const eraseTo = x1 + gap;
        if (x1 >= x0) {
          ctx.clearRect(eraseFrom, 0, eraseTo - eraseFrom, h);
          if (eraseTo > w) ctx.clearRect(0, 0, eraseTo - w, h);
        } else {
          ctx.clearRect(eraseFrom, 0, w - eraseFrom, h);
          ctx.clearRect(0, 0, eraseTo, h);
        }

        if (c.fill) {
          ctx.fillStyle = c.color;
          const base = yOf(c.range[0] < 0 ? 0 : c.range[0]);
          let px = x0;
          for (let i = lastIdx + 1; i <= head; i++) {
            const x = xOf(i);
            const y = yOf(eng.value(channel, i));
            const left = x < px ? x : px;
            ctx.fillRect(left, Math.min(y, base), Math.max(1, x - left), Math.abs(base - y));
            px = x;
          }
        }
        ctx.strokeStyle = c.color;
        ctx.lineWidth = c.lineWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (lastX === 0 && lastY === 0) {
          lastX = x0;
          lastY = yOf(eng.value(channel, lastIdx));
        }
        ctx.moveTo(lastX, lastY);
        for (let i = lastIdx + 1; i <= head; i++) {
          const x = xOf(i);
          const y = yOf(eng.value(channel, i));
          if (x < lastX) {
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
          lastX = x;
          lastY = y;
        }
        ctx.stroke();
        lastIdx = head;
      },
    };
    const unregister = engine.register(drawer);
    return () => {
      unregister();
      ro.disconnect();
    };
  }, [engine, channel]);

  return <canvas ref={canvasRef} className={className} style={{ width: '100%', height: '100%', display: 'block' }} />;
}
