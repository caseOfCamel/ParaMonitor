import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, isSignInWithEmailLink, onAuthStateChanged, sendSignInLinkToEmail, signInWithEmailLink, signOut, type Auth } from 'firebase/auth';
import { get, getDatabase, goOffline, goOnline, push, ref, remove, serverTimestamp, update, type Database } from 'firebase/database';
import type { MisReport, SchoolAuth, SchoolUser, StoredReport, Unsubscribe } from './schoolAuth';
import { emailKey, toStoredReports } from './reports';
import { normalizeEmail, schoolForEmail } from './schools';

/**
 * School sign-in on a second Firebase app ("school"), so it has its own signed-in user, saved
 * separately in this browser, and never touches the anonymous user that rooms run on.
 * Its database connection only opens while cases are being read.
 */
export class FirebaseSchoolAuth implements SchoolAuth {
  readonly kind = 'firebase' as const;
  readonly sender: string;
  private auth: Auth;
  private db: Database;
  private reading = 0;

  constructor(options: FirebaseOptions) {
    const app = initializeApp(options, 'school');
    this.auth = getAuth(app);
    this.db = getDatabase(app);
    goOffline(this.db);
    this.sender = `noreply@${options.authDomain ?? 'firebaseapp.com'}`;
  }

  onUser(cb: (user: SchoolUser | null) => void): Unsubscribe {
    return onAuthStateChanged(this.auth, (u) => {
      const email = u?.email ? normalizeEmail(u.email) : null;
      cb(email ? { email, school: schoolForEmail(email) } : null);
    });
  }

  async sendLink(email: string, continueUrl: string): Promise<void> {
    await sendSignInLinkToEmail(this.auth, normalizeEmail(email), { url: continueUrl, handleCodeInApp: true });
  }

  isSignInLink(href: string): boolean {
    return isSignInWithEmailLink(this.auth, href);
  }

  async finish(email: string, href: string): Promise<void> {
    await signInWithEmailLink(this.auth, normalizeEmail(email), href);
  }

  async signOut(): Promise<void> {
    await signOut(this.auth);
  }

  async readCases(schoolKey: string): Promise<unknown> {
    return this.online(async () => {
      const snap = await get(ref(this.db, `schools/${schoolKey}/cases`));
      return snap.exists() ? snap.val() : null;
    });
  }

  /** Opens the database connection for one job, then closes it (it counts against the connection limit). */
  private async online<T>(job: () => Promise<T>): Promise<T> {
    if (this.reading++ === 0) goOnline(this.db);
    try {
      return await job();
    } finally {
      if (--this.reading === 0) goOffline(this.db);
    }
  }

  async sendReport(report: MisReport): Promise<void> {
    const u = this.auth.currentUser;
    if (!u?.email) throw new Error('Sign in with your school email first.');
    await this.online(async () => {
      const id = push(ref(this.db, 'reports')).key!;
      // the report and the sender's last-sent time go in together; the rules check both
      await update(ref(this.db), {
        [`reports/${id}`]: { ...report, email: u.email!.toLowerCase(), uid: u.uid, at: serverTimestamp() },
        [`reportLimits/${u.uid}`]: serverTimestamp(),
      });
    });
  }

  async isReportsReader(): Promise<boolean> {
    const email = this.auth.currentUser?.email;
    if (!email) return false;
    return this.online(async () => {
      try {
        return (await get(ref(this.db, `admins/${emailKey(email)}`))).val() === true;
      } catch {
        return false;
      }
    });
  }

  async readReports(): Promise<StoredReport[]> {
    return this.online(async () => toStoredReports((await get(ref(this.db, 'reports'))).val()));
  }

  async deleteReport(id: string): Promise<void> {
    await this.online(() => remove(ref(this.db, `reports/${id}`)));
  }
}
