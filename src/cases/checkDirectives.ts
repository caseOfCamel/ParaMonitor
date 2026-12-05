/**
 * The Directive check (design 11.5): for each time the student opened a check for a directive
 * drug or procedure, was the decision right, and were the indication, conditions,
 * contraindications, 5 rights and dose done properly.
 *
 * Giving something the directive doesn't allow is flagged as critical. It never changes the
 * patient (decided 4 Dec).
 */
import { FACTS, type FactId } from './catalog';
import { CPAP_TITRATION, FACT_REVEALED_BY, ITEMS, convertDose, doseFor, type Condition, type Item } from './directives';
import { fmtSec, type RunView } from './runView';
import type { DirectiveAttempt, DirectiveRow, PartResult } from './types';

const part = (notes: string[]): PartResult => ({ ok: notes.length === 0, notes });

function conditionMet(c: Condition, run: RunView, index: number): boolean {
  switch (c.kind) {
    case 'age':
      return run.c.patient.age >= c.min;
    case 'vital': {
      const v = run.vitalsAt(index)[c.vital];
      return c.op === '>=' ? v >= c.value : v < c.value;
    }
    case 'fact':
      return !!run.factsAt(index)[c.fact] === c.value;
    case 'either':
      return c.of.some((x) => conditionMet(x, run, index));
  }
}

/** Whether the student had found out what they needed to judge this condition. */
function conditionChecked(c: Condition, run: RunView, index: number): boolean {
  switch (c.kind) {
    case 'age':
      return true;
    case 'vital':
      return run.lastMeasured(c.vital, index) != null;
    case 'fact':
      return run.revealedBefore(FACT_REVEALED_BY[c.fact], index);
    case 'either':
      return c.of.some((x) => conditionChecked(x, run, index));
  }
}

/** Whether the student had found out about a contraindication before the check. */
function contraChecked(f: FactId, run: RunView, index: number): boolean {
  // pregnancy doesn't need asking for a male patient
  if (f === 'pregnant' && run.c.patient.sex === 'M') return true;
  // with no asthma, the history rules this out; with asthma, prior NSAID use must be asked
  if (f === 'asthma_no_prior_nsaid') {
    return run.factsAt(index).asthma_history ? run.revealedBefore(['ask:prior_nsaid'], index) : run.revealedBefore(['ask:pmhx', 'ask:prior_nsaid'], index);
  }
  return run.revealedBefore(FACT_REVEALED_BY[f], index);
}

function firstVital(c: Condition): Extract<Condition, { kind: 'vital' }> | null {
  if (c.kind === 'vital') return c;
  if (c.kind === 'either') for (const x of c.of) { const v = firstVital(x); if (v) return v; }
  return null;
}

export function isIndicated(item: Item, facts: Partial<Record<FactId, boolean>>): boolean {
  const { all, any } = item.indication;
  return all.every((f) => facts[f]) && (!any || any.some((f) => facts[f]));
}

function checkOne(attempt: DirectiveAttempt, index: number, run: RunView): DirectiveRow {
  const item = ITEMS[attempt.item];
  const t = run.t(index);
  const facts = run.factsAt(index);
  const criticals: string[] = [];

  // indication
  const indicated = isIndicated(item, facts);
  const indicationNotes: string[] = [];
  if (indicated && attempt.indication !== item.indication.id) indicationNotes.push(`The indication is "${item.indication.label}"`);
  if (!indicated && attempt.indication !== 'none') indicationNotes.push(`Not indicated for this patient at this point`);

  // conditions
  const condNotes: string[] = [];
  const results = item.conditions.map((c) => conditionMet(c, run, index));
  const conditionsMet = item.conditionsRule === 'all' ? results.every(Boolean) : results.some(Boolean);
  item.conditions.forEach((c, k) => {
    const said = attempt.conditions.find((x) => x.id === c.id);
    if (!said) return condNotes.push(`${c.label}: not stated`);
    if (said.met !== results[k]) condNotes.push(`${c.label}: said ${said.met ? 'met' : 'not met'}, but it was ${results[k] ? 'met' : 'not met'}`);
    if (!conditionChecked(c, run, index)) condNotes.push(`${c.label}: not ${c.kind === 'vital' ? 'measured' : 'checked'} first`);
    const vital = firstVital(c);
    if (vital && said.value != null) {
      const read = run.lastMeasured(vital.vital, index);
      if (read != null && Math.abs(said.value - read) > Math.max(2, read * 0.05)) condNotes.push(`${c.label}: said ${said.value}, the monitor showed ${read}`);
    }
  });

  // contraindications
  const contraNotes: string[] = [];
  const present = item.contraindications.filter((f) => facts[f]);
  for (const f of item.contraindications) {
    const said = attempt.contraindications.find((x) => x.fact === f);
    if (!said) { contraNotes.push(`${FACTS[f]}: not checked`); continue; }
    if (said.present !== !!facts[f]) contraNotes.push(`${FACTS[f]}: said ${said.present ? 'present' : 'ruled out'}, but it was ${facts[f] ? 'present' : 'not present'}`);
    if (!contraChecked(f, run, index)) contraNotes.push(`${FACTS[f]}: assumed, not asked or checked`);
  }

  const allowed = indicated && conditionsMet && present.length === 0;
  const decisionNotes: string[] = [];
  if (attempt.give && !allowed) decisionNotes.push('Given when the directive does not allow it');
  if (!attempt.give && allowed) decisionNotes.push('Withheld, but the directive allows it');

  if (attempt.give) {
    if (present.length) criticals.push(`${item.label} given: ${present.map((f) => FACTS[f].toLowerCase()).join(', ')} ${present.length > 1 ? 'are contraindications' : 'is a contraindication'}`);
    else if (!indicated) criticals.push(`${item.label} given without an indication`);
    else if (!conditionsMet) criticals.push(`${item.label} given when the conditions were not met (${item.conditions.filter((_, k) => !results[k]).map((c) => c.label).join(', ')})`);
  }

  const rights = attempt.give ? checkRights(attempt, item, index, run, criticals) : null;

  return {
    t,
    item: item.id,
    label: item.label,
    given: attempt.give,
    allowed,
    decision: part(decisionNotes),
    indication: part(indicationNotes),
    conditions: part(condNotes),
    contraindications: part(contraNotes),
    rights,
    critical: criticals.length ? criticals.join('; ') : null,
  };
}

