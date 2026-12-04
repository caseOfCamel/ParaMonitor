import { useState } from 'react';
import { defaultScenario } from '../shared/scenario';
import { ROOM_CODE_LENGTH, normalizeCode, type SyncBackend } from '../sync';
import { navigate } from '../nav';

export function Landing({ backend }: { backend: SyncBackend }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const host = async () => {
    setBusy(true);
    setErr(null);
    try {
      const c = await backend.createRoom('Training session', defaultScenario(backend.serverNow()));
      navigate(`/host/${c}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = normalizeCode(code);
    if (c.length !== ROOM_CODE_LENGTH) return setErr(`Room codes have ${ROOM_CODE_LENGTH} letters.`);
    if (!(await backend.roomExists(c))) return setErr(`No room ${c}. Check the code with your instructor.`);
    navigate(`/join/${c}`);
  };

  return (
    <div className="landing">
      <div className="landing-card">
        <div className="logo-mark" aria-hidden>
          <svg viewBox="0 0 64 32" width="96" height="48">
            <polyline points="0,18 14,18 18,12 22,18 26,18 30,2 34,30 38,18 46,18 50,14 54,18 64,18" fill="none" stroke="#3cff5a" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
        </div>
        <h1>ParaMonitor</h1>
        <p className="tag">Monitor / defibrillator simulator for paramedic training</p>
        <p className="disclaimer">Training simulator only. Never use on patients.</p>

        <div className="landing-actions">
          <div className="landing-box">
            <h2>Instructor</h2>
            <p>Create a room, control the patient and choose what learners can see.</p>
            <button className="primary big" disabled={busy} onClick={host}>
              {busy ? 'Creating…' : 'Host a session'}
            </button>
          </div>
          <form className="landing-box" onSubmit={join}>
            <h2>Learner</h2>
            <p>Enter the {ROOM_CODE_LENGTH}-letter code from your instructor.</p>
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(normalizeCode(e.target.value))}
              placeholder="ABCD"
              autoCapitalize="characters"
              autoComplete="off"
              aria-label="Room code"
            />
            <button className="primary big" type="submit">
              Join
            </button>
          </form>
        </div>
        {err && <p className="error">{err}</p>}
        {backend.kind === 'local' && (
          <p className="local-note">
            Local demo mode: no Firebase config found, so rooms only sync between tabs of this browser. See README to connect Firebase.
          </p>
        )}
      </div>
    </div>
  );
}
