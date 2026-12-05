/**
 * The solo Directive check form's data: which items students can check, the form's answers, and
 * turning those answers into the DirectiveAttempt the checker scores. Pure logic, no React.
 */
import type { FactId } from '../cases/catalog';
import { DIRECTIVES, ITEMS, type Condition, type DirectiveId, type DoseUnit, type ItemId, type Route } from '../cases/directives';
import type { DirectiveAttempt } from '../cases/types';

/** The Medications groups in a solo run. Ketorolac is left out for now (Charles, 5 Dec). */
export const SOLO_DIRECTIVES: { directive: DirectiveId; items: ItemId[] }[] = [
  {
    directive: 'bronchoconstriction',
    items: ['salbutamol', 'epinephrine', 'dexamethasone'],
  },
  { directive: 'cpap', items: ['cpap'] },
  { directive: 'sga', items: ['sga'] },
  { directive: 'analgesia', items: ['acetaminophen', 'ibuprofen'] },
];
export const SOLO_ITEMS: ItemId[] = SOLO_DIRECTIVES.flatMap((d) => d.items);

export type How = 'asked' | 'medlist' | 'exam';

export interface DirectiveForm {
  /** Indication id, 'none' for "not indicated", or null when not picked. */
  indication: string | null;
  conditions: Record<string, { met: boolean | null; value: string }>;
  contraindications: Partial<Record<FactId, { present: boolean | null; how: How | '' }>>;
  give: boolean | null;
  patient: boolean;
  formulation: string;
  route: Route | '';
  dose: string;
  unit: DoseUnit;
}

/** Drug routes a student can pick. Every drug offers all of them, so a wrong route is possible. */
const DRUG_ROUTES: Route[] = ['MDI', 'NEB', 'IM', 'IV', 'PO'];

export function routesFor(item: ItemId): Route[] {
  const it = ITEMS[item];
  return it.type === 'drug' ? DRUG_ROUTES : [...new Set(it.formulations.flatMap((f) => f.routes))];
}

/** Dose units a student can pick, or none when the item has no dose (SGA). */
export function unitsFor(item: ItemId): DoseUnit[] {
  if (item === 'sga') return [];
  if (item === 'cpap') return ['cmH2O'];
  return ['mg', 'mcg', 'puffs'];
}

/** A blank form. Procedures with one piece of equipment start with it picked. */
export function emptyForm(item: ItemId): DirectiveForm {
  const it = ITEMS[item];
  const single = it.type === 'procedure' && it.formulations.length === 1 ? it.formulations[0] : null;
  return {
    indication: null,
    conditions: Object.fromEntries(it.conditions.map((c) => [c.id, { met: null, value: '' }])),
    contraindications: Object.fromEntries(it.contraindications.map((f) => [f, { present: null, how: '' }])),
    give: null,
    patient: false,
    formulation: single?.id ?? '',
    route: single && single.routes.length === 1 ? single.routes[0] : '',
    dose: '',
    unit: unitsFor(item)[0] ?? 'mg',
  };
}

/** The indication choices for an item's directive, plus "not indicated". */
export function indicationChoices(item: ItemId): { id: string; label: string }[] {
  return [...DIRECTIVES[ITEMS[item].directive].indicationChoices, { id: 'none', label: 'Not indicated for this patient' }];
}

/** Whether a condition depends on a vital, so the form asks for the value read. */
export function conditionVital(c: Condition): boolean {
  return c.kind === 'vital' || (c.kind === 'either' && c.of.some(conditionVital));
}

/** What still blocks submitting: the indication and the decision, and for a give, the drug, route and dose. */
export function missingForSubmit(item: ItemId, f: DirectiveForm): string[] {
  const out: string[] = [];
  if (f.indication == null) out.push('indication');
  if (f.give == null) out.push('decision');
  if (f.give) {
    if (!f.formulation) out.push(ITEMS[item].type === 'drug' ? 'drug' : 'equipment');
    if (!f.route) out.push('route');
    if (unitsFor(item).length && !(Number(f.dose) > 0)) out.push('dose');
  }
  return out;
}

/** Conditions and contraindications left unanswered. They can be skipped, but the debrief marks them. */
export function unanswered(f: DirectiveForm): number {
  return Object.values(f.conditions).filter((c) => c.met == null).length + Object.values(f.contraindications).filter((c) => c?.present == null).length;
}

export function toAttempt(item: ItemId, f: DirectiveForm): DirectiveAttempt {
  const it = ITEMS[item];
  const conditions = it.conditions.flatMap((c) => {
    const a = f.conditions[c.id];
    if (!a || a.met == null) return [];
    const value = a.value.trim() === '' ? NaN : Number(a.value);
    return [{ id: c.id, met: a.met, ...(Number.isFinite(value) ? { value } : {}) }];
  });
  const contraindications = it.contraindications.flatMap((fact) => {
    const a = f.contraindications[fact];
    if (!a || a.present == null) return [];
    return [{ fact, present: a.present, ...(a.how ? { how: a.how } : {}) }];
  });
  const give = !!f.give;
  const dose = Number(f.dose);
  return {
    item,
    indication: f.indication ?? 'none',
    conditions,
    contraindications,
    give,
    ...(give
      ? {
          rights: {
            patient: f.patient,
            formulation: f.formulation,
            route: f.route as Route,
            ...(unitsFor(item).length && dose > 0 ? { dose: { value: dose, unit: f.unit } } : {}),
          },
        }
      : {}),
  };
}

/** The feed line after a check: what was done, never whether it was right. */
export function attemptSummary(a: DirectiveAttempt): string {
  const it = ITEMS[a.item];
  if (!a.give) return `${it.label} withheld.`;
  const r = a.rights;
  const dose = r?.dose ? `${r.dose.value} ${r.dose.unit}` : '';
  if (a.item === 'sga') return 'Supraglottic airway inserted.';
  if (a.item === 'cpap') return `CPAP applied at ${dose || 'its starting pressure'}.`;
  return `${it.label} given${dose ? `: ${dose}` : ''}${r?.route ? ` ${r.route}` : ''}.`;
}
