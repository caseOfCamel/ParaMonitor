import type { SchoolAuth, SchoolUser, Unsubscribe } from './schoolAuth';
import { normalizeEmail, schoolForEmail } from './schools';

const USER_KEY = 'paramonitor:demo:schoolUser';
const LINK_KEY = 'paramonitor:demo:signinLink';

/**
 * Local demo school sign-in (no Firebase): "sending" a link only stores it, and the sign-in
 * screen shows it as a button. Each link works once, like the real ones. Case files for the
 * demo go in localStorage under paramonitor:school:<school key> (testing only).
 */
export class LocalSchoolAuth implements SchoolAuth {
  readonly kind = 'local' as const;
  readonly sender = 'the local demo (no email is sent)';

  private read(): SchoolUser | null {
    const email = localStorage.getItem(USER_KEY);
    return email ? { email, school: schoolForEmail(email) } : null;
  }

  onUser(cb: (user: SchoolUser | null) => void): Unsubscribe {
    const fire = () => cb(this.read());
    const onStorage = (e: StorageEvent) => {
      if (e.key === USER_KEY || e.key === null) fire();
    };
    const onLocal = () => fire();
    window.addEventListener('storage', onStorage);
    window.addEventListener('paramonitor:demo-user', onLocal);
    queueMicrotask(fire);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('paramonitor:demo-user', onLocal);
    };
  }

  private setUser(email: string | null) {
    if (email) localStorage.setItem(USER_KEY, email);
    else localStorage.removeItem(USER_KEY);
    window.dispatchEvent(new Event('paramonitor:demo-user'));
  }

  async sendLink(email: string, continueUrl: string): Promise<void> {
    const code = Math.random().toString(36).slice(2);
    const url = new URL(continueUrl);
    url.searchParams.set('mode', 'signIn');
    url.searchParams.set('oobCode', code);
    url.searchParams.set('sync', 'local');
    localStorage.setItem(LINK_KEY, JSON.stringify({ email: normalizeEmail(email), code, url: url.toString() }));
  }

  demoLink(): string | null {
    try {
      return (JSON.parse(localStorage.getItem(LINK_KEY) ?? 'null') as { url: string } | null)?.url ?? null;
    } catch {
      return null;
    }
  }

  isSignInLink(href: string): boolean {
    const p = new URL(href).searchParams;
    return p.get('mode') === 'signIn' && !!p.get('oobCode');
  }

  async finish(email: string, href: string): Promise<void> {
    const code = new URL(href).searchParams.get('oobCode');
    const sent = JSON.parse(localStorage.getItem(LINK_KEY) ?? 'null') as { email: string; code: string } | null;
    if (!sent || sent.code !== code) throw Object.assign(new Error('used or expired'), { code: 'auth/invalid-action-code' });
    if (sent.email !== normalizeEmail(email)) throw Object.assign(new Error('wrong email'), { code: 'auth/invalid-email' });
    localStorage.removeItem(LINK_KEY);
    this.setUser(sent.email);
  }

  async signOut(): Promise<void> {
    this.setUser(null);
  }

  async readCases(schoolKey: string): Promise<unknown> {
    const raw = localStorage.getItem(`paramonitor:school:${schoolKey}`);
    return raw ? (JSON.parse(raw) as unknown) : null;
  }
}
