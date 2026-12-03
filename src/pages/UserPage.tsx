import { useEffect, useState } from 'react';
import type { SyncBackend } from '../sync';
import { useDevice } from '../device/useDevice';
import { XSeriesSkin, XS_W, XS_H, XS_TOP } from '../skins/XSeriesSkin';
import { LP15Skin, LP_W, LP_H } from '../skins/LP15Skin';
import { FitToScreen } from '../skins/FitToScreen';
import { navigate } from '../nav';
import { pickDock } from '../skins/dock';

const NAME_KEY = 'paramonitor:name';

export function UserPage({ backend, code }: { backend: SyncBackend; code: string }) {
  const [name, setName] = useState<string | null>(() => localStorage.getItem(NAME_KEY));
  const [draft, setDraft] = useState(name ?? '');

  if (!name) {
    return (
      <div className="landing">
        <form
          className="landing-card narrow"
          onSubmit={(e) => {
            e.preventDefault();
            const n = draft.trim().slice(0, 40);
            if (!n) return;
            localStorage.setItem(NAME_KEY, n);
            setName(n);
          }}
        >
          <h1>Join room {code}</h1>
          <p>Your name appears in the instructor&apos;s event log.</p>
          <input className="name-input" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Your name" aria-label="Your name" />
          <button className="primary big" type="submit">
            Start
          </button>
        </form>
      </div>
    );
  }
  return <Device backend={backend} code={code} name={name} />;
}

function useWindowSize() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [size, setSize] = useState(read);
  useEffect(() => {
    const on = () => setSize(read());
    window.addEventListener('resize', on);
    window.visualViewport?.addEventListener('resize', on);
    return () => {
      window.removeEventListener('resize', on);
      window.visualViewport?.removeEventListener('resize', on);
    };
  }, []);
  return size;
}

type FsDoc = Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };

/** Full screen hides the browser's address bar and tabs, which matters most on phones. */
function useFullscreen() {
  const d = document as FsDoc;
  const supported = !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
  const [active, setActive] = useState(false);
  useEffect(() => {
    const on = () => setActive(!!(d.fullscreenElement || d.webkitFullscreenElement));
    document.addEventListener('fullscreenchange', on);
    document.addEventListener('webkitfullscreenchange', on);
    return () => {
      document.removeEventListener('fullscreenchange', on);
      document.removeEventListener('webkitfullscreenchange', on);
    };
  }, [d]);
  const toggle = () => {
    if (d.fullscreenElement || d.webkitFullscreenElement) {
      if (d.exitFullscreen) void d.exitFullscreen();
      else d.webkitExitFullscreen?.();
      return;
    }
    const el = document.documentElement as FsEl;
    if (el.requestFullscreen) void el.requestFullscreen().catch(() => {});
    else el.webkitRequestFullscreen?.();
  };
  return { supported, active, toggle };
}

/** Lock the page so the device fills the window and nothing scrolls or bounces. */
function useNoScroll() {
  useEffect(() => {
    document.documentElement.classList.add('no-scroll');
    return () => document.documentElement.classList.remove('no-scroll');
  }, []);
}

function Device({ backend, code, name }: { backend: SyncBackend; code: string; name: string }) {
  const view = useDevice(backend, code, name);
  const win = useWindowSize();
  const fs = useFullscreen();
  useNoScroll();

  if (view.roomMissing)
    return (
      <div className="center-msg">
        Room {code} does not exist. <button onClick={() => navigate('/')}>Back</button>
      </div>
    );
  if (!view.ready) return <div className="center-msg">Connecting to room {code}…</div>;

  const lp = view.scenario!.skin === 'lp15';
  const on = view.power === 'on';
  const devW = lp ? LP_W : XS_W;
  const devH = lp ? LP_H : XS_H - XS_TOP;
  const dock = pickDock(win.w, win.h, devW, devH);
  // Portrait phone: the monitor is limited by width, so it would be much bigger sideways.
  const suggestRotate = win.h > win.w && win.w < 700;
  return (
    <div className={`learner dock-${dock}`} onPointerDown={() => view.actions.unlockAudio()}>
      <div className="learner-bar">
        <span className="lb-room">
          Room <b>{code}</b> · {name}
        </span>
        {view.power === 'off' && <span className="lb-hint">Press {lp ? 'ON' : 'the power button'} to start the monitor</span>}
        <button className={`pads-btn ${view.device.padsAttached ? 'on' : ''}`} onClick={view.actions.togglePads}>
          {view.device.padsAttached ? '✓ Pads on' : 'Apply pads'}
        </button>
        <button disabled={!on} onClick={() => view.actions.setMode(view.device.mode === 'aed' ? 'manual' : 'aed')} title="Switch AED / manual mode">
          {view.device.mode === 'aed' ? 'AED mode' : 'Manual mode'}
        </button>
        <button onClick={view.actions.toggleMute}>{view.muted ? 'Unmute' : 'Mute'}</button>
        {fs.supported && <button onClick={fs.toggle}>{fs.active ? 'Exit full screen' : 'Full screen'}</button>}
        <button className="ghost" onClick={() => navigate('/')}>
          Leave
        </button>
      </div>
      {lp ? (
        <FitToScreen width={LP_W} height={LP_H}>
          <LP15Skin view={view} />
        </FitToScreen>
      ) : (
        <FitToScreen width={XS_W} height={XS_H - XS_TOP} offsetY={XS_TOP}>
          <XSeriesSkin view={view} />
        </FitToScreen>
      )}
      {suggestRotate && <div className="lb-rotate">⟳ Turn your phone sideways for a bigger monitor</div>}
    </div>
  );
}
