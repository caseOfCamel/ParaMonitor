import { useEffect, useState, type FormEvent } from 'react';
import {
  clearPending,
  loadPending,
  looksLikeEmail,
  normalizeEmail,
  resendWaitSec,
  savePending,
  schoolForEmail,
  signInError,
  whichEmailsWork,
  type ReturnTo,
} from '../auth';
import { useSchoolUser } from '../cases/loadCourse';
import { LogoFull } from '../components/Logo';
import { VersionTag } from '../components/VersionTag';
import { navigate } from '../nav';
import { FINISH_PATH } from '../route';

/** How long "Check your email" stays up when coming back to this screen. */
const SENT_SCREEN_MS = 60 * 60_000;

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="landing">
      <div className="landing-card narrow signin">
        <LogoFull size={84} />
        {children}
        <div className="landing-version">
          PAR2Monitor <VersionTag />
        </div>
      </div>
    </div>
  );
}

/** School sign-in: type the school email, get a link. Already signed in: where to go next. */
export function SignInPage({ from }: { from: ReturnTo }) {
  const { auth, user } = useSchoolUser();
  const [pending, setPending] = useState(loadPending);
  const [email, setEmail] = useState(pending?.email ?? '');
  const [sent, setSent] = useState(() => !!pending && Date.now() - pending.sentAt < SENT_SCREEN_MS);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const returnTo = from ?? pending?.returnTo ?? null;

  useEffect(() => {
    if (!sent) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sent]);

  if (!auth || user === undefined)
    return (
      <Card>
        <p className="tag">Checking sign-in…</p>
      </Card>
    );

  if (user)
    return (
      <Card>
        <h2>You're signed in</h2>
        <p className="signin-who">
          <b>{user.email}</b>
          {user.school && <span>{user.school.name}</span>}
        </p>
        {returnTo === 'host' && <p className="tag">Hosting a session in another tab? Go back to it: Lab Scenarios opens by itself.</p>}
        <button className="primary big" onClick={() => navigate('/solo')}>
          Solo practice
        </button>
        <button className="ghost" onClick={() => navigate('/')}>
          Main menu
        </button>
      </Card>
    );

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const addr = normalizeEmail(email);
    if (!looksLikeEmail(addr)) return setErr("That isn't a valid email address.");
    // the reports reader may use any email; everyone else needs a school one
    if (returnTo !== 'reports' && !schoolForEmail(addr)) return setErr(`PAR2Monitor works with school emails only. ${whichEmailsWork()}`);
    setBusy(true);
    setErr(null);
    try {
      await auth.sendLink(addr, location.origin + FINISH_PATH);
      const p = { email: addr, returnTo, sentAt: Date.now() };
      savePending(p);
      setPending(p);
      setNow(Date.now());
      setSent(true);
    } catch (x) {
      setErr(signInError(x, 'send'));
    } finally {
      setBusy(false);
    }
  };

  if (sent && pending) {
    const wait = resendWaitSec(pending.sentAt, now);
    const demo = auth.demoLink?.();
    return (
      <Card>
        <h2>Check your Junk folder</h2>
        <p className="tag">
          We sent a sign-in link to <b>{pending.email}</b>.
        </p>
        <div className="signin-junk" role="note">
          The email <b>will be in your Junk folder</b>, not your inbox. It takes about <b>15 to 30 seconds</b> to arrive. Open Junk and look for the email
          from <b>{auth.sender}</b>.
        </div>
        <ul className="signin-tips">
          <li>Open the link on this device, in this browser, to sign in here.</li>
        </ul>
        {demo && (
          <button className="primary big" onClick={() => location.assign(demo)}>
            Demo: open the sign-in link
          </button>
        )}
        <button className="big" disabled={busy || wait > 0} onClick={() => void send()}>
          {busy ? 'Sending…' : wait > 0 ? `Send a new link (${wait}s)` : 'Send a new link'}
        </button>
        <button
          className="ghost"
          onClick={() => {
            clearPending();
            setPending(null);
            setSent(false);
            setErr(null);
          }}
        >
          Use a different email
        </button>
        {err && <p className="error">{err}</p>}
        <button className="ghost" onClick={() => navigate(returnTo === 'solo' ? '/solo' : '/')}>
          {returnTo === 'solo' ? 'Back to Solo practice' : 'Main menu'}
        </button>
      </Card>
    );
  }

  return (
    <Card>
      <form className="signin-form" onSubmit={send}>
        <h2>School sign-in</h2>
        <p className="tag">Sign in with your school email to open your course cases in Solo practice and Lab Scenarios. No password: we email you a link, and it will land in your <b>Junk</b> folder in about 15 to 30 seconds.</p>
        <input
          className="name-input"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@fanshaweonline.ca"
          aria-label="School email"
          disabled={busy}
        />
        <button className="primary big" type="submit" disabled={busy || !email.trim()}>
          {busy ? 'Sending…' : 'Send sign-in link'}
        </button>
        {err && <p className="error">{err}</p>}
        <button type="button" className="ghost" onClick={() => navigate(returnTo === 'solo' ? '/solo' : '/')}>
          {returnTo === 'solo' ? 'Back to Solo practice' : 'Main menu'}
        </button>
      </form>
    </Card>
  );
}

