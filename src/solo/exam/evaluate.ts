/** Scores the matcher on the test set. Used by exam.test.ts and when tuning. */
import { matchLine } from './match';
import { HOLDOUT, MULTI, NO_MATCH, SINGLE, SLIPS } from './testset';

export interface Evaluation {
  total: number;
  right: number;
  wrong: number;
  close: number;
  none: number;
  noMatchActed: number;
  multiRight: number;
  failures: string[];
}

export function evaluate(set: 'tuning' | 'holdout' = 'tuning'): Evaluation {
  const e: Evaluation = { total: 0, right: 0, wrong: 0, close: 0, none: 0, noMatchActed: 0, multiRight: 0, failures: [] };
  for (const [line, want] of set === 'holdout' ? HOLDOUT : [...SINGLE, ...SLIPS]) {
    e.total++;
    const steps = matchLine(line);
    const m = steps.length === 1 ? steps[0] : null;
    const top = steps.map((s) => `${s.outcome}:${s.intents.join('|')}(${s.top.slice(0, 2).map((c) => `${c.intent} ${c.score.toFixed(2)}`).join(', ')})`).join(' + ');
    if (m?.outcome === 'sure' && m.intents[0] === want) e.right++;
    else if (steps.some((s) => s.outcome === 'sure')) { e.wrong++; e.failures.push(`WRONG  ${line} → ${top}   [want ${want}]`); }
    else if (steps.some((s) => s.outcome === 'close')) { e.close++; e.failures.push(`close  ${line} → ${top}   [want ${want}]`); }
    else { e.none++; e.failures.push(`none   ${line} → ${top}   [want ${want}]`); }
  }
  if (set === 'holdout') return e;
  for (const line of NO_MATCH) {
    const steps = matchLine(line);
    if (steps.some((s) => s.outcome === 'sure')) { e.noMatchActed++; e.failures.push(`ACTED  ${line} → ${steps.map((s) => s.intents.join('|')).join(' + ')}`); }
  }
  for (const [line, want] of MULTI) {
    const got = matchLine(line);
    if (got.length === want.length && got.every((s, i) => s.outcome === 'sure' && s.intents[0] === want[i])) e.multiRight++;
    else e.failures.push(`MULTI  ${line} → ${got.map((s) => `${s.outcome}:${s.intents.join('|')}`).join(' + ')}   [want ${want.join(' + ')}]`);
  }
  return e;
}

