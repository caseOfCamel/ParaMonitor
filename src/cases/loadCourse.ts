/**
 * Unlocking a course's cases with its access code, shared by solo practice and the instructor's
 * Lab Scenarios card. The code is remembered on this device (one key for both), never in the repo.
 */
import type { SyncBackend } from '../sync/backend';
import { parseCourseCases, type CourseCases } from './course';

export const COURSE_CODE_KEY = 'paramonitor:solo:code';

export type Course =
  | { status: 'none' }
  | { status: 'loading'; code: string }
  | { status: 'ready'; code: string; course: CourseCases }
  | { status: 'error'; message: string };

export async function loadCourse(backend: Pick<SyncBackend, 'getCourseCases'>, code: string): Promise<Course> {
  try {
    const raw = await backend.getCourseCases(code);
    if (raw == null) return { status: 'error', message: "That code isn't right. Check it with your instructor." };
    const course = parseCourseCases(raw);
    for (const r of course.rejected) console.warn(`Case ${r.key} was left out:`, r.errors);
    return { status: 'ready', code, course };
  } catch (e) {
    return { status: 'error', message: `Could not load the cases: ${(e as Error).message}` };
  }
}

/** The starting state: a remembered code loads straight away. */
export function initialCourse(): Course {
  const code = localStorage.getItem(COURSE_CODE_KEY);
  return code ? { status: 'loading', code } : { status: 'none' };
}

/** Remembers a code that worked, forgets one that didn't. */
export function rememberCourse(c: Course) {
  if (c.status === 'ready') localStorage.setItem(COURSE_CODE_KEY, c.code);
  else localStorage.removeItem(COURSE_CODE_KEY);
}
