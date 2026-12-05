/**
 * Reads a run's event log against its case: which events match, what state the patient was in
 * at any point, and what was true about the patient then.
 */
import type { Vitals } from '../shared/types';
import { ACTION_ALSO, ACTIONS, ASSESS_ALSO, ASSESSMENTS, QUESTIONS, type AssessmentId, type FactId, type QuestionId } from './catalog';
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

function matchesEvent(m: Match, e: RunEvent): boolean {
  if ('anyOf' in m) return m.anyOf.some((x) => matchesEvent(x, e));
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

  constructor(c: ResolvedCase, events: RunEvent[]) {
    this.c = c;
    // stable sort by time, so ties keep their logged order
    this.events = events.map((e, i) => ({ e, i })).sort((a, b) => a.e.t - b.e.t || a.i - b.i).map((x) => x.e);
    this.baseline = c.file.states[0];
  }

  /** Indexes of every event the match picks out (ignoring nth), in order. */
  all(m: Match, afterIndex = -1): number[] {
    const out: number[] = [];
    this.events.forEach((e, i) => {
      if (i > afterIndex && matchesEvent(m, e)) out.push(i);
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
