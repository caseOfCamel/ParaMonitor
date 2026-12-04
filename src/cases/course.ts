/**
 * Moving case files between the private case folder, the database and the app.
 *
 * The database stores a course's cases at courses/<access code>/cases/<key>, where the key is
 * the case number with dashes ("1.12.1" → "1-12-1"), because database keys can't contain dots.
 * The self-test runs are removed before upload: they are only for checking the case.
 */
import type { CaseFile } from './types';
import { validateShape } from './validate';

export const caseKey = (id: string) => id.replace(/\./g, '-');

/** What `npm run check-cases` writes for `firebase database:set`. */
export function packForUpload(files: CaseFile[]): Record<string, Omit<CaseFile, 'selfTest'>> {
  const out: Record<string, Omit<CaseFile, 'selfTest'>> = {};
  for (const f of files) {
    const { selfTest: _drop, ...rest } = f;
    void _drop;
    out[caseKey(f.id)] = rest;
  }
  return out;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The database drops empty lists and objects; put them back so the shape is complete again. */
function restoreEmpties(raw: unknown): unknown {
  if (!isObj(raw)) return raw;
  const c: Obj = { ...raw };
  for (const k of ['answers', 'findings', 'facts']) c[k] ??= {};
  for (const k of ['rules', 'targets', 'teachingPoints']) c[k] ??= [];
  if (Array.isArray(c.states)) c.states = c.states.map((s) => (isObj(s) ? { vitals: {}, ...s } : s));
  return c;
}

export interface CourseCases {
  cases: CaseFile[];
  /** Cases that failed the check, with why. They are left out. */
  rejected: { key: string; errors: string[] }[];
}

/** Checks every case loaded from the database and sorts them by case number. */
export function parseCourseCases(raw: unknown): CourseCases {
  const out: CourseCases = { cases: [], rejected: [] };
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    const c = restoreEmpties(value);
    const errors = validateShape(c, { selfTest: false });
    if (errors.length) out.rejected.push({ key, errors });
    else out.cases.push(c as CaseFile);
  }
  out.cases.sort((a, b) => compareCaseIds(a.id, b.id));
  return out;
}

/** "1.2.2" < "1.9.1" < "1.11.2": compares each number in turn. */
export function compareCaseIds(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Access codes: letters, digits and underscores (they become a database key). */
export function normalizeAccessCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
}
