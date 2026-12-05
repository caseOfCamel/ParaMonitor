import { useEffect, useState } from 'react';
import { cleanUpMyRooms, rememberRoom } from '../host/myRooms';
import { defaultScenario } from '../shared/scenario';
import { ROOM_CODE_LENGTH, normalizeCode, type SyncBackend } from '../sync';
import { navigate } from '../nav';
import { LogoFull } from '../components/Logo';
import { VersionTag } from '../components/VersionTag';
import { WhatsNew } from '../components/WhatsNew';
import { WhatsNewMock, mockMode } from '../components/WhatsNewMock';
import { useSchoolUser } from '../cases/loadCourse';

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
        {mockMode() === 'banner' && <WhatsNewMock where="landing" />}
        {!mockMode() && <WhatsNew className="wn-landing" />}
        {mockMode() && mockMode() !== 'banner' && <WhatsNewMock where="landing" />}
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
            <p>Practise your course cases on your own, with a debrief at the end. Needs school sign-in.</p>
            <button className="primary big" onClick={() => navigate('/solo')}>
              Solo practice
            </button>
          </div>
        </div>
        <SchoolSignIn />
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

/**
 * School sign-in, apart from Host and Join (which never need it): it opens the course cases in
 * Solo practice and Lab Scenarios. Sign out lives only here.
 */
function SchoolSignIn() {
  const { auth, user } = useSchoolUser();
  const [busy, setBusy] = useState(false);
  const [reader, setReader] = useState(false);
  useEffect(() => {
    if (!auth || !user) return setReader(false);
    let alive = true;
    void auth.isReportsReader().then((ok) => alive && setReader(ok));
    return () => {
      alive = false;
    };
  }, [auth, user]);
  if (!auth || user === undefined) return <div className="school-strip muted">Checking school sign-in…</div>;
  if (!user)
    return (
      <div className="school-strip">
        <div>
          <b>School sign-in</b>
          <span>Sign in with your school email to open your course cases in Solo practice and Lab Scenarios.</span>
        </div>
        <button onClick={() => navigate('/signin')}>Sign in</button>
      </div>
    );
  const signOut = async () => {
    if (!window.confirm(`Sign out ${user.email} on this device? Solo practice and Lab Scenarios will ask you to sign in again.`)) return;
    setBusy(true);
    try {
      await auth.signOut();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="school-strip">
      <div>
        <b>Signed in as {user.email}</b>
        {user.school && <span>{user.school.name}</span>}
      </div>
      <span className="school-strip-buttons">
        {reader && <button onClick={() => navigate('/reports')}>Reports</button>}
        <button className="ghost" disabled={busy} onClick={() => void signOut()}>
          Sign out
        </button>
      </span>
    </div>
  );
}
