/** Choosing a case: random, random within a category, or by number; and avoiding repeats. */
import type { CategoryId } from '../cases/catalog';
import type { CaseFile } from '../cases/types';

const RECENT_KEY = 'paramonitor:solo:recent';
const RECENT_MAX = 5;

export function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberAttempt(id: string) {
  const next = [id, ...readRecent().filter((x) => x !== id)].slice(0, RECENT_MAX);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

/**
 * A random case, from one category if given, skipping recently played cases where possible
 * (the most recent is avoided first).
 */
export function pickRandom(cases: CaseFile[], recent: string[], category?: CategoryId, rand: () => number = Math.random): CaseFile | null {
  const pool = category ? cases.filter((c) => c.category === category) : cases;
  if (pool.length === 0) return null;
  // drop the oldest recent entries until something is left
  for (let keep = recent.length; keep >= 0; keep--) {
    const avoid = new Set(recent.slice(0, keep));
    const fresh = pool.filter((c) => !avoid.has(c.id));
    if (fresh.length) return fresh[Math.floor(rand() * fresh.length)];
  }
  return pool[0];
}

/** A random variation of the case, or none. Each variation and the plain case are equally likely. */
export function pickVariation(c: CaseFile, rand: () => number = Math.random): string | null {
  const options = [null, ...(c.variations ?? []).map((v) => v.id)];
  return options[Math.floor(rand() * options.length)];
}

export function searchCases(cases: CaseFile[], q: string): CaseFile[] {
  const s = q.trim().toLowerCase();
  if (!s) return cases;
  return cases.filter((c) => c.id.startsWith(s) || c.title.toLowerCase().includes(s));
}
