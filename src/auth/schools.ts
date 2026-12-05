/**
 * The schools whose students and instructors can sign in to open the course cases.
 *
 * Adding a school: add its email domain and name here, then upload its cases to
 * schools/<domain with "," for ".">/cases (see docs/ARCHITECTURE.md). The database rules need
 * no change: they let a verified email read only the cases under its own domain.
 */
export interface School {
  /** The part after the "@", lower case. */
  domain: string;
  name: string;
}

export const SCHOOLS: School[] = [{ domain: 'fanshaweonline.ca', name: 'Fanshawe College' }];

export const normalizeEmail = (input: string) => input.trim().toLowerCase();

/** One "@", something before it, a dotted domain after it, no spaces. */
export function looksLikeEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(input));
}

/** The school an email belongs to, or null. The domain must match exactly (no subdomains). */
export function schoolForEmail(input: string, schools: School[] = SCHOOLS): School | null {
  const email = normalizeEmail(input);
  if (!looksLikeEmail(email)) return null;
  const domain = email.slice(email.lastIndexOf('@') + 1);
  return schools.find((s) => s.domain === domain) ?? null;
}

/** The school's database key: its domain with "," for "." (database keys can't contain dots). */
export const schoolKey = (s: School) => s.domain.replace(/\./g, ',');

/** "Use your Fanshawe College email (ending @fanshaweonline.ca)." */
export function whichEmailsWork(schools: School[] = SCHOOLS): string {
  const list = schools.map((s) => `${s.name} email (ending @${s.domain})`);
  return `Use your ${list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}` : list[0]}.`;
}
