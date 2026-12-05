import { describe, expect, it } from 'vitest';
import { buildDebrief } from '../../cases/debrief';
import { fictionalWheeze as file } from '../../cases/fixtures/fictionalWheeze';
import type { RunEvent } from '../../cases/types';
import { buildCsv, buildReport } from '../report';
import { describeRunEvent } from '../timeline';
import { applyFixes, changedTargets, fixLog, misReport, linkedEvent, unplaced } from './fixes';

const said = (t: number, text: string, outcome: Extract<RunEvent, { kind: 'said' }>['outcome'], intents: string[] = []): RunEvent => ({ t, kind: 'said', text, outcome, intents });

// the mistakes run (allergies never asked, CPAP given in asthma), with the lines that led to it
const base = file.selfTest.mistakes.events;
const at = (t: number) => base.findIndex((e) => e.t >= t);
const events: RunEvent[] = [...base.slice(0, at(140)), said(139, 'any alergys', 'none'), ...base.slice(at(140), at(200)), said(199, 'start cpap', 'sure', ['give:cpap']), ...base.slice(at(200))];
const allergyLine = events.findIndex((e) => e.kind === 'said' && e.text === 'any alergys');
const cpapLine = events.findIndex((e) => e.kind === 'said' && e.text === 'start cpap');
const debrief = (ev: RunEvent[]) => buildDebrief(file, ev, null);
const status = (ev: RunEvent[], id: string) => debrief(ev).targets.find((t) => t.id === id)?.status;

describe('Exam mode debrief fixes', () => {
  it('lists lines the app did not act on', () => {
    const ev = [said(1, 'banana', 'none'), said(2, 'what happened', 'close', ['ask:chief_complaint', 'ask:events']), said(3, 'what happened', 'chosen', ['ask:chief_complaint']), { t: 3, kind: 'ask', id: 'chief_complaint' } as RunEvent, said(4, 'pain?', 'close', ['ask:severity', 'ask:region']), said(5, 'hm', 'dismissed', ['ask:onset']), said(6, "don't give nitro", 'negated')];
    expect(unplaced(ev)).toEqual([0, 4, 5, 6]);
    // a removed match joins the list
    expect(unplaced(ev, { 2: { removed: true } })).toEqual([0, 2, 4, 5, 6]);
  });

  it('links a line to the step it triggered, and no further than the next line', () => {
    expect(linkedEvent(events, cpapLine)).toBe(cpapLine + 1);
    const ev = [said(1, 'lungs', 'sure', ['assess:auscultate']), said(2, 'banana', 'none'), { t: 3, kind: 'assess', id: 'auscultate' } as RunEvent];
    expect(linkedEvent(ev, 0)).toBeNull();
    expect(linkedEvent(events, allergyLine)).toBeNull();
  });

  it('"I meant…" counts the step at the time it was said, tagged', () => {
    expect(status(events, 'allergies')).toBe('missed');
    const fixed = applyFixes(events, { [allergyLine]: { meant: 'ask:allergies' } });
    expect(fixed[allergyLine + 1]).toEqual({ t: 139, kind: 'ask', id: 'allergies', late: true });
    expect(status(fixed, 'allergies')).toBe('hit');
    expect(changedTargets(debrief(events), debrief(fixed))).toEqual({ allergies: 'fixed after the run' });
    expect(describeRunEvent(fixed[allergyLine], file)).toContain('I meant: Ask: Allergies, fixed after the run');
    expect(describeRunEvent(fixed[allergyLine + 1], file)).toBe('Asked: Allergies (added after the run)');
  });

  it('"Not what I meant" can clear a critical miss the match caused', () => {
    const before = debrief(events);
    expect(before.critical.some((c) => /CPAP/i.test(c))).toBe(true);
    const { events: fixed, origin } = fixLog(events, { [cpapLine]: { removed: true } });
    expect(fixed.some((e) => e.kind === 'directive' && e.check.item === 'cpap')).toBe(false);
    expect(origin[cpapLine]).toBe(cpapLine);
    const after = debrief(fixed);
    expect(after.critical.some((c) => /CPAP/i.test(c))).toBe(false);
    expect(changedTargets(before, after).never_cpap).toBe('fixed after the run');
    expect(describeRunEvent(fixed[cpapLine], file)).toContain('not what I meant, removed after the run');
  });

  it('a medication fixed after the run goes through the Directive check and is marked late', () => {
    const check = base.find((e) => e.kind === 'directive')!;
    if (check.kind !== 'directive') throw new Error();
    const fixed = applyFixes(events, { [allergyLine]: { meant: 'give:salbutamol', check: check.check } });
    expect(fixed[allergyLine + 1]).toMatchObject({ t: 139, kind: 'directive', late: true });
    expect(debrief(fixed).directives.length).toBe(debrief(events).directives.length + 1);
    // without a filled-in check, nothing is added
    expect(applyFixes(events, { [allergyLine]: { meant: 'give:salbutamol' } }).length).toBe(events.length);
  });

  it('carries fixes and tags into the PDF and CSV', () => {
    const fixed = applyFixes(events, { [allergyLine]: { meant: 'ask:allergies' } });
    const d = debrief(fixed);
    const input = { file, variation: null, hints: false, exam: true, events: fixed, debrief: d, tags: changedTargets(debrief(events), d), student: '', date: new Date(2026, 11, 5), appVersion: 'v1.30' };
    const hit = buildReport(input).sections.find((s) => s.title.startsWith('Hit'))!;
    expect(hit.lines.find((l) => l.text.startsWith('Allergies'))?.note).toContain('fixed after the run');
    const csv = buildCsv(input);
    expect(csv).toContain('fixed after the run');
    expect(csv).toContain('Asked: Allergies (added after the run)');
  });
});

describe('Copy for instructor', () => {
  it('reports only the student’s unplaced lines, what they meant, the case number and version', () => {
    const ev: RunEvent[] = [
      said(3, 'blorp the medlist', 'none'),
      said(5, 'check pupils', 'sure', ['assess:pupils']),
      { t: 5, kind: 'assess', id: 'pupils' },
      said(9, "don't give nitro", 'negated'),
      said(12, 'scene safe', 'sure', ['assess:scene']),
      { t: 12, kind: 'assess', id: 'scene' },
    ];
    const r = misReport('9.9.1', 'v1.33', ev, { 0: { meant: 'ask:medications' }, 1: { removed: true } });
    expect(r).toEqual({
      caseId: '9.9.1',
      version: 'v1.33',
      lines: [
        { t: 3, said: 'blorp the medlist', why: 'not understood', meant: 'Ask: Medications' },
        { t: 5, said: 'check pupils', why: 'matched to Check: Pupils, not what I meant', meant: '(not picked)' },
        { t: 9, said: "don't give nitro", why: '"don\'t" line', meant: '(not picked)' },
      ],
    });
    // nothing from the case itself
    const text = JSON.stringify(r);
    expect(text).not.toContain(file.title);
    expect(text).not.toContain(file.dispatch);
  });
});
