import { describe, expect, it } from 'vitest';
import { emptyRecall, recallMissing, recallToAttempt, readConditions } from './exam/recall';
import { applyMarks, compareRows } from './compare';
import { matchLine } from './exam/match';
import type { DirectiveRow } from '../cases/types';
import { fictionalWheeze } from '../cases/fixtures/fictionalWheeze';
import { SoloEngine } from './engine';

describe('Directive check takes any answer (Exam mode)', () => {
  it('lets a check go through with an indication the app can’t place, kept as written', () => {
    const f = { ...emptyRecall('salbutamol'), give: false, words: { indication: ['banana-shaped lungs'], conditions: ['feels wobbly'], contras: [] } };
    expect(recallMissing('salbutamol', f)).toEqual([]);
    const a = recallToAttempt('salbutamol', f);
    expect(a.indication).toBe('unplaced');
    expect(a.words).toEqual({ indication: ['banana-shaped lungs'], conditions: ['feels wobbly'] });
  });
  it('takes more than one indication; the directive’s own is the one scored, the rest are kept', () => {
    const f = { ...emptyRecall('salbutamol'), give: false, indications: ['decoy_anaphylaxis', 'bronchoconstriction'], words: { indication: ['tight airways'], conditions: [], contras: [] } };
    const a = recallToAttempt('salbutamol', f);
    expect(a.indication).toBe('bronchoconstriction');
    expect(a.indications).toEqual(['decoy_anaphylaxis', 'bronchoconstriction']);
    const you = compareRows(a)[0].you;
    expect(you).toHaveLength(3);
    expect(you[2]).toBe('“tight airways” (your words)');
    // without the right one, the first real one is scored, not "not indicated"
    expect(recallToAttempt('salbutamol', { ...f, indications: ['none', 'decoy_anaphylaxis'] }).indication).toBe('decoy_anaphylaxis');
    expect(recallToAttempt('salbutamol', { ...f, indications: ['none'], words: { ...f.words, indication: [] } }).indication).toBe('none');
  });
  it('reads an older saved attempt with one indication in words', () => {
    expect(compareRows({ item: 'salbutamol', indication: 'unplaced', words: { indication: 'old words' }, conditions: [], contraindications: [], give: false })[0].you).toEqual(['“old words” (your words)']);
  });
  it('still needs some answer for the indication', () => {
    expect(recallMissing('salbutamol', { ...emptyRecall('salbutamol'), give: false })).toEqual(['indication']);
  });
  it('returns unplaced condition text so it can be kept', () => {
    expect(readConditions('zzz qqq').unclear.map((u) => u.text)).toEqual(['zzz qqq']);
  });
});

describe('Compare with the directive', () => {
  const attempt = recallToAttempt('salbutamol', { ...emptyRecall('salbutamol'), give: false, words: { indication: ['tight airways'], conditions: [], contras: ['puffer allergy'] } });
  it('puts the student’s words beside the directive', () => {
    const rows = compareRows(attempt);
    expect(rows.map((r) => r.part)).toEqual(['indication', 'conditions', 'contraindications']);
    expect(rows[0].you).toEqual(['“tight airways” (your words)']);
    expect(rows[0].directive[0]).toMatch(/bronchoconstriction/i);
    expect(rows[2].you).toContain('“puffer allergy” (your words)');
  });
  it('a self-mark turns only that part right, tagged', () => {
    const bad = { ok: false, notes: ['x'] };
    const row = { t: 1, item: 'salbutamol', label: 'Salbutamol', given: false, allowed: true, decision: bad, indication: bad, conditions: bad, contraindications: bad, rights: null, critical: null } as DirectiveRow;
    const m = applyMarks(row, ['indication']);
    expect(m.indication).toEqual({ ok: true, notes: ['self-marked right'] });
    expect(m.conditions.ok).toBe(false);
    expect(m.decision.ok).toBe(false);
  });
});

describe('more ways of saying things (Charles, 5 Dec)', () => {
  const sure = (l: string) => matchLine(l).map((m) => (m.outcome === 'sure' ? m.intents[0] : m.outcome));
  it('last oral intake', () => {
    for (const l of ['last eaten', 'last oral', 'last thing consumed', 'when was the last time you ate', 'last intake', 'when did you last have something to drink', 'anything to eat or drink today'])
      expect(sure(l), l).toEqual(['ask:last_oral']);
    expect(sure('when did you last take your puffer')).toEqual(['ask:last_dose']);
  });
  it('bystanders: who is on scene', () => {
    for (const l of ['bystanders', 'any bystanders?', 'is anyone else here', 'who is with him', 'any witnesses']) expect(sure(l), l).toEqual(['assess:bystanders']);
    const e = new SoloEngine(fictionalWheeze);
    expect(e.finding('bystanders', { hr: 90, spo2: 95, sys: 120, dia: 80, rr: 20, etco2: 35, temp: 37 }, true)).toBe('No bystanders on scene.');
  });
});
