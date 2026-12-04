/**
 * Checks a case file before it is uploaded or used: the shape, every id it refers to, that no
 * contact details slipped in from the source PDF, and that its two self-test runs give the
 * debrief they say they will. A case that fails any of this is rejected.
 */
import { RHYTHMS } from '../shared/rhythms';
import { ACTIONS, ASSESSMENTS, CATEGORIES, DOMAINS, FACTS, QUESTIONS, isKey } from './catalog';
import { rowCorrect } from './checkDirectives';
import { buildDebrief } from './debrief';
import { ITEMS } from './directives';
import { CASE_FORMAT, type CaseFile, type RunEvent } from './types';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isStr = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0;

const VITAL_KEYS = ['hr', 'spo2', 'sys', 'dia', 'rr', 'etco2', 'temp'] as const;
const MEASURED = ['hr', 'spo2', 'sys', 'rr', 'etco2', 'temp'];
const ROUTES = ['MDI', 'NEB', 'IM', 'IV', 'PO', 'mask', 'airway'];
const UNITS = ['mg', 'mcg', 'puffs', 'cmH2O'];
const TOP_KEYS = ['format', 'id', 'title', 'category', 'dispatch', 'objective', 'patient', 'answers', 'findings', 'facts', 'monitorMode', 'states', 'rules', 'targets', 'variations', 'updates', 'teachingPoints', 'selfTest'];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

class Errors {
  list: string[] = [];
  add(path: string, msg: string) {
    this.list.push(`${path}: ${msg}`);
  }
}

function keysIn(x: unknown, allowed: object, path: string, e: Errors, value: (v: unknown) => boolean, what: string) {
  if (x === undefined) return;
  if (!isObj(x)) return e.add(path, 'must be an object');
  for (const [k, v] of Object.entries(x)) {
    if (!isKey(allowed, k)) e.add(`${path}.${k}`, 'unknown id');
    else if (!value(v)) e.add(`${path}.${k}`, `must be ${what}`);
  }
}

function checkMatch(m: unknown, path: string, e: Errors, states: Set<string>) {
  if (!isObj(m)) return e.add(path, 'must be an object');
  const kinds = Object.keys(m).filter((k) => k !== 'nth');
  if (kinds.length !== 1) return e.add(path, 'needs exactly one of do / ask / assess / measure / state / prompt / give / check / anyOf');
  if (m.nth !== undefined && !(Number.isInteger(m.nth) && (m.nth as number) >= 1)) e.add(`${path}.nth`, 'must be a whole number from 1');
  const [k] = kinds;
  const v = m[k];
  const ok: Record<string, () => boolean> = {
    do: () => isKey(ACTIONS, v),
    ask: () => isKey(QUESTIONS, v),
    assess: () => isKey(ASSESSMENTS, v),
    measure: () => MEASURED.includes(v as string),
    state: () => states.has(v as string),
    prompt: () => isStr(v),
    give: () => isKey(ITEMS, v),
    check: () => isKey(ITEMS, v),
    anyOf: () => Array.isArray(v) && v.length > 0,
  };
  if (!ok[k]) return e.add(path, `unknown match "${k}"`);
  if (!ok[k]()) return e.add(`${path}.${k}`, `"${String(v)}" is not a known id`);
  if (k === 'anyOf') (v as unknown[]).forEach((x, i) => checkMatch(x, `${path}.anyOf[${i}]`, e, states));
}

