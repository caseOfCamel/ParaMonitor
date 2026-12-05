/// <reference types="node" />
/**
 * Plays each real course case's model run through solo practice, the way a student would:
 * every Directive check goes through the solo form. Like privateCases.test.ts, it reads the case
 * files from OUTSIDE the repo and is skipped when they aren't there (as on CI).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rowCorrect } from '../cases/checkDirectives';
import { buildDebrief } from '../cases/debrief';
import type { CaseFile, DirectiveAttempt } from '../cases/types';
import { emptyForm, SOLO_ITEMS, toAttempt } from './directiveForm';
import { SoloEngine } from './engine';
import { throughRecall } from './exam/typedRecall';

const dir = resolve(process.env.CASES_DIR ?? join(process.cwd(), '..', 'paramonitor-cases'));
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];

/** The form filled in to give exactly this attempt, then submitted. */
function throughForm(a: DirectiveAttempt): DirectiveAttempt {
  const f = emptyForm(a.item);
  f.indication = a.indication;
  for (const c of a.conditions) f.conditions[c.id] = { met: c.met, value: c.value != null ? String(c.value) : '' };
  for (const c of a.contraindications) f.contraindications[c.fact] = { present: c.present, how: c.how ?? '' };
  f.give = a.give;
  if (a.rights) {
    Object.assign(f, { patient: a.rights.patient, formulation: a.rights.formulation, route: a.rights.route });
    if (a.rights.dose) Object.assign(f, { dose: String(a.rights.dose.value), unit: a.rights.dose.unit });
  }
  return toAttempt(a.item, f);
}

describe.skipIf(files.length === 0)(`solo replay of the course cases in ${dir}`, () => {
  it.each(files)('%s: the model run hits everything in solo', (name) => {
    const file = JSON.parse(readFileSync(join(dir, name), 'utf8')) as CaseFile;
    const { variation = null, events } = file.selfTest.model;
    const e = new SoloEngine(file, variation);
    for (const ev of events) {
      // the engine writes the state changes itself
      if (ev.kind === 'state' || ev.kind === 'end') continue;
      e.tick(ev.t);
      if (ev.kind === 'directive') {
        expect(SOLO_ITEMS).toContain(ev.check.item);
        const sent = throughForm(ev.check);
        expect(sent).toEqual(ev.check);
        e.record({ ...ev, check: sent });
      } else e.record(ev);
    }
    e.record({ t: events.at(-1)!.t, kind: 'end' });
    const states = (evs: typeof events) => evs.flatMap((x) => (x.kind === 'state' ? [x.id] : []));
    expect(states(e.events)).toEqual(states(events));
    const d = buildDebrief(file, e.events, variation);
    expect(d.targets.filter((t) => t.status === 'missed').map((t) => t.id)).toEqual([]);
    expect(d.notScored).toEqual([]);
    expect(d.directives.filter((r) => !rowCorrect(r))).toEqual([]);
  });

  it.each(files)('%s: every Directive check typed into the Exam mode form gives the same result', (name) => {
    const file = JSON.parse(readFileSync(join(dir, name), 'utf8')) as CaseFile;
    const { variation = null, events } = file.selfTest.model;
    const problems: string[] = [];
    const typed = events.map((ev) => {
      if (ev.kind !== 'directive') return ev;
      const r = throughRecall(ev.check);
      problems.push(...r.problems);
      expect(r.attempt).toEqual({ ...ev.check, contraindications: ev.check.contraindications.map(({ fact, present }) => ({ fact, present })) });
      return { ...ev, check: r.attempt };
    });
    expect(problems).toEqual([]);
    const d = buildDebrief(file, typed, variation);
    expect(d.directives.filter((r) => !rowCorrect(r))).toEqual([]);
    expect(d.targets.filter((t) => t.status === 'missed').map((t) => t.id)).toEqual([]);
  });
});
