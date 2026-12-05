/** Plain-language lines for a run's events, for the debrief timeline. */
import { ACTIONS, ASSESSMENTS, O2_IDS, QUESTIONS } from '../cases/catalog';
import { ITEMS } from '../cases/directives';
import { intentLabel } from './exam/labels';
import { fmtSec } from '../cases/runView';
import type { CaseFile, RunEvent } from '../cases/types';
import type { LogEvent } from '../shared/types';

const VITAL_NAMES = { hr: 'HR', spo2: 'SpO2', sys: 'Systolic BP', rr: 'Resp rate', etco2: 'EtCO2', temp: 'Temp' } as const;

export const PROMPT_LABELS: Record<string, string> = {
  shock_advised: 'Shock advised',
  no_shock: 'No shock advised',
  motion: 'Motion detected, analysis aborted',
  begin_cpr: 'Begin CPR (2:00)',
  analyze: '2:00 up, analyze prompted',
};

export function describeRunEvent(ev: RunEvent, file: CaseFile): string {
  const late = 'late' in ev && ev.late ? ' (added after the run)' : '';
  return describe(ev, file) + late;
}

function describe(ev: RunEvent, file: CaseFile): string {
  switch (ev.kind) {
    case 'do':
      if (ev.value != null && (O2_IDS.includes(ev.id) || ev.id === 'bvm')) return ev.id === 'o2' ? `Oxygen flow ${ev.value} L/min` : `${ACTIONS[ev.id]}${ev.id === 'bvm' ? ' with O2' : ''} at ${ev.value} L/min`;
      return ACTIONS[ev.id] + (ev.value != null ? ` (${ev.value})` : '');
    case 'ask':
      return `Asked: ${QUESTIONS[ev.id]}`;
    case 'assess':
      return `Checked: ${ASSESSMENTS[ev.id]}`;
    case 'measure':
      return `${VITAL_NAMES[ev.vital]} read: ${ev.value}`;
    case 'state':
      return `Patient: ${file.states.find((s) => s.id === ev.id)?.label ?? ev.id}`;
    case 'prompt':
      return `Monitor: ${PROMPT_LABELS[ev.id] ?? ev.id}`;
    case 'directive':
      return `${ITEMS[ev.check.item].label} ${ev.check.give ? 'given' : 'withheld'} (Directive check)`;
    case 'said': {
      const what =
        ev.outcome === 'sure' || ev.outcome === 'chosen' ? ` → ${intentLabel(ev.intents[0])}` : ev.outcome === 'close' ? ' (asked: did you mean…)' : ev.outcome === 'dismissed' ? ' (neither)' : ev.outcome === 'negated' ? ' (not acted on)' : ' (not understood)';
      const fix = [ev.fix?.removed ? 'not what I meant, removed after the run' : '', ev.fix?.meant ? `I meant: ${intentLabel(ev.fix.meant)}, fixed after the run` : ''].filter(Boolean);
      return `You: "${ev.text}"${ev.outcome === 'chosen' ? ' (picked from did you mean)' : ''}${what}${fix.length ? ` [${fix.join('; ')}]` : ''}`;
    }
    case 'arrive':
      return ev.cemcapSec == null ? 'Arrived at the patient (CEMCAP not started)' : `Arrived at the patient (CEMCAP started ${fmtSec(ev.cemcapSec)} before)`;
    case 'end':
      return 'Scenario ended';
  }
}

export const timelineRows = (events: RunEvent[], file: CaseFile) => events.map((e) => ({ time: fmtSec(e.t), text: describeRunEvent(e, file) }));

/**
 * The monitor's own log events that matter to a case, as run events: Analyze and Shock
 * presses, the AED's prompts, and NIBP readings.
 */
export function fromMonitorEvent(e: Pick<LogEvent, 'type' | 'detail'>, t: number): RunEvent | null {
  if (e.type === 'analyze') return { t, kind: 'do', id: 'analyze' };
  if (e.type === 'shock') return { t, kind: 'do', id: 'shock' };
  if (e.type === 'analysis') {
    if (/^Shock advised/.test(e.detail)) return { t, kind: 'prompt', id: 'shock_advised' };
    if (/^No shock/.test(e.detail)) return { t, kind: 'prompt', id: 'no_shock' };
    if (/^Motion/.test(e.detail)) return { t, kind: 'prompt', id: 'motion' };
  }
  if (e.type === 'cpr') {
    if (/^CPR prompted/.test(e.detail)) return { t, kind: 'prompt', id: 'begin_cpr' };
    if (/Analyze prompted/.test(e.detail)) return { t, kind: 'prompt', id: 'analyze' };
  }
  if (e.type === 'nibp') {
    const m = /^NIBP (\d+)\/(\d+)/.exec(e.detail);
    if (m) return { t, kind: 'measure', vital: 'sys', value: Number(m[1]) };
  }
  return null;
}
