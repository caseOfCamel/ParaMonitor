import { firebaseOptions, useLocalDemo } from '../firebaseConfig';
import type { SchoolAuth } from './schoolAuth';
import { LocalSchoolAuth } from './localSchoolAuth';
import { OLD_COURSE_CODE_KEY } from './signinFlow';

let instance: Promise<SchoolAuth> | null = null;

/** Firebase email link sign-in when configured, otherwise the local demo. */
export function getSchoolAuth(): Promise<SchoolAuth> {
  if (!instance) {
    // the course code that school sign-in replaced: forget it on devices that still have it
    try {
      localStorage.removeItem(OLD_COURSE_CODE_KEY);
    } catch {
      /* ignore */
    }
    instance = (async () => {
      if (useLocalDemo()) return new LocalSchoolAuth();
      const { FirebaseSchoolAuth } = await import('./firebaseSchoolAuth');
      return new FirebaseSchoolAuth(firebaseOptions());
    })();
  }
  return instance;
}

export type { SchoolAuth, SchoolUser, MisReport, StoredReport } from './schoolAuth';
export * from './schools';
export * from './signinFlow';