function checkEvent(ev: unknown, path: string, e: Errors, states: Set<string>) {
  if (!isObj(ev)) return e.add(path, 'must be an object');
  if (!isNum(ev.t) || ev.t < 0) e.add(`${path}.t`, 'must be seconds from 0');
  switch (ev.kind) {
    case 'do':
      if (!isKey(ACTIONS, ev.id)) e.add(`${path}.id`, `unknown action "${String(ev.id)}"`);
      if (ev.value !== undefined && !isNum(ev.value)) e.add(`${path}.value`, 'must be a number');
      break;
    case 'ask':
      if (!isKey(QUESTIONS, ev.id)) e.add(`${path}.id`, `unknown question "${String(ev.id)}"`);
      break;
    case 'assess':
      if (!isKey(ASSESSMENTS, ev.id)) e.add(`${path}.id`, `unknown assessment "${String(ev.id)}"`);
      break;
    case 'measure':
      if (!MEASURED.includes(ev.vital as string)) e.add(`${path}.vital`, 'unknown vital');
      if (!isNum(ev.value)) e.add(`${path}.value`, 'must be a number');
      break;
    case 'state':
      if (!states.has(ev.id as string)) e.add(`${path}.id`, `no state "${String(ev.id)}"`);
      break;
    case 'prompt':
      if (!isStr(ev.id)) e.add(`${path}.id`, 'must be text');
      break;
    case 'end':
      break;
    case 'directive': {
      const c = ev.check;
      if (!isObj(c)) return e.add(`${path}.check`, 'must be an object');
      if (!isKey(ITEMS, c.item)) return e.add(`${path}.check.item`, `unknown item "${String(c.item)}"`);
      if (!isStr(c.indication)) e.add(`${path}.check.indication`, 'must be an indication id or "none"');
      if (typeof c.give !== 'boolean') e.add(`${path}.check.give`, 'must be true or false');
      if (!Array.isArray(c.conditions)) e.add(`${path}.check.conditions`, 'must be a list');
      if (!Array.isArray(c.contraindications)) e.add(`${path}.check.contraindications`, 'must be a list');
      else c.contraindications.forEach((x, i) => { if (!isObj(x) || !isKey(FACTS, x.fact)) e.add(`${path}.check.contraindications[${i}]`, 'unknown fact'); });
      if (c.rights !== undefined) {
        const r = c.rights;
        if (!isObj(r)) e.add(`${path}.check.rights`, 'must be an object');
        else {
          if (!ROUTES.includes(r.route as string)) e.add(`${path}.check.rights.route`, 'unknown route');
          if (r.dose !== undefined && !(isObj(r.dose) && isNum(r.dose.value) && UNITS.includes(r.dose.unit as string))) e.add(`${path}.check.rights.dose`, 'must be { value, unit }');
        }
      }
      break;
    }
    default:
      e.add(`${path}.kind`, `unknown event kind "${String(ev.kind)}"`);
  }
}

function findEmails(x: unknown, path: string, e: Errors) {
  if (typeof x === 'string') {
    if (EMAIL.test(x)) e.add(path, 'contains an email address; case files must not carry contact details');
  } else if (Array.isArray(x)) x.forEach((v, i) => findEmails(v, `${path}[${i}]`, e));
  else if (isObj(x)) for (const [k, v] of Object.entries(x)) findEmails(v, `${path}.${k}`, e);
}

/**
 * Shape and reference checks. Returns a list of problems; empty means the shape is valid.
 * Cases loaded in the app have had their self-test removed, so pass `selfTest: false` there.
 */
