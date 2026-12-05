/**
 * The solo case engine: does the instructor's job. It keeps the run's event log, moves the
 * patient between the case's states when its rules fire, and says what the monitor should show.
 *
 * Pure logic, no React and no timers: the page calls record() for each thing the student does
 * and tick() on a timer, then applies the transitions it gets back to the monitor scenario.
 */
import type { Vitals } from '../shared/types';
import { ASSESSMENTS, QUESTIONS, type ActionId, type AssessmentId, type QuestionId } from '../cases/catalog';
import { RunView, resolveCase, type ResolvedCase } from '../cases/runView';
import type { CaseFile, CaseState, RunEvent, Target } from '../cases/types';

export interface Transition {
  t: number;
  to: CaseState;
  /** Seconds to trend the vitals over. */
  overSec: number;
}

export interface Message {
  t: number;
  kind: 'answer' | 'finding' | 'update' | 'note' | 'you';
  title: string;
  text: string;
}

/** Sensor actions → the monitor procedures they complete. */
export const SENSOR_ACTIONS: Partial<Record<ActionId, 'pads' | 'leads' | 'spo2' | 'cuff' | 'etco2' | 'temp'>> = {
  pads: 'pads',
  leads: 'leads',
  spo2_probe: 'spo2',
  bp_cuff: 'cuff',
  etco2_line: 'etco2',
  temp_probe: 'temp',
};

export class SoloEngine {
  readonly c: ResolvedCase;
  readonly events: RunEvent[] = [];
  state: CaseState;
  private fired = new Set<string>();
  private updatesShown = new Set<number>();

  constructor(file: CaseFile, variation: string | null = null) {
    this.c = resolveCase(file, variation);
    this.state = file.states[0];
  }

  get file(): CaseFile {
    return this.c.file;
  }

  /** The case's vitals for the current state (the monitor trends toward these). */
  targetVitals(): Vitals {
    return { ...this.file.states[0].vitals, ...this.state.vitals } as Vitals;
  }

  /** Adds an event, then fires any rules it sets off. Events must come in time order. */
  record(ev: RunEvent): Transition[] {
    this.events.push(ev);
    return this.evaluate(ev.t);
  }

  /** Fires time-based rules. Returns the transitions and any timed updates now due. */
  tick(t: number): { transitions: Transition[]; updates: Message[] } {
    const updates: Message[] = [];
    (this.file.updates ?? []).forEach((u, i) => {
      if (t >= u.atSec && !this.updatesShown.has(i)) {
        this.updatesShown.add(i);
        updates.push({ t, kind: 'update', title: 'Update', text: u.text });
      }
    });
    return { transitions: this.evaluate(t), updates };
  }

  private evaluate(t: number): Transition[] {
    const out: Transition[] = [];
    // each rule fires at most once; keep going until nothing more fires
    for (let changed = true; changed; ) {
      changed = false;
      const run = new RunView(this.c, this.events);
      for (const rule of this.file.rules) {
        if (this.fired.has(rule.id)) continue;
        if (rule.inStates && !rule.inStates.includes(this.state.id)) continue;
        const w = rule.when;
        const due = 'atSec' in w ? t >= w.atSec : 'on' in w ? run.find(w.on) >= 0 : t >= w.notBySec && run.find(w.event) < 0;
        if (!due) continue;
        this.fired.add(rule.id);
        const to = this.file.states.find((s) => s.id === rule.goTo);
        if (!to || to.id === this.state.id) continue;
        this.state = to;
        this.events.push({ t, kind: 'state', id: to.id });
        out.push({ t, to, overSec: rule.overSec ?? 0 });
        changed = true;
        break;
      }
    }
    return out;
  }

  /** The answer to a question, from the case (with its variation). */
  answer(id: QuestionId): string {
    // "any pain?": a case with pain repeats its signs and symptoms; one without says so
    if (id === 'pain' && this.c.answers.pain == null) {
      const pain = this.state.facts?.pain ?? this.c.facts.pain;
      return pain ? (this.c.answers.symptoms ?? 'Nothing to add.') : 'No pain indicated.';
    }
    return this.c.answers[id] ?? 'Nothing to add.';
  }

  /** What an exam step finds now: the current state's finding, else the baseline one. */
  finding(id: AssessmentId, vitals: Vitals, hasPulse: boolean): string {
    const of = (k: AssessmentId) => this.state.findings?.[k] ?? this.c.findings[k];
    if (id === 'shock') {
      // the case's "shock" finding is the cap refill; the skin comes from its own finding
      const skin = of('skin') ?? (hasPulse ? 'Nothing abnormal found.' : 'Pale.');
      const cap = of('shock') ?? (hasPulse ? null : 'No cap refill (no pulse).');
      return cap ? `Skin: ${skin} Cap refill: ${cap}` : `Skin: ${skin}`;
    }
    // only what threatens life; the rest is for the head-to-toe
    if (id === 'life_threats') return of('life_threats') ?? 'No life threats found.';
    if (id === 'bystanders') return of('bystanders') ?? 'No bystanders on scene.';
    const text = of(id);
    // the rate the student would count, from the vitals right now
    const extra = id === 'pulse' && hasPulse ? `Pulse ${Math.round(vitals.hr)}/min.` : id === 'breathing' && vitals.rr > 0 ? `Resp rate ${Math.round(vitals.rr)}/min.` : '';
    if (text && extra) return `${text} ${extra}`;
    if (text) return text;
    if (extra) return extra;
    return id === 'pulse' ? 'No palpable pulse.' : id === 'breathing' ? 'Not breathing.' : 'Nothing abnormal found.';
  }

  /** A message for the feed for an ask or assess event. */
  describe(ev: RunEvent, vitals: Vitals, hasPulse: boolean): Message | null {
    if (ev.kind === 'ask') return { t: ev.t, kind: 'answer', title: QUESTIONS[ev.id], text: this.answer(ev.id) };
    if (ev.kind === 'assess') return { t: ev.t, kind: 'finding', title: ASSESSMENTS[ev.id], text: this.finding(ev.id, vitals, hasPulse) };
    return null;
  }
}

/**
 * Hints (only when the student turned them on): time targets whose time has passed without
 * them being done. Returns the first one's label, or null.
 */
export function dueHint(targets: Target[], run: RunView, t: number): string | null {
  for (const target of targets) {
    if (target.kind !== 'time') continue;
    const from = target.from ? run.find(target.from) : -1;
    if (target.from && from < 0) continue;
    if (run.find(target.event, from) >= 0) continue;
    if (t - run.t(from) > target.withinSec) return target.label;
  }
  return null;
}
