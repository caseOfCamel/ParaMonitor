import { useEffect, useState } from 'react';
import type { SyncBackend } from '../sync';
import { useDevice } from '../device/useDevice';
import { XSeriesSkin, XS_W, XS_H } from '../skins/XSeriesSkin';
import { LP15Skin, LP_W, LP_H } from '../skins/LP15Skin';
import { FitToScreen } from '../skins/FitToScreen';
import { navigate } from '../nav';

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

/** Lock the page so the device fills the window and nothing scrolls or bounces. */
function useNoScroll() {
  useEffect(() => {
    document.documentElement.classList.add('no-scroll');
    return () => document.documentElement.classList.remove('no-scroll');
  }, []);
}

function Device({ backend, code, name }: { backend: SyncBackend; code: string; name: string }) {
  const view = useDevice(backend, code, name);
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
  return (
    <div className="learner" onPointerDown={() => view.actions.unlockAudio()}>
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
        <button className="ghost" onClick={() => navigate('/')}>
          Leave
        </button>
      </div>
      {lp ? (
        <FitToScreen width={LP_W} height={LP_H}>
          <LP15Skin view={view} />
        </FitToScreen>
      ) : (
        <FitToScreen width={XS_W} height={XS_H}>
          <XSeriesSkin view={view} />
        </FitToScreen>
      )}
    </div>
  );
}
