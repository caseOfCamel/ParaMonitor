/**
 * Opening the signed-in school's cases, shared by solo practice and the instructor's Lab
 * Scenarios card. Both follow the school sign-in: signing in (in any tab) opens the cases,
 * signing out closes them.
 */
import { useEffect, useState } from 'react';
import { getSchoolAuth, schoolKey, whichEmailsWork, type School, type SchoolAuth, type SchoolUser } from '../auth';
import { parseCourseCases, type CourseCases } from './course';

export type Course =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; school: School; course: CourseCases }
  | { status: 'error'; message: string };

export async function loadCourse(auth: Pick<SchoolAuth, 'readCases'>, user: SchoolUser): Promise<Course> {
  const school = user.school;
  if (!school) return { status: 'error', message: `${user.email} can't open course cases. ${whichEmailsWork()} Sign out on the main menu, then sign in again.` };
  try {
    const raw = await auth.readCases(schoolKey(school));
    if (raw == null) return { status: 'error', message: `${school.name} has no cases yet.` };
    const course = parseCourseCases(raw);
    for (const r of course.rejected) console.warn(`Case ${r.key} was left out:`, r.errors);
    return { status: 'ready', school, course };
  } catch (e) {
    if (/permission/i.test((e as Error).message ?? ''))
      return { status: 'error', message: "Your sign-in can't open these cases. Sign out on the main menu, then sign in again." };
    return { status: 'error', message: `Could not load the cases: ${(e as Error).message}` };
  }
}

/** The signed-in school user: undefined while still checking, null when signed out. */
export function useSchoolUser(): { auth: SchoolAuth | null; user: SchoolUser | null | undefined } {
  const [auth, setAuth] = useState<SchoolAuth | null>(null);
  const [user, setUser] = useState<SchoolUser | null | undefined>(undefined);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let alive = true;
    void getSchoolAuth().then((a) => {
      if (!alive) return;
      setAuth(a);
      stop = a.onUser(setUser);
    });
    return () => {
      alive = false;
      stop?.();
    };
  }, []);
  return { auth, user };
}

// one load per signed-in email, shared by every screen that asks
const loads = new Map<string, Promise<Course>>();

/** The signed-in user's course cases. */
export function useSchoolCases(): { user: SchoolUser | null | undefined; course: Course } {
  const { auth, user } = useSchoolUser();
  const [course, setCourse] = useState<Course>({ status: 'loading' });
  useEffect(() => {
    if (user === undefined || !auth) return setCourse({ status: 'loading' });
    if (user === null) {
      loads.clear();
      return setCourse({ status: 'none' });
    }
    let alive = true;
    setCourse({ status: 'loading' });
    let p = loads.get(user.email);
    if (!p) {
      p = loadCourse(auth, user);
      loads.set(user.email, p);
      // a failed load is tried again next time
      void p.then((c) => c.status === 'error' && loads.delete(user.email));
    }
    void p.then((c) => alive && setCourse(c));
    return () => {
      alive = false;
    };
  }, [auth, user]);
  return { user, course };
}