/**
 * The page the email's link opens. It waits for a button press, so an email scanner that opens
 * the link can't use it up.
 */
export function FinishSignIn({ onDone }: { onDone: (path: string) => void }) {
  const { auth, user } = useSchoolUser();
  const [pending] = useState(loadPending);
  const [email, setEmail] = useState(pending?.email ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const returnTo = pending?.returnTo ?? null;
  const after = returnTo === 'solo' ? '/solo' : returnTo === 'host' ? '/signin/host' : returnTo === 'reports' ? '/reports' : '/';

  if (!auth || user === undefined)
    return (
      <Card>
        <p className="tag">Checking the link…</p>
      </Card>
    );

  if (!auth.isSignInLink(location.href))
    return (
      <Card>
        <h2>This link isn't complete</h2>
        <p className="tag">Open the whole link from the email, or send a new one.</p>
        <button className="primary big" onClick={() => onDone('/signin')}>
          Send a new link
        </button>
      </Card>
    );

  const finish = async (e: FormEvent) => {
    e.preventDefault();
    const addr = normalizeEmail(email);
    if (!looksLikeEmail(addr)) return setErr('Type the email the link was sent to.');
    setBusy(true);
    setErr(null);
    try {
      await auth.finish(addr, location.href);
      clearPending();
      onDone(after);
    } catch (x) {
      setErr(signInError(x, 'finish'));
      setBusy(false);
    }
  };

  // opened in another browser (often a phone email app's own browser): the email isn't known here
  const otherBrowser = !pending;
  const expired = !!err && /expired/.test(err);
  return (
    <Card>
      <form className="signin-form" onSubmit={finish}>
        <h2>Finish signing in</h2>
        {user && <p className="tag">This browser is signed in as {user.email}. Finishing switches it to the email below.</p>}
        {otherBrowser ? (
          <>
            <p className="tag">Type the school email this link was sent to.</p>
            <input
              className="name-input"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="off"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@fanshaweonline.ca"
              aria-label="School email"
              disabled={busy}
            />
          </>
        ) : null}
        <button className="primary big" type="submit" disabled={busy || !email.trim()}>
          {busy ? 'Signing in…' : otherBrowser ? 'Finish signing in' : `Finish signing in as ${pending.email}`}
        </button>
        {err && <p className="error">{err}</p>}
        {expired && (
          <button type="button" className="big" onClick={() => onDone('/signin')}>
            Send a new link
          </button>
        )}
        {otherBrowser && (
          <div className="signin-tips">
            <p>
              Phone email apps often open links in their own browser. To stay signed in where you use PAR2Monitor, copy this link into Safari or Chrome
              instead.
            </p>
            <button
              type="button"
              className="ghost"
              onClick={() =>
                void navigator.clipboard?.writeText(location.href).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
            >
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          </div>
        )}
      </form>
    </Card>
  );
}
