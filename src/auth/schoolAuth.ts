import type { School } from './schools';

export type Unsubscribe = () => void;

/** "Report misunderstanding" from a solo debrief: the lines the app didn't get, and what was meant. */
export interface MisReport {
  caseId: string;
  version: string;
  lines: { t: number; said: string; why: string; meant: string }[];
}

/** A report as saved: who sent it (their school email) and when (server time, ms). */
export interface StoredReport extends MisReport {
  id: string;
  email: string;
  at: number;
}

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
  /** The address the sign-in emails come from, for the "it will be in Junk" note. */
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
  /** Sends a misunderstanding report to the reports reader. At most one every 20 seconds per user. */
  sendReport(report: MisReport): Promise<void>;
  /** Whether the signed-in user is on the database's admins list (may read reports). */
  isReportsReader(): Promise<boolean>;
  /** Every report, newest first. Reports reader only. */
  readReports(): Promise<StoredReport[]>;
  deleteReport(id: string): Promise<void>;
  /** Local demo only: the last link "sent". */
  demoLink?(): string | null;
}