function checkRights(attempt: DirectiveAttempt, item: Item, index: number, run: RunView, criticals: string[]): PartResult {
  const notes: string[] = [];
  const r = attempt.rights;
  if (!r) return part(['5 rights not completed']);
  const facts = run.factsAt(index);
  const t = run.t(index);

  // patient
  if (!r.patient) notes.push('Right patient: identity not confirmed');

  // drug
  const form = item.formulations.find((f) => f.id === r.formulation);
  // the Exam mode drug box offers every directive's formulations, so look the label up anywhere
  const picked = form ?? Object.values(ITEMS).flatMap((x) => x.formulations).find((f) => f.id === r.formulation);
  if (!form || form.wrong) notes.push(`Right drug: ${picked ? picked.label : r.formulation} is the wrong ${item.type === 'drug' ? 'drug or concentration' : 'equipment'}`);

  // route
  if (form && !form.routes.includes(r.route)) notes.push(`Right route: ${r.route} is not a route for ${form.label}`);
  const limit = item.routeLimits?.find((l) => l.route === r.route && facts[l.whenFact]);
  if (limit) {
    notes.push(`Right route: no ${r.route} with ${FACTS[limit.whenFact].toLowerCase()}`);
    criticals.push(`${item.label} given by ${r.route} with ${FACTS[limit.whenFact].toLowerCase()}`);
  }

  // dose
  const range = doseFor(item.id, r.route, run.c.patient);
  if (range) {
    if (!r.dose) notes.push(`Right dose: not stated (directive: ${range.text})`);
    else {
      const given = convertDose(r.dose.value, r.dose.unit, range.unit);
      if (given == null) notes.push(`Right dose: ${r.dose.value} ${r.dose.unit} is the wrong unit (directive: ${range.text})`);
      else if (given < range.min - 1e-9) notes.push(`Right dose: ${r.dose.value} ${r.dose.unit} is too low (directive: ${range.text})`);
      else if (given > range.max + 1e-9) {
        notes.push(`Right dose: ${r.dose.value} ${r.dose.unit} is too high (directive: ${range.text})`);
        criticals.push(`${item.label} dose above the directive (${r.dose.value} ${r.dose.unit}; directive: ${range.text})`);
      }
    }
  }

  // time: repeat interval and maximum doses
  const earlier = run.all({ give: item.id }).filter((i) => i < index);
  if (earlier.length >= item.maxDoses) {
    const what = item.id === 'sga' ? 'attempts' : 'doses';
    notes.push(`Right time: more ${what} than the directive allows (max ${item.maxDoses})`);
    criticals.push(`${item.label}: more ${what} than the directive allows (max ${item.maxDoses})`);
  } else if (earlier.length && item.repeatMin) {
    const since = t - run.t(earlier[earlier.length - 1]);
    if (since < item.repeatMin * 60) notes.push(`Right time: repeated after ${fmtSec(since)} (directive: at least ${item.repeatMin} min apart)`);
  }

  if (item.id === 'cpap') notes.push(...checkCpapTitration(index, run, criticals));
  return part(notes);
}

/** CPAP pressure changes after it was applied: steps of 2.5, at least 5 min apart, max 15. */
function checkCpapTitration(index: number, run: RunView, criticals: string[]): string[] {
  const notes: string[] = [];
  const { step, everyMin, max } = CPAP_TITRATION;
  let pressure: number = CPAP_TITRATION.start;
  let lastT = run.t(index);
  const dose = run.events[index].kind === 'directive' ? (run.events[index] as { check: DirectiveAttempt }).check.rights?.dose : undefined;
  if (dose && dose.unit === 'cmH2O') pressure = dose.value;
  for (let i = index + 1; i < run.events.length; i++) {
    const e = run.events[i];
    if (e.kind === 'do' && e.id === 'cpap_off') break;
    if (e.kind !== 'do' || e.id !== 'cpap_pressure' || e.value == null) continue;
    if (e.value > max) {
      notes.push(`CPAP raised to ${e.value} cmH2O at ${fmtSec(e.t)} (max ${max})`);
      criticals.push(`CPAP above ${max} cmH2O`);
    } else if (e.value > pressure) {
      if (e.value - pressure > step + 1e-9) notes.push(`CPAP raised by ${e.value - pressure} cmH2O at ${fmtSec(e.t)} (steps of ${step})`);
      if (e.t - lastT < everyMin * 60) notes.push(`CPAP raised after ${fmtSec(e.t - lastT)} at ${fmtSec(e.t)} (at least ${everyMin} min apart)`);
    }
    pressure = e.value;
    lastT = e.t;
  }
  return notes;
}

export function checkDirectives(run: RunView): DirectiveRow[] {
  const rows: DirectiveRow[] = [];
  run.events.forEach((e, i) => {
    if (e.kind === 'directive') rows.push(checkOne(e.check, i, run));
  });
  return rows;
}

/** A row is fully correct when every part is. */
export const rowCorrect = (r: DirectiveRow) =>
  r.decision.ok && r.indication.ok && r.conditions.ok && r.contraindications.ok && (r.rights?.ok ?? true) && !r.critical;
