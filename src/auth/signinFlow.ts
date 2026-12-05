/**
 * The bits of the email-link sign-in that don't need Firebase: what this browser remembers
 * between sending the link and opening it, the resend wait, and plain-English errors.
 */

/** Where the student goes after signing in. "host" means a host tab is waiting in another tab. */
export type ReturnTo = 'solo' | 'host' | 'reports' | null;

export interface Pending {
  email: string;
  returnTo: ReturnTo;
  /** When the last link was sent (ms), for the resend wait. */
  sentAt: number;
}

const KEY = 'paramonitor:signin:pending';
/** The course code that school sign-in replaced. Cleared from devices that still have it. */
export const OLD_COURSE_CODE_KEY = 'paramonitor:solo:code';
export const RESEND_WAIT_MS = 60_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function loadPending(store: Store = localStorage): Pending | null {
  try {
    const p = JSON.parse(store.getItem(KEY) ?? 'null') as Pending | null;
    return p && typeof p.email === 'string' && typeof p.sentAt === 'number' ? { email: p.email, returnTo: p.returnTo ?? null, sentAt: p.sentAt } : null;
  } catch {
    return null;
  }
}

export function savePending(p: Pending, store: Store = localStorage) {
  try {
    store.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage blocked: the finish page will ask for the email */
  }
}

export function clearPending(store: Store = localStorage) {
  try {
    store.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Seconds left before another link can be sent (0 = now). */
export const resendWaitSec = (sentAt: number, now: number) => Math.max(0, Math.ceil((sentAt + RESEND_WAIT_MS - now) / 1000));

/** Turns a Firebase Auth error into a sentence for students. */
export function signInError(e: unknown, step: 'send' | 'finish'): string {
  const code = (e as { code?: string } | null)?.code ?? '';
  switch (code) {
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'This link has expired or was already used. Send a new one.';
    case 'auth/invalid-email':
      return step === 'finish' ? "That email doesn't match the one this link was sent to." : "That isn't a valid email address.";
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'Too many sign-in emails were sent just now. Wait a few minutes, then try again.';
    case 'auth/network-request-failed':
      return 'No connection. Check your internet, then try again.';
    case 'auth/operation-not-allowed':
      return "Email sign-in isn't turned on for this app yet. Tell your instructor.";
    case 'auth/unauthorized-continue-uri':
    case 'auth/unauthorized-domain':
      return "This web address isn't allowed to send sign-in links. Open PAR2Monitor from its usual address.";
    default:
      return `Something went wrong${(e as Error)?.message ? `: ${(e as Error).message}` : '.'}`;
  }
}
