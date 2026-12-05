import { useEffect, useState } from 'react';
import { navigate } from '../nav';

/** MOCKUP ONLY: three ways to make What's new more noticeable. ?wn=popup | banner | toast */
const VERSION = 'v2.3';
const ITEMS = [
  {
    icon: '🎓',
    title: 'School sign-in for Lab Scenarios',
    text: 'Sign in once with your school email to open your course’s lab scenarios and practise cases on your own.',
    action: 'Sign in',
    go: '#signin',
  },
  {
    icon: '🩺',
    title: 'Solo practice',
    text: 'Run your course cases on your own, with the monitor reacting to what you do, and a debrief of what you hit and missed.',
    action: 'Try Solo practice',
    go: '/solo',
  },
];

export function mockMode(): string | null {
  return new URLSearchParams(location.search).get('wn') ?? localStorage.getItem('wnmock');
}

export function WhatsNewMock({ where }: { where: 'landing' | 'host' }) {
  const mode = mockMode();
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (!open || !mode) return null;
  const close = () => setOpen(false);

  if (mode === 'popup')
    return (
      <div className="wnm-backdrop" onClick={close}>
        <div className="wnm-pop" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
          <button className="wnm-close" aria-label="Close" onClick={close}>×</button>
          <div className="wnm-badge">NEW IN {VERSION}</div>
          <h2>What’s new in PAR2Monitor</h2>
          <ul>
            {ITEMS.map((it) => (
              <li key={it.title}>
                <span className="wnm-icon" aria-hidden="true">{it.icon}</span>
                <div>
                  <b>{it.title}</b>
                  <p>{it.text}</p>
                  {where === 'landing' && (
                    <button className="wnm-link" onClick={() => it.go.startsWith('/') && navigate(it.go)}>
                      {it.action} →
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <button className="primary big wnm-got" autoFocus onClick={close}>Got it</button>
          <p className="wnm-foot">Shown once per update. Find it again under the version number.</p>
        </div>
      </div>
    );

  if (mode === 'banner')
    return (
      <div className={`wnm-banner wnm-banner-${where}`} role="status">
        <span className="wnm-badge sm">NEW</span>
        <span className="wnm-banner-text">
          <b>{VERSION}:</b> Solo practice and school sign-in for Lab Scenarios.
        </span>
        <button className="wnm-banner-see">See what’s new</button>
        <button className="wnm-banner-x" aria-label="Close" onClick={close}>×</button>
      </div>
    );

  // toast
  return (
    <div className={`wnm-toast wnm-toast-${where}`} role="status">
      <div className="wnm-toast-head">
        <span className="wnm-badge sm">NEW IN {VERSION}</span>
        <button className="wnm-banner-x" aria-label="Close" onClick={close}>×</button>
      </div>
      <b>Solo practice is here</b>
      <p>Run your course cases on your own and get a debrief. Plus school sign-in for Lab Scenarios.</p>
      <div className="wnm-toast-btns">
        <button className="primary">See what’s new</button>
        <button onClick={close}>Later</button>
      </div>
    </div>
  );
}
