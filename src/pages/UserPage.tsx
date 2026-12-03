import { useState } from 'react';
import type { SyncBackend } from '../sync';
import { useDevice } from '../device/useDevice';
import { XSeriesSkin } from '../skins/XSeriesSkin';
import { LP15Skin } from '../skins/LP15Skin';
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

function Device({ backend, code, name }: { backend: SyncBackend; code: string; name: string }) {
  const view = useDevice(backend, code, name);

  if (view.roomMissing)
    return (
      <div className="center-msg">
        Room {code} does not exist. <button onClick={() => navigate('/')}>Back</button>
      </div>
    );
  if (!view.ready) return <div className="center-msg">Connecting to room {code}…</div>;

  const Skin = view.scenario!.skin === 'lp15' ? LP15Skin : XSeriesSkin;
  return (
    <div className="learner" onPointerDown={() => view.actions.unlockAudio()}>
      <div className="learner-bar">
        <span className="lb-room">
          Room <b>{code}</b> · {name}
        </span>
        <button className={`pads-btn ${view.device.padsAttached ? 'on' : ''}`} onClick={view.actions.togglePads}>
          {view.device.padsAttached ? '✓ Pads applied' : 'Apply pads'}
        </button>
        <span className="lb-mode">Mode: {view.device.mode === 'aed' ? 'AED' : 'Manual'}</span>
        <button onClick={view.actions.toggleMute}>{view.muted ? 'Unmute' : 'Mute'}</button>
        <button className="ghost" onClick={() => navigate('/')}>
          Leave
        </button>
      </div>
      <Skin view={view} />
      <p className="learner-foot">Training simulator only. Never use on patients.</p>
    </div>
  );
}
