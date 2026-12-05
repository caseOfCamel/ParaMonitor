/**
 * Reads a run's event log against its case: which events match, what state the patient was in
 * at any point, and what was true about the patient then.
 */
import type { Vitals } from '../shared/types';
import { ACTION_ALSO, ACTIONS, ASSESS_ALSO, O2_FLOW, O2_IDS, ASSESSMENTS, QUESTIONS, type ActionId, type AssessmentId, type FactId, type QuestionId } from './catalog';
import { ITEMS, type RevealRef } from './directives';
import type { CaseFile, CaseState, Match, MeasuredVital, Patient, RunEvent } from './types';

/** The case with a variation applied. */
export interface ResolvedCase {
  file: CaseFile;
  variation: string | null;
  patient: Patient;
  facts: Partial<Record<FactId, boolean>>;
  answers: Partial<Record<QuestionId, string>>;
  findings: Partial<Record<AssessmentId, string>>;
}

export function resolveCase(file: CaseFile, variationId?: string | null): ResolvedCase {
  const v = variationId ? file.variations?.find((x) => x.id === variationId) : undefined;
  if (variationId && !v) throw new Error(`Case ${file.id} has no variation "${variationId}"`);
  return {
    file,
    variation: v?.id ?? null,
    patient: { ...file.patient, ...v?.patient },
    facts: { ...file.facts, ...v?.facts },
    answers: { ...file.answers, ...v?.answers },
    findings: { ...file.findings, ...v?.findings },
  };
}

export const fmtSec = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const ordinal = (n: number) => (n === 1 ? '' : `${n}${n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'} `);

/** A short name for what a Match picks out, for debrief text. */
export function matchLabel(m: Match): string {
  const nth = ordinal(m.nth ?? 1);
  if ('do' in m) return nth + ACTIONS[m.do];
  if ('ask' in m) return `${nth}Asked: ${QUESTIONS[m.ask]}`;
  if ('assess' in m) return nth + ASSESSMENTS[m.assess];
  if ('measure' in m) return `${nth}${m.measure.toUpperCase()} measured`;
  if ('state' in m) return `Patient state "${m.state}"`;
  if ('prompt' in m) return `${nth}Monitor prompt "${m.prompt}"`;
  if ('give' in m) return `${nth}${ITEMS[m.give].label} given`;
  if ('check' in m) return `${nth}${ITEMS[m.check].label} Directive check`;
  return m.anyOf.map(matchLabel).join(' or ');
}

/** An oxygen session: from the first oxygen line until "O2 stopped". */
export interface O2Session {
  /** Index (in the sorted events) of the first line, which is when it counts from. */
  start: number;
  ok: boolean;
  /** Why it doesn't count yet, for the debrief, when not ok. */
  problem: string;
}

const isO2Event = (e: RunEvent) => e.kind === 'do' && (O2_IDS.includes(e.id) || (e.id === 'bvm' && e.value != null));
const o2Name = (id: ActionId) => (id === 'bvm' ? 'O2 by BVM' : ACTIONS[id]);

/** Groups oxygen lines into sessions and says whether each had a named device at a flow in range. */
export function o2Sessions(events: RunEvent[]): O2Session[] {
  const out: O2Session[] = [];
  let cur: (O2Session & { device: ActionId | null; flow: number | null }) | null = null;
  const close = () => {
    if (cur) out.push({ start: cur.start, ok: cur.ok, problem: cur.problem });
    cur = null;
  };
  events.forEach((e, i) => {
    if (e.kind === 'do' && e.id === 'o2_stop') return close();
    if (e.kind !== 'do' || !isO2Event(e)) return;
    cur ??= { start: i, ok: false, problem: '', device: null, flow: null };
    if (e.id !== 'o2') cur.device = e.id;
    if (e.value != null) cur.flow = e.value;
    if (cur.ok) return;
    const range = cur.device ? O2_FLOW[cur.device] : undefined;
    if (!cur.device) cur.problem = cur.flow != null ? `oxygen at ${cur.flow} L/min, but no device named` : 'oxygen applied, but no device or flow named';
    else if (cur.flow == null) cur.problem = `${o2Name(cur.device)}, but no flow rate given`;
    else if (range && (cur.flow < range[0] || cur.flow > range[1]))
      cur.problem = `${o2Name(cur.device)} at ${cur.flow} L/min (should be ${range[0] === range[1] ? range[0] : `${range[0]} to ${range[1]}`} L/min)`;
    else cur.ok = true;
  });
  close();
  return out;
}

const isO2Match = (m: Match) => 'do' in m && O2_IDS.includes(m.do);

