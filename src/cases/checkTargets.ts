/** Marks each of a case's targets hit, missed or not applicable, from the run's event log. */
import { fmtSec, matchLabel, type RunView } from './runView';
import type { Target, TargetResult, TargetStatus } from './types';

export function checkTarget(target: Target, run: RunView): TargetResult {
  const result = (status: TargetStatus, detail: string): TargetResult => ({
    id: target.id,
    label: target.label,
    domain: target.domain,
    kind: target.kind,
    status,
    critical: target.kind === 'never',
    detail,
  });

  switch (target.kind) {
    case 'time': {
      const from = target.from ? run.find(target.from) : -1;
      if (target.from && from < 0) return result('n/a', `${matchLabel(target.from)} didn't happen`);
      const at = run.find(target.event, from);
      const goal = `target ${fmtSec(target.withinSec)}`;
      if (at < 0) return result('missed', `not done (${goal})`);
      const took = run.t(at) - run.t(from);
      return result(took <= target.withinSec ? 'hit' : 'missed', `${fmtSec(took)} (${goal})`);
    }
    case 'order': {
      const then = run.find(target.then);
      if (then < 0) return result('n/a', `${matchLabel(target.then)} didn't happen`);
      const first = run.find(target.first);
      if (first >= 0 && first < then) return result('hit', `done at ${fmtSec(run.t(first))}, before ${matchLabel(target.then)} at ${fmtSec(run.t(then))}`);
      if (first < 0) return result('missed', `not done before ${matchLabel(target.then)} at ${fmtSec(run.t(then))}`);
      return result('missed', `done at ${fmtSec(run.t(first))}, after ${matchLabel(target.then)} at ${fmtSec(run.t(then))}`);
    }
    case 'mustDo': {
      if (target.afterEach) {
        const anchors = run.all(target.afterEach);
        if (anchors.length === 0) return result('n/a', `${matchLabel(target.afterEach)} didn't happen`);
        const misses: string[] = [];
        anchors.forEach((a, k) => {
          const next = anchors[k + 1] ?? Infinity;
          const done = run.all(target.event, a).some((i) => i < next);
          if (!done) misses.push(fmtSec(run.t(a)));
        });
        return misses.length === 0
          ? result('hit', `done after all ${anchors.length}`)
          : result('missed', `not done after the one at ${misses.join(', ')}`);
      }
      const after = target.after ? run.find(target.after) : -1;
      if (target.after && after < 0) return result('n/a', `${matchLabel(target.after)} didn't happen`);
      const at = run.find(target.event, after);
      return at >= 0 ? result('hit', fmtSec(run.t(at))) : result('missed', target.after ? `not done after ${matchLabel(target.after)}` : 'not done');
    }
    case 'never': {
      const at = run.find(target.event);
      return at < 0 ? result('hit', 'not done') : result('missed', `at ${fmtSec(run.t(at))}`);
    }
  }
}

export const checkTargets = (targets: Target[], run: RunView) => targets.map((t) => checkTarget(t, run));
