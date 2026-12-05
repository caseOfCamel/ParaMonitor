/** Shared bits of misunderstanding reports, for both sign-in implementations. */
import type { StoredReport } from './schoolAuth';

/** An email as a database key, the same way the rules make it: lower case, "." → ",". */
export const emailKey = (email: string) => email.trim().toLowerCase().replace(/\./g, ',');

/** The saved reports (an object keyed by id), checked and newest first. */
export function toStoredReports(raw: unknown): StoredReport[] {
  if (!raw || typeof raw !== 'object') return [];
  const out: StoredReport[] = [];
  for (const [id, v] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
    if (!v || typeof v !== 'object') continue;
    const lines = Array.isArray(v.lines) ? v.lines : v.lines && typeof v.lines === 'object' ? Object.values(v.lines) : [];
    out.push({
      id,
      email: String(v.email ?? ''),
      at: Number(v.at ?? 0),
      caseId: String(v.caseId ?? ''),
      version: String(v.version ?? ''),
      lines: (lines as Record<string, unknown>[]).map((l) => ({ t: Number(l.t ?? 0), said: String(l.said ?? ''), why: String(l.why ?? ''), meant: String(l.meant ?? '') })),
    });
  }
  return out.sort((a, b) => b.at - a.at);
}
