import { useEffect, useState } from 'react';
import { hasNews, markNewsSeen, NEWS, OPEN_NEWS_EVENT } from '../shared/whatsNew';
import { navigate } from '../nav';

/**
 * "What's new" popup: opens by itself once per major version (v2, v3…) for people who used the app before
 * (centred on desktop, a bottom sheet on phones). It counts as seen as soon as it shows, so a
 * reload doesn't bring it back. The version label reopens it (see VersionTag `news`).
 * `actions` adds a "Try it" link per item (main menu only: the host screen keeps you in the room).
 */
export function WhatsNew({ actions = false }: { actions?: boolean }) {
  const [open, setOpen] = useState(() => hasNews());

  useEffect(() => {
    if (open) markNewsSeen();
  }, [open]);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_NEWS_EVENT, show);
    return () => window.removeEventListener(OPEN_NEWS_EVENT, show);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  const close = () => setOpen(false);

  return (
    <div className="wn-backdrop" onClick={close}>
      <div className="wn-pop" role="dialog" aria-modal="true" aria-labelledby="wn-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="wn-close" aria-label="Close what's new" onClick={close}>
          ×
        </button>
        <div className="wn-badge">NEW</div>
        <h2 id="wn-title">What’s new in PAR2Monitor</h2>
        <p className="wn-note">
          <b>{NEWS.note}</b>
        </p>
        <ul>
          {NEWS.items.map((it) => (
            <li key={it.title}>
              <span className="wn-icon" aria-hidden="true">
                {it.icon}
              </span>
              <div>
                <b>{it.title}</b>
                <p>{it.text}</p>
                {actions && (
                  <button
                    type="button"
                    className="wn-link"
                    onClick={() => {
                      close();
                      navigate(it.action.path);
                    }}
                  >
                    {it.action.label} →
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className="primary big wn-got" autoFocus onClick={close}>
          Got it
        </button>
        <p className="wn-foot">Open this again any time from What’s new on the main menu.</p>
      </div>
    </div>
  );
}

/** Small "What's new" button for the main menu corner: always there, opens the popup. */
export function WhatsNewButton() {
  return (
    <button type="button" className="wn-chip" onClick={() => window.dispatchEvent(new Event(OPEN_NEWS_EVENT))}>
      <span className="wn-dot" aria-hidden="true" />
      What’s new
    </button>
  );
}
