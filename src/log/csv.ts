import { rhythmInfo } from '../shared/rhythms';
import type { LogEvent } from '../shared/types';

export function fmtElapsed(ms: number): string {
  const neg = ms < 0;
  const s = Math.floor(Math.abs(ms) / 1000);
  const out = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  return neg ? `-${out}` : out;
}

/**
 * Scenario-clock time of an event. Events carry the clock they were logged at; older events
 * without it fall back to time since `startedAt`.
 */
export const eventClock = (e: Pick<LogEvent, 'at' | 'clock'>, startedAt: number) => e.clock ?? e.at - startedAt;

/**
 * Scenario-clock time of the first shock of the current run (shocks at or after `since`,
 * normally the last Reset), or null if none yet.
 */
export function timeToFirstShock(events: LogEvent[], startedAt: number, since = startedAt): number | null {
  const first = events.filter((e) => e.type === 'shock' && e.at >= since).sort((a, b) => a.at - b.at)[0];
  return first ? eventClock(first, startedAt) : null;
}

const esc = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** An instructor note as a CSV row: stamped with its own scenario-clock time. */
export interface CsvNote {
  at: number;
  clockMs: number;
  detail: string;
}

export function eventsToCsv(events: LogEvent[], startedAt: number, notes: CsvNote[] = [], since = startedAt): string {
  const header = ['timestamp_iso', 'elapsed', 'who', 'role', 'type', 'detail', 'energy_j', 'rhythm'];
  const noteRows = notes.map((n) => ({ at: n.at, row: [new Date(n.at).toISOString(), fmtElapsed(n.clockMs), 'Instructor', 'host', 'note', n.detail, '', ''] }));
  const eventRows = events.map((e) => ({
    at: e.at,
    row: [
      new Date(e.at).toISOString(),
      fmtElapsed(eventClock(e, startedAt)),
      e.who,
      e.role,
      e.type,
      e.detail,
      e.energy ?? '',
      e.rhythm ? rhythmInfo(e.rhythm).short : '',
    ],
  }));
  const rows = [...eventRows, ...noteRows].sort((a, b) => a.at - b.at).map((r) => r.row);
  const ttfs = timeToFirstShock(events, startedAt, since);
  const summary = [[], ['summary', 'time_to_first_shock', ttfs == null ? 'no shock' : fmtElapsed(ttfs)], ['summary', 'total_shocks', events.filter((e) => e.type === 'shock').length]];
  return [header, ...rows, ...summary].map((r) => r.map(esc).join(',')).join('\n');
}

export function downloadText(filename: string, text: string, mime = 'text/csv') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
