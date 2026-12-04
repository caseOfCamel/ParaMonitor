import { describe, expect, it } from 'vitest';
import { chronological, loadNotes, notesToText, saveNotes, type Note } from './notes';
import { eventsToCsv } from '../log/csv';

const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};
const notes: Note[] = [
  { id: 'b', clockMs: 310_000, at: 1_310_000, text: 'Long pause before shock 2', tag: 'improve' },
  { id: 'a', clockMs: 65_000, at: 1_065_000, text: 'Recognised VF fast\nand called for pads', tag: 'good' },
  { id: 'c', clockMs: 400_000, at: 1_400_000, text: 'Plain note' },
];

describe('instructor notes', () => {
  it('saves per room on this device and clears when empty', () => {
    const s = memStore();
    saveNotes('ABCD', notes, s);
    expect(loadNotes('ABCD', s)).toEqual(notes);
    expect(loadNotes('WXYZ', s)).toEqual([]);
    saveNotes('ABCD', [], s);
    expect(s.m.size).toBe(0);
  });

  it('ignores broken storage', () => {
    const s = memStore();
    s.setItem('par2monitor.notes.ABCD', '{oops');
    expect(loadNotes('ABCD', s)).toEqual([]);
  });

  it('copies as text in scenario order with clock stamps and tags', () => {
    const t = notesToText(notes, 'ABCD');
    const lines = t.split('\n');
    expect(lines[0]).toContain('room ABCD');
    expect(lines[2]).toBe('01:05  [Did well] Recognised VF fast');
    expect(lines[3]).toBe('       and called for pads');
    expect(lines[4]).toBe('05:10  [To improve] Long pause before shock 2');
    expect(lines[5]).toBe('06:40  Plain note');
    expect(chronological(notes).map((n) => n.id)).toEqual(['a', 'b', 'c']);
  });

  it('go into the CSV as note rows, in time order with the events', () => {
    const csv = eventsToCsv(
      [{ at: 1_100_000, uid: 'u', who: 'Learner 1', role: 'user', type: 'shock', detail: 'Shock 1' }],
      1_000_000,
      [{ at: 1_065_000, clockMs: 65_000, detail: '[Did well] VF fast' }],
    );
    const lines = csv.split('\n');
    expect(lines[1]).toContain(',01:05,Instructor,host,note,[Did well] VF fast,,');
    expect(lines[2]).toContain(',01:40,Learner 1,user,shock,Shock 1');
  });
});
