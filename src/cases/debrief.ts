/**
 * Turns a finished run into the debrief: targets hit and missed (no scores or percentages,
 * decided 4 Dec), the Directive check rows, and the critical items for the top.
 */
import { checkDirectives } from './checkDirectives';
import { checkTargets } from './checkTargets';
import { RunView, resolveCase } from './runView';
import type { CaseFile, Debrief, RunEvent, TargetResult } from './types';

const rank = (r: TargetResult) => (r.status === 'missed' ? (r.critical ? 0 : 1) : 2);

export function buildDebrief(file: CaseFile, events: RunEvent[], variation?: string | null): Debrief {
  const run = new RunView(resolveCase(file, variation), events);
  const all = checkTargets(file.targets, run);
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
  return { targets, directives, critical };
}
