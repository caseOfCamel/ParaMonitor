/**
 * Turns a finished run into the debrief: targets hit and missed (no scores or percentages,
 * decided 4 Dec), the Directive check rows, and the critical items for the top.
 */
import { checkDirectives } from './checkDirectives';
import { checkTargets } from './checkTargets';
import { O2_IDS } from './catalog';
import { fmtSec, RunView, resolveCase } from './runView';
import type { CaseFile, Debrief, Match, RunEvent, Target, TargetResult } from './types';

const matchUsesDirective = (m: Match): boolean => 'give' in m || 'check' in m || ('anyOf' in m && m.anyOf.some(matchUsesDirective));

const targetMatches = (t: Target): (Match | undefined)[] =>
  t.kind === 'order' ? [t.first, t.then] : t.kind === 'time' ? [t.event, t.from] : t.kind === 'mustDo' ? [t.event, t.after, t.afterEach] : [t.event];

/** Whether a target depends on a Directive check (giving or checking a directive drug or procedure). */
export function targetUsesDirective(t: Target): boolean {
  return targetMatches(t).some((m) => m != null && matchUsesDirective(m));
}

const matchUsesO2 = (m: Match): boolean => ('do' in m && O2_IDS.includes(m.do)) || ('anyOf' in m && m.anyOf.some(matchUsesO2));

/** Whether any of the case's targets needs a Directive check. */
export const caseUsesDirectives = (file: CaseFile) => file.targets.some(targetUsesDirective);

/**
 * Solo runs log their arrival with how long the CEMCAP (the pre-arrival checklist) ran. Starting
 * it before arriving is a target in every case; runs with no arrival event (case self-tests,
 * older runs) don't get it.
 */
export function cemcapResult(events: RunEvent[]): TargetResult[] {
  const a = events.find((e) => e.kind === 'arrive');
  if (!a || a.kind !== 'arrive') return [];
  const done = a.cemcapSec != null;
  return [
    {
      id: 'cemcap',
      label: 'CEMCAP started before arrival',
      domain: 'situation',
      kind: 'order',
      status: done ? 'hit' : 'missed',
      critical: false,
      detail: done ? `${fmtSec(a.cemcapSec!)} before arriving` : 'not started before arriving',
    },
  ];
}

/** Times for the debrief: total (from CEMCAP start, or arrival) and on scene (from arrival). */
export function runTimes(events: RunEvent[]): { cemcapSec: number | null; sceneSec: number; totalSec: number } {
  const a = events.find((e) => e.kind === 'arrive');
  const cemcapSec = a?.kind === 'arrive' ? a.cemcapSec : null;
  const sceneSec = Math.max(0, ...events.filter((e) => e.kind === 'end').map((e) => e.t));
  return { cemcapSec, sceneSec, totalSec: sceneSec + (cemcapSec ?? 0) };
}

const rank = (r: TargetResult) => (r.status === 'missed' ? (r.critical ? 0 : 1) : 2);

/**
 * `directives: false` when the run had no Directive check screen: targets that need one are put
 * in `notScored` instead of being marked missed.
 */
export function buildDebrief(file: CaseFile, events: RunEvent[], variation?: string | null, opts: { directives?: boolean } = {}): Debrief {
  const run = new RunView(resolveCase(file, variation), events, { o2Flow: true });
  const scored = opts.directives === false ? file.targets.filter((t) => !targetUsesDirective(t)) : file.targets;
  const unscored = opts.directives === false ? file.targets.filter(targetUsesDirective) : [];
  // an oxygen target missed because of the device or flow says which
  const o2Problem = run.o2?.find((x) => !x.ok)?.problem;
  const o2Targets = new Set(scored.filter((t) => targetMatches(t).some((m) => m != null && matchUsesO2(m))).map((t) => t.id));
  const all = [...cemcapResult(events), ...checkTargets(scored, run).map((r) => (o2Problem && r.status === 'missed' && o2Targets.has(r.id) && !run.o2!.some((x) => x.ok) ? { ...r, detail: o2Problem } : r))];
  // missed critical, then missed, then hit; case order within each group
  const targets = all
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.status !== 'n/a')
    .sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i)
    .map(({ r }) => r);
  const directives = checkDirectives(run);
  const critical = [
    ...targets.filter((r) => r.critical && r.status === 'missed').map((r) => `${r.label} (${r.detail})`),
    ...directives.filter((d) => d.critical).map((d) => d.critical as string),
  ];
  const notScored = unscored.map((t) => ({ id: t.id, label: t.label, domain: t.domain, kind: t.kind, status: 'n/a' as const, critical: t.kind === 'never', detail: 'needs the Directive check screen' }));
  return { targets, directives, critical, notScored };
}
