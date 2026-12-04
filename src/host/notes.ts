import { fmtElapsed } from '../log/csv';

/**
 * Instructor notes: realtime feedback for the debrief. They live only on the instructor's own
 * device (localStorage, one list per room), are never written to Firebase and never shown to
 * learners. Reset and End session clear them.
 */
export type NoteTag = 'good' | 'improve';

export interface Note {
  id: string;
  /** Scenario-clock time (ms) the note is stamped with: when the instructor started typing it. */
  clockMs: number;
  /** Server time (ms) of that same moment, so notes sort in with the event log. */
  at: number;
  text: string;
  tag?: NoteTag;
}

export const TAG_LABEL: Record<NoteTag, string> = { good: 'Did well', improve: 'To improve' };

const key = (code: string) => `par2monitor.notes.${code}`;

export function loadNotes(code: string, store: Pick<Storage, 'getItem'> = localStorage): Note[] {
  try {
    const list = JSON.parse(store.getItem(key(code)) ?? '[]') as unknown;
    return Array.isArray(list) ? (list as Note[]).filter((n) => n && typeof n.text === 'string' && typeof n.clockMs === 'number') : [];
  } catch {
    return [];
  }
}

export function saveNotes(code: string, notes: Note[], store: Pick<Storage, 'setItem' | 'removeItem'> = localStorage) {
  try {
    if (notes.length) store.setItem(key(code), JSON.stringify(notes));
    else store.removeItem(key(code));
  } catch {
    // storage full or blocked (private mode): notes still work until the page is closed
  }
}

/** Oldest first: the order of the scenario, which is how they are reviewed and exported. */
export const chronological = (notes: Note[]) => [...notes].sort((a, b) => a.clockMs - b.clockMs || a.at - b.at);

export const noteDetail = (n: Note) => (n.tag ? `[${TAG_LABEL[n.tag]}] ${n.text}` : n.text);

/** Plain text for Copy and Download. */
export function notesToText(notes: Note[], code: string, date = new Date()): string {
  const head = `PAR2Monitor instructor notes · room ${code} · ${date.toLocaleString()}`;
  const lines = chronological(notes).map((n) => `${fmtElapsed(n.clockMs)}  ${noteDetail(n).replace(/\n/g, '\n       ')}`);
  return [head, '', ...(lines.length ? lines : ['(no notes)'])].join('\n') + '\n';
}
