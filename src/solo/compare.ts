/**
 * Debrief "Compare with the directive": the student's answers beside the directive's, for the
 * indication, conditions and contraindications, and self-marks for the parts they got right in
 * words the app couldn't place. A self-mark only changes that part of the Directive check row
 * (tagged "self-marked"); decisions, doses and critical items stay as the app scored them.
 */
import { FACTS } from '../cases/catalog';
import { ITEMS } from '../cases/directives';
import type { DirectiveAttempt, DirectiveRow } from '../cases/types';
import { indicationLabel } from './exam/recall';

export type MarkPart = 'indication' | 'conditions' | 'contraindications';

export interface CompareRow {
  part: MarkPart;
  title: string;
  you: string[];
  directive: string[];
}

export function compareRows(a: DirectiveAttempt): CompareRow[] {
  const it = ITEMS[a.item];
  const condLabel = (id: string) => it.conditions.find((c) => c.id === id)?.label ?? id;
  const own = (s: string) => `“${s}” (your words)`;
  const ownInd = a.words?.indication;
  const indication = [
    ...(a.indications ?? (a.indication === 'unplaced' ? [] : [a.indication])).map(indicationLabel),
    ...(Array.isArray(ownInd) ? ownInd : ownInd ? [ownInd] : []).map(own),
  ];
  const conditions = [
    ...a.conditions.map((c) => `${condLabel(c.id)}${c.value != null ? ` (${c.value})` : ''}: ${c.met ? 'met' : 'not met'}`),
    ...(a.words?.conditions ?? []).map(own),
  ];
  const contras = [
    ...a.contraindications.map((c) => `${FACTS[c.fact]}: ${c.present ? 'present' : 'ruled out'}`),
    ...(a.words?.contraindications ?? []).map(own),
  ];
  return [
    { part: 'indication', title: 'Indication', you: indication.length ? indication : ['None stated'], directive: [it.indication.label] },
    {
      part: 'conditions',
      title: 'Conditions',
      you: conditions.length ? conditions : ['None stated'],
      directive: it.conditions.length ? [it.conditionsRule === 'any' && it.conditions.length > 1 ? 'Any of:' : '', ...it.conditions.map((c) => c.label)].filter(Boolean) : ['None'],
    },
    { part: 'contraindications', title: 'Contraindications', you: contras.length ? contras : ['None stated'], directive: it.contraindications.length ? it.contraindications.map((f) => FACTS[f]) : ['None'] },
  ];
}

/** The row with the student's self-marks applied. */
export function applyMarks(row: DirectiveRow, marks: MarkPart[] | undefined): DirectiveRow {
  if (!marks?.length) return row;
  const out = { ...row };
  for (const p of marks) if (!row[p].ok) out[p] = { ok: true, notes: ['self-marked right'] };
  return out;
}
