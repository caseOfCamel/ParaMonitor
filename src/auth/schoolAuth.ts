import type { School } from './schools';

export type Unsubscribe = () => void;

export interface SchoolUser {
  email: string;
  /** The school the email belongs to, or null for an email no longer on the school list. */
  school: School | null;
}

/**
 * The school email sign-in, which opens the course cases.
 *
 * It is kept apart from the anonymous sign-in that rooms use (a second Firebase app with its own
 * sign-in), so signing in or out never changes the device's room id: a host can sign in halfway
 * through a session and keep the room. Two implementations:
 * - FirebaseSchoolAuth: Firebase email link (passwordless) sign-in
 * - LocalSchoolAuth: the local demo, where the "email" is a link shown on screen
 */
export interface SchoolAuth {
  readonly kind: 'firebase' | 'local';
  /** The address the sign-in emails come from, for the "check Junk" tip. */
  readonly sender: string;
  /** Calls back with the signed-in user (or null) once known, and on every change, in any tab. */
  onUser(cb: (user: SchoolUser | null) => void): Unsubscribe;
  /** Emails a sign-in link that opens `continueUrl`. */
  sendLink(email: string, continueUrl: string): Promise<void>;
  /** Whether this address is a sign-in link from the email. */
  isSignInLink(href: string): boolean;
  /** Uses the link. The email must be the one it was sent to. */
  finish(email: string, href: string): Promise<void>;
  signOut(): Promise<void>;
  /** The school's case files, or null when it has none. Only a signed-in user of that school may read them. */
  readCases(schoolKey: string): Promise<unknown>;
  /** Local demo only: the last link "sent". */
  demoLink?(): string | null;
}
