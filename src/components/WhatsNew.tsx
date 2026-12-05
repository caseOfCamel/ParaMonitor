import { useEffect, useState } from 'react';
import { hasNews, markNewsSeen, NEWS } from '../shared/whatsNew';

/**
 * A small "New in v2.1" chip. Opening it shows the panel; opening or closing it (×) hides the
 * chip for good on this device, until the next release with news.
 */
export function WhatsNew({ className = '' }: { className?: string }) {
  const [show, setShow] = useState(() => hasNews());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!show && !open) return null;
  const dismiss = () => {
    markNewsSeen();
    setShow(false);
  };

  return (
    <>
      {show && (
        <span className={`wn-chip ${className}`}>
          <button
            type="button"
            className="wn-open"
            onClick={() => {
              setOpen(true);
              dismiss();
            }}
          >
            <span className="wn-dot" aria-hidden="true" />
            New in {NEWS.version}
          </button>
          <button type="button" className="wn-x" aria-label="Hide what's new" title="Hide" onClick={dismiss}>
            ×
          </button>
        </span>
      )}
      {open && (
        <div className="wn-backdrop" onClick={() => setOpen(false)}>
          <div className="wn-panel" role="dialog" aria-modal="true" aria-labelledby="wn-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="wn-title">What’s new in PAR2Monitor {NEWS.version}</h2>
            <ul>
              {NEWS.items.map((it) => (
                <li key={it.title}>
                  <b>{it.title}</b>
                  <p>{it.text}</p>
                  <p className="wn-where">{it.where}</p>
                </li>
              ))}
            </ul>
            <button type="button" className="primary" autoFocus onClick={() => setOpen(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