export function validateShape(x: unknown, opts: { selfTest?: boolean } = {}): string[] {
  const needSelfTest = opts.selfTest ?? true;
  const e = new Errors();
  if (!isObj(x)) return ['case: must be an object'];
  for (const k of Object.keys(x)) if (!TOP_KEYS.includes(k)) e.add(k, 'unknown field');
  if (x.format !== CASE_FORMAT) e.add('format', `must be ${CASE_FORMAT}`);
  if (!(typeof x.id === 'string' && /^\d+\.\d+\.\d+$/.test(x.id))) e.add('id', 'must be a case number like 1.12.1');
  if (!isStr(x.title)) e.add('title', 'required');
  if (!isKey(CATEGORIES, x.category)) e.add('category', `must be one of ${Object.keys(CATEGORIES).join(', ')}`);
  if (!isStr(x.dispatch)) e.add('dispatch', 'required');
  if (x.monitorMode !== 'aed' && x.monitorMode !== 'monitor') e.add('monitorMode', 'must be "aed" or "monitor"');
  const p = x.patient;
  if (!isObj(p) || !isNum(p.age) || p.age < 0 || p.age > 120 || !isNum(p.weightKg) || p.weightKg <= 0) e.add('patient', 'needs age (0 to 120) and weightKg');
  keysIn(x.answers, QUESTIONS, 'answers', e, isStr, 'text');
  keysIn(x.findings, ASSESSMENTS, 'findings', e, isStr, 'text');
  keysIn(x.facts, FACTS, 'facts', e, (v) => typeof v === 'boolean', 'true or false');

  // states
  const states = new Set<string>();
  if (!Array.isArray(x.states) || x.states.length === 0) e.add('states', 'needs at least the baseline state');
  else
    x.states.forEach((s, i) => {
      const path = `states[${i}]`;
      if (!isObj(s) || !isStr(s.id)) return e.add(path, 'needs an id');
      if (states.has(s.id)) e.add(path, `duplicate id "${s.id}"`);
      states.add(s.id);
      if (!isStr(s.label)) e.add(`${path}.label`, 'required');
      if (!isKey(RHYTHMS, s.rhythm)) e.add(`${path}.rhythm`, `unknown rhythm "${String(s.rhythm)}"`);
      if (s.capno !== undefined && s.capno !== 'normal' && s.capno !== 'bronchospasm') e.add(`${path}.capno`, 'must be normal or bronchospasm');
      if (!isObj(s.vitals)) e.add(`${path}.vitals`, 'required');
      else {
        for (const [k, v] of Object.entries(s.vitals)) {
          if (!(VITAL_KEYS as readonly string[]).includes(k)) e.add(`${path}.vitals.${k}`, 'unknown vital');
          else if (!isNum(v)) e.add(`${path}.vitals.${k}`, 'must be a number');
        }
        if (i === 0) for (const k of VITAL_KEYS) if (!isNum(s.vitals[k])) e.add(`${path}.vitals.${k}`, 'the baseline state must give every vital');
      }
      keysIn(s.facts, FACTS, `${path}.facts`, e, (v) => typeof v === 'boolean', 'true or false');
      keysIn(s.findings, ASSESSMENTS, `${path}.findings`, e, isStr, 'text');
    });

  // rules
  const ruleIds = new Set<string>();
  if (!Array.isArray(x.rules)) e.add('rules', 'must be a list (can be empty)');
  else
    x.rules.forEach((r, i) => {
      const path = `rules[${i}]`;
      if (!isObj(r) || !isStr(r.id)) return e.add(path, 'needs an id');
      if (ruleIds.has(r.id)) e.add(path, `duplicate id "${r.id}"`);
      ruleIds.add(r.id);
      if (!states.has(r.goTo as string)) e.add(`${path}.goTo`, `no state "${String(r.goTo)}"`);
      if (r.inStates !== undefined && !(Array.isArray(r.inStates) && r.inStates.every((s) => states.has(s)))) e.add(`${path}.inStates`, 'must list existing states');
      if (r.overSec !== undefined && !(isNum(r.overSec) && r.overSec >= 0)) e.add(`${path}.overSec`, 'must be seconds');
      const w = r.when;
      if (!isObj(w)) e.add(`${path}.when`, 'required');
      else if ('atSec' in w) { if (!isNum(w.atSec)) e.add(`${path}.when.atSec`, 'must be seconds'); }
      else if ('on' in w) checkMatch(w.on, `${path}.when.on`, e, states);
      else if ('notBySec' in w) {
        if (!isNum(w.notBySec)) e.add(`${path}.when.notBySec`, 'must be seconds');
        checkMatch(w.event, `${path}.when.event`, e, states);
      } else e.add(`${path}.when`, 'needs atSec, on, or notBySec + event');
    });

  // targets
  const targetIds = new Set<string>();
  if (!Array.isArray(x.targets) || x.targets.length === 0) e.add('targets', 'needs at least one target');
  else
    x.targets.forEach((t, i) => {
      const path = `targets[${i}]`;
      if (!isObj(t) || !isStr(t.id)) return e.add(path, 'needs an id');
      if (targetIds.has(t.id)) e.add(path, `duplicate id "${t.id}"`);
      targetIds.add(t.id);
      if (!isStr(t.label)) e.add(`${path}.label`, 'required');
      if (!isKey(DOMAINS, t.domain)) e.add(`${path}.domain`, `must be one of ${Object.keys(DOMAINS).join(', ')}`);
      switch (t.kind) {
        case 'time':
          if (!(isNum(t.withinSec) && t.withinSec > 0)) e.add(`${path}.withinSec`, 'must be seconds');
          checkMatch(t.event, `${path}.event`, e, states);
          if (t.from !== undefined) checkMatch(t.from, `${path}.from`, e, states);
          break;
        case 'order':
          checkMatch(t.first, `${path}.first`, e, states);
          checkMatch(t.then, `${path}.then`, e, states);
          break;
        case 'mustDo':
          checkMatch(t.event, `${path}.event`, e, states);
          if (t.after !== undefined) checkMatch(t.after, `${path}.after`, e, states);
          if (t.afterEach !== undefined) checkMatch(t.afterEach, `${path}.afterEach`, e, states);
          if (t.after !== undefined && t.afterEach !== undefined) e.add(path, 'use after or afterEach, not both');
          break;
        case 'never':
          checkMatch(t.event, `${path}.event`, e, states);
          break;
        default:
          e.add(`${path}.kind`, 'must be time, order, mustDo or never');
      }
    });

  // variations
  const variationIds = new Set<string>();
  if (x.variations !== undefined) {
    if (!Array.isArray(x.variations)) e.add('variations', 'must be a list');
    else
      x.variations.forEach((v, i) => {
        const path = `variations[${i}]`;
        if (!isObj(v) || !isStr(v.id)) return e.add(path, 'needs an id');
        if (variationIds.has(v.id)) e.add(path, `duplicate id "${v.id}"`);
        variationIds.add(v.id);
        if (!isStr(v.label)) e.add(`${path}.label`, 'required');
        keysIn(v.facts, FACTS, `${path}.facts`, e, (b) => typeof b === 'boolean', 'true or false');
        keysIn(v.answers, QUESTIONS, `${path}.answers`, e, isStr, 'text');
        keysIn(v.findings, ASSESSMENTS, `${path}.findings`, e, isStr, 'text');
      });
  }

  if (!Array.isArray(x.teachingPoints) || !x.teachingPoints.every(isStr)) e.add('teachingPoints', 'must be a list of text');
  if (x.updates !== undefined && !(Array.isArray(x.updates) && x.updates.every((u) => isObj(u) && isNum(u.atSec) && u.atSec >= 0 && isStr(u.text)))) e.add('updates', 'must be a list of { atSec, text }');

  // self-test runs
  const st = x.selfTest;
  if (!needSelfTest && st === undefined) {
    // loaded in the app: the self-test was checked before upload
  } else if (!isObj(st) || !isObj(st.model) || !isObj(st.mistakes)) e.add('selfTest', 'needs a model run and a mistakes run');
  else {
    for (const name of ['model', 'mistakes'] as const) {
      const run = st[name] as Obj;
      if (run.variation !== undefined && !variationIds.has(run.variation as string)) e.add(`selfTest.${name}.variation`, `no variation "${String(run.variation)}"`);
      if (!Array.isArray(run.events) || run.events.length === 0) e.add(`selfTest.${name}.events`, 'needs events');
      else run.events.forEach((ev, i) => checkEvent(ev, `selfTest.${name}.events[${i}]`, e, states));
    }
    const m = st.mistakes as Obj;
    if (!Array.isArray(m.missed) || !m.missed.every((id) => targetIds.has(id as string))) e.add('selfTest.mistakes.missed', 'must list target ids');
    if (!Array.isArray(m.critical) || !m.critical.every((id) => isKey(ITEMS, id))) e.add('selfTest.mistakes.critical', 'must list directive items (can be empty)');
  }

  findEmails(x, 'case', e);
  return e.list;
}

