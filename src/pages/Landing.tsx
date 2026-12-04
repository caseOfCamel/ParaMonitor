import { useEffect, useState } from 'react';
import { cleanUpMyRooms, rememberRoom } from '../host/myRooms';
import { defaultScenario } from '../shared/scenario';
import { ROOM_CODE_LENGTH, normalizeCode, type SyncBackend } from '../sync';
import { navigate } from '../nav';
import { LogoFull } from '../components/Logo';
import { VersionTag } from '../components/VersionTag';

export function Landing({ backend }: { backend: SyncBackend }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // delete this device's own rooms that were never ended and are more than a day old
  useEffect(() => {
    void cleanUpMyRooms(backend);
  }, [backend]);

  const host = async () => {
    setBusy(true);
    setErr(null);
    try {
      const c = await backend.createRoom('Training session', defaultScenario(backend.serverNow()));
      rememberRoom(c, backend.serverNow());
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
        <LogoFull size={132} />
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
          <div className="landing-box">
            <h2>Solo practice</h2>
            <p>Practise your course cases on your own, with a debrief at the end. Needs your course code.</p>
            <button className="primary big" onClick={() => navigate('/solo')}>
              Solo practice
            </button>
          </div>
        </div>
        {err && <p className="error">{err}</p>}
        {backend.kind === 'local' && (
          <p className="local-note">
            Local demo mode: no Firebase config found, so rooms only sync between tabs of this browser. See README to connect Firebase.
          </p>
        )}
        <div className="landing-version">
          PAR2Monitor <VersionTag />
        </div>
      </div>
    </div>
  );
}