function matchesEvent(m: Match, e: RunEvent, o2Ok?: (e: RunEvent) => boolean): boolean {
  if ('anyOf' in m) return m.anyOf.some((x) => matchesEvent(x, e, o2Ok));
  // the debrief's oxygen: only the start of a session with a device and a flow in range
  if (o2Ok && isO2Match(m)) return o2Ok(e);
  if ('do' in m) return e.kind === 'do' && (e.id === m.do || !!ACTION_ALSO[e.id]?.includes(m.do));
  if ('ask' in m) return e.kind === 'ask' && e.id === m.ask;
  if ('assess' in m) return e.kind === 'assess' && (e.id === m.assess || !!ASSESS_ALSO[e.id]?.includes(m.assess));
  if ('measure' in m) return e.kind === 'measure' && e.vital === m.measure;
  if ('state' in m) return e.kind === 'state' && e.id === m.state;
  if ('prompt' in m) return e.kind === 'prompt' && e.id === m.prompt;
  if ('give' in m) return e.kind === 'directive' && e.check.item === m.give && e.check.give;
  return e.kind === 'directive' && e.check.item === m.check;
}

export class RunView {
  readonly events: RunEvent[];
  readonly c: ResolvedCase;
  private readonly baseline: CaseState;
  /** Oxygen sessions, when oxygen is scored strictly (the debrief). */
  readonly o2: O2Session[] | null;
  private readonly o2Ok?: (e: RunEvent) => boolean;

  /** `o2Flow`: oxygen targets need a named device and a flow in range (the debrief does this). */
  constructor(c: ResolvedCase, events: RunEvent[], opts: { o2Flow?: boolean } = {}) {
    this.c = c;
    // stable sort by time, so ties keep their logged order
    this.events = events.map((e, i) => ({ e, i })).sort((a, b) => a.e.t - b.e.t || a.i - b.i).map((x) => x.e);
    this.baseline = c.file.states[0];
    this.o2 = opts.o2Flow ? o2Sessions(this.events) : null;
    if (this.o2) {
      const ok = new Set(this.o2.filter((x) => x.ok).map((x) => this.events[x.start]));
      this.o2Ok = (e) => ok.has(e);
    }
  }

  /** Indexes of every event the match picks out (ignoring nth), in order. */
  all(m: Match, afterIndex = -1): number[] {
    const out: number[] = [];
    this.events.forEach((e, i) => {
      if (i > afterIndex && matchesEvent(m, e, this.o2Ok)) out.push(i);
    });
    return out;
  }

  /** Index of the match's nth occurrence after `afterIndex`, or -1. */
  find(m: Match, afterIndex = -1): number {
    return this.all(m, afterIndex)[(m.nth ?? 1) - 1] ?? -1;
  }

  t(index: number): number {
    return index < 0 ? 0 : this.events[index].t;
  }

  /** The case state the patient was in when event `index` happened. */
  stateAt(index: number): CaseState {
    let id: string | null = null;
    for (let i = 0; i < index && i < this.events.length; i++) {
      const e = this.events[i];
      if (e.kind === 'state') id = e.id;
    }
    return (id && this.c.file.states.find((s) => s.id === id)) || this.baseline;
  }

  factsAt(index: number): Partial<Record<FactId, boolean>> {
    return { ...this.c.facts, ...this.stateAt(index).facts };
  }

  /** The case's vitals for the state at that point (what the monitor was heading to). */
  vitalsAt(index: number): Vitals {
    return { ...this.baseline.vitals, ...this.stateAt(index).vitals } as Vitals;
  }

  /** The last value the student read for a vital before event `index`, or null if never measured. */
  lastMeasured(vital: MeasuredVital, index: number): number | null {
    for (let i = Math.min(index, this.events.length) - 1; i >= 0; i--) {
      const e = this.events[i];
      if (e.kind === 'measure' && e.vital === vital) return e.value;
    }
    return null;
  }

  /** Whether any of these happened before event `index`. */
  revealedBefore(refs: RevealRef[] | undefined, index: number): boolean {
    if (!refs || refs.length === 0) return true;
    for (let i = 0; i < index && i < this.events.length; i++) {
      const e = this.events[i];
      const ref = e.kind === 'ask' ? `ask:${e.id}` : e.kind === 'assess' ? `assess:${e.id}` : e.kind === 'do' ? `do:${e.id}` : null;
      if (ref && (refs as string[]).includes(ref)) return true;
      if (e.kind === 'do' && ACTION_ALSO[e.id]?.some((id) => (refs as string[]).includes(`do:${id}`))) return true;
      if (e.kind === 'assess' && ASSESS_ALSO[e.id]?.some((id) => (refs as string[]).includes(`assess:${id}`))) return true;
    }
    return false;
  }
}
