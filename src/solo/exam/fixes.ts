import type { MisReport } from '../../auth/schoolAuth';
/**
 * Exam mode debrief fixes (phase 3). After the run the student can say what an unplaced line
 * meant ("I meant…"), or take a wrong match out of scoring ("Not what I meant"). Fixes never
 * change what happened to the patient during the run; they only change the event log that the
 * debrief scores, and every changed line is tagged.
 */
import { O2_IDS, type ActionId, type AssessmentId, type QuestionId } from '../../cases/catalog';
import { toClause } from './normalize';
import type { Debrief, DirectiveAttempt, RunEvent } from '../../cases/types';
import { intentLabel } from './labels';

export interface Fix {
  removed?: boolean;
  /** Intent key, e.g. "ask:allergies" or "give:salbutamol". */
  meant?: string;
  /** For a "give:" fix: the Directive check filled in after the run. */
  check?: DirectiveAttempt;
}

/** Fixes keyed by the index of the 'said' event in the run's events. */
export type Fixes = Record<number, Fix>;

type Said = Extract<RunEvent, { kind: 'said' }>;
const isSaid = (e: RunEvent | undefined): e is Said => e?.kind === 'said';

/**
 * The event a sure or picked line produced, or null when it produced none (a sensor that was
 * already on, a Directive check that was cancelled...). Searches up to the next typed line; a
 * Directive check is filled in while other lines can be typed, so for "give:" it searches on
 * until the same item is asked for again.
 */
export function linkedEvent(events: RunEvent[], i: number): number | null {
  const ev = events[i];
  if (!isSaid(ev) || (ev.outcome !== 'sure' && ev.outcome !== 'chosen')) return null;
  const [kind, id] = ev.intents[0].split(':');
  for (let j = i + 1; j < events.length; j++) {
    const e = events[j];
    if (isSaid(e) && (kind !== 'give' || e.intents[0] === ev.intents[0])) return null;
    if (kind === 'give' ? e.kind === 'directive' && e.check.item === id : e.kind === kind && 'id' in e && e.id === id) return j;
  }
  return null;
}

/**
 * Lines the app didn't act on, for the "Not understood" list: not understood, "Neither",
 * "don't…" lines, a "Did you mean" left unanswered, and lines whose match was removed.
 */
export function unplaced(events: RunEvent[], fixes: Fixes = {}): number[] {
  const out: number[] = [];
  events.forEach((e, i) => {
    if (!isSaid(e)) return;
    if (e.outcome === 'none' || e.outcome === 'dismissed' || e.outcome === 'negated') out.push(i);
    else if (e.outcome === 'close') {
      const answered = events.slice(i + 1).some((x) => isSaid(x) && x.text === e.text && (x.outcome === 'chosen' || x.outcome === 'dismissed'));
      if (!answered) out.push(i);
    } else if (fixes[i]?.removed) out.push(i);
  });
  return out;
}

/** Lines whose match can be taken back: they acted, and something was recorded. */
export const removable = (events: RunEvent[]) => events.flatMap((_, i) => (linkedEvent(events, i) != null ? [i] : []));

function lateEvent(t: number, f: Fix, said = ''): RunEvent | null {
  if (!f.meant) return null;
  const [kind, id] = f.meant.split(':');
  if (kind === 'ask') return { t, kind: 'ask', id: id as QuestionId, late: true };
  if (kind === 'assess') return { t, kind: 'assess', id: id as AssessmentId, late: true };
  if (kind === 'do') {
    // an oxygen line keeps the flow it named ("put her on 15 L" → I meant O2 by NRB)
    const v = O2_IDS.includes(id as ActionId) || id === 'bvm' ? toClause(said).value : undefined;
    const flow = v && v.unit !== 'cmH2O' && (id !== 'bvm' || v.unit === 'L/min') ? v.value : undefined;
    return { t, kind: 'do', id: id as ActionId, ...(flow != null ? { value: flow } : {}), late: true };
  }
  if (kind === 'give' && f.check) return { t, kind: 'directive', check: f.check, late: true };
  return null;
}

/**
 * The event log the debrief scores: removed matches dropped, "I meant…" steps added right after
 * their line, at the line's time. `origin` gives each event's index in the run's own log (null
 * for added steps).
 */
export function fixLog(events: RunEvent[], fixes: Fixes): { events: RunEvent[]; origin: (number | null)[] } {
  const drop = new Set<number>();
  for (const [k, f] of Object.entries(fixes)) {
    if (!f.removed) continue;
    const j = linkedEvent(events, Number(k));
    if (j != null) drop.add(j);
  }
  const out: RunEvent[] = [];
  const origin: (number | null)[] = [];
  events.forEach((ev, i) => {
    if (drop.has(i)) return;
    const f = fixes[i];
    origin.push(i);
    if (!isSaid(ev) || !f || (!f.removed && !f.meant)) return void out.push(ev);
    out.push({ ...ev, fix: { ...(f.removed ? { removed: true } : {}), ...(f.meant ? { meant: f.meant } : {}) } });
    const late = lateEvent(ev.t, f, ev.text);
    if (late) {
      out.push(late);
      origin.push(null);
    }
  });
  return { events: out, origin };
}

export const applyFixes = (events: RunEvent[], fixes: Fixes) => fixLog(events, fixes).events;

/** Targets whose result changed because of a fix, with the tag to show: target id → tag. */
export function changedTargets(before: Debrief, after: Debrief): Record<string, string> {
  const was = new Map(before.targets.map((t) => [t.id, t.status]));
  const tags: Record<string, string> = {};
  for (const t of after.targets) {
    const s = was.get(t.id);
    if (s != null && s !== t.status) tags[t.id] = t.status === 'hit' ? 'fixed after the run' : 'changed after the run';
  }
  return tags;
}

export const hasFixes = (fixes: Fixes) => Object.values(fixes).some((f) => f.removed || f.meant);

const WHY: Record<string, string> = { none: 'not understood', dismissed: 'picked Neither', negated: '"don\'t" line', close: 'did you mean, unanswered' };

/**
 * "Copy for instructor": the lines that weren't understood, with what the student said they
 * meant, so the phrase bank can grow. Only the student's own words, the case number and the app
 * version: no other case content.
 */
/** The lines the app didn't understand (and what the student meant), as sent by "Report misunderstanding". */
export function misReport(caseId: string, appVersion: string, events: RunEvent[], fixes: Fixes): MisReport {
  const lines = unplaced(events, fixes).flatMap((i) => {
    const e = events[i];
    if (!isSaid(e)) return [];
    const f = fixes[i];
    const why = f?.removed ? `matched to ${intentLabel(e.intents[0])}, not what I meant` : WHY[e.outcome] ?? e.outcome;
    return [{ t: Math.round(e.t), said: e.text.replace(/\s+/g, ' ').trim().slice(0, 300), why, meant: f?.meant ? intentLabel(f.meant).slice(0, 120) : '(not picked)' }];
  });
  return { caseId, version: appVersion, lines: lines.slice(0, 50) };
}
