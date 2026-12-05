import { describe, expect, it } from 'vitest';
import { fictionalLegBleed as bleed } from '../cases/fixtures/fictionalLegBleed';
import { fictionalWheeze } from '../cases/fixtures/fictionalWheeze';
import { ASSESSMENTS } from '../cases/catalog';
import { analyzeDecision } from '../engine/analysis';
import { caseState, groupCases, patientLine, ruleText, sheetAnswers, sheetFindings, stateVitals } from './labCase';

describe('lab case sheet', () => {
  it('fills later states from the baseline vitals', () => {
    expect(stateVitals(bleed, 'baseline')).toEqual({ hr: 112, spo2: 97, sys: 108, dia: 70, rr: 22, etco2: 34, temp: 36.5 });
    expect(stateVitals(bleed, 'shock')).toEqual({ hr: 138, spo2: 97, sys: 82, dia: 50, rr: 28, etco2: 34, temp: 36.5 });
    expect(caseState(bleed, 'nope').id).toBe('baseline');
  });

  it('describes the rules in plain words', () => {
    expect(ruleText(bleed.rules[0], bleed)).toBe('Tourniquet applied → Bleed controlled');
    expect(ruleText(bleed.rules[1], bleed)).toBe('Tourniquet applied not done by 2:00 → Bleed not controlled');
  });

  it('applies the variation to answers and the patient', () => {
    const plain = sheetAnswers(bleed, null).find((r) => r.label === 'Medications');
    const anti = sheetAnswers(bleed, 'anticoag').find((r) => r.label === 'Medications');
    expect(anti?.text).toBe('A blood thinner for an irregular heartbeat.');
    expect(plain?.text).not.toBe(anti?.text);
    expect(patientLine(bleed, null)).toMatch(/^\d+ y( (male|female))?, \d+ kg$/);
  });

  it('lists findings in exam order', () => {
    const rows = sheetFindings(bleed, null, 'baseline');
    expect(rows.length).toBeGreaterThan(0);
    // two keys get their own names on the sheet
    const order = (Object.values(ASSESSMENTS) as string[]).map((l) => (l.startsWith('Shock assessment') ? 'Cap refill' : l.startsWith('Rapid body survey') ? 'Life threats (rapid body survey)' : l));
    const idx = rows.map((r) => order.indexOf(r.label));
    expect(idx).not.toContain(-1);
    expect(idx).toEqual([...idx].sort((a, b) => a - b));
    expect(rows.find((r) => r.label === 'Cap refill')?.text).toBe('Over 2 seconds.');
  });

  it('groups cases by category', () => {
    const g = groupCases([fictionalWheeze, bleed]);
    expect(g.map((x) => x.id)).toEqual(['trauma', 'respiratory']);
  });
});

describe('follow-rhythm shock advice', () => {
  it('advises a shock only for shockable rhythms', () => {
    expect(analyzeDecision('follow', 'none', () => 0.9, 'vf_coarse')).toBe('shock');
    expect(analyzeDecision('follow', 'none', () => 0.1, 'asystole')).toBe('noShock');
    expect(analyzeDecision('follow', 'cpr', () => 0.1, 'vf_coarse')).toBe('motion');
  });
});