/** Plays the two self-test runs and compares the debrief with what the case says it should be. */
export function runSelfTest(file: CaseFile): string[] {
  const errors: string[] = [];
  const { model, mistakes } = file.selfTest;

  const good = buildDebrief(file, model.events, model.variation);
  const goodAll = new Set(good.targets.map((r) => r.id));
  for (const t of file.targets) if (!goodAll.has(t.id)) errors.push(`model run: target "${t.id}" didn't apply, so it wasn't tested`);
  for (const r of good.targets) if (r.status !== 'hit') errors.push(`model run: missed "${r.id}" (${r.detail})`);
  for (const d of good.directives) {
    if (!rowCorrect(d)) {
      const notes = [d.decision, d.indication, d.conditions, d.contraindications, d.rights].flatMap((p) => p?.notes ?? []);
      errors.push(`model run: ${d.label} at ${d.t}s not fully correct: ${[...notes, d.critical].filter(Boolean).join('; ')}`);
    }
  }

  const bad = buildDebrief(file, mistakes.events, mistakes.variation);
  const missed = bad.targets.filter((r) => r.status === 'missed').map((r) => r.id).sort();
  const wantMissed = [...mistakes.missed].sort();
  if (missed.join() !== wantMissed.join()) errors.push(`mistakes run: missed [${missed.join(', ')}], expected [${wantMissed.join(', ')}]`);
  const critical = [...new Set(bad.directives.filter((d) => d.critical).map((d) => d.item))].sort();
  const wantCritical = [...new Set(mistakes.critical)].sort();
  if (critical.join() !== wantCritical.join()) errors.push(`mistakes run: critical items [${critical.join(', ')}], expected [${wantCritical.join(', ')}]`);
  if (wantMissed.length === 0) errors.push('mistakes run: must miss at least one target');
  const usesDirective = (evs: RunEvent[]) => evs.some((ev) => ev.kind === 'directive');
  if (usesDirective(model.events) && wantCritical.length === 0) errors.push('mistakes run: the case uses a directive, so the mistakes run must include a critical directive error');
  return errors;
}

/** Everything a case must pass before it is used. */
export function checkCase(x: unknown): { ok: true; file: CaseFile } | { ok: false; errors: string[] } {
  const shape = validateShape(x);
  if (shape.length) return { ok: false, errors: shape };
  const file = x as CaseFile;
  const selfTest = runSelfTest(file);
  return selfTest.length ? { ok: false, errors: selfTest } : { ok: true, file };
}
