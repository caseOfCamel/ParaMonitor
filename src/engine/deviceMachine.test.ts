import { describe, expect, it } from 'vitest';
import { ANALYZE_REPROMPT_MS, CPR_MS, analyzePrompted, initialDeviceState, reduce, type DeviceEvent, type DeviceState, type Effect } from './deviceMachine';
import type { AnalysisResult } from './analysis';

function run(state: DeviceState, events: DeviceEvent[], result: AnalysisResult = 'shock') {
  let s = state;
  const effects: Effect[] = [];
  let t = 1000;
  for (const e of events) {
    t += 100;
    const r = reduce(s, e, { now: t, analyze: () => result });
    s = r.state;
    effects.push(...r.effects);
  }
  return { s, effects };
}

const withPads = (mode: 'aed' | 'manual' = 'manual') => ({ ...initialDeviceState(0, 200, mode), padsAttached: true });
const logs = (effects: Effect[]) => effects.filter((e) => e.kind === 'log').map((e) => (e as { type: string }).type);

describe('device state machine', () => {
  it('starts idle', () => {
    expect(initialDeviceState(0).phase).toBe('idle');
  });

  it('refuses analyze, charge and shock without pads', () => {
    const s0 = initialDeviceState(0);
    const a = reduce(s0, { type: 'ANALYZE' }, { now: 1, analyze: () => 'shock' });
    expect(a.state.phase).toBe('idle');
    expect(a.state.message).toBe('CONNECT ELECTRODES');
    const c = reduce(s0, { type: 'CHARGE' }, { now: 1, analyze: () => 'shock' });
    expect(c.state.phase).toBe('idle');
    const sh = reduce(s0, { type: 'SHOCK' }, { now: 1, analyze: () => 'shock' });
    expect(sh.state.phase).toBe('idle');
  });

  it('runs the full manual flow: idle → analyzing → shockAdvised → charging → charged → shocked → idle', () => {
    const { s, effects } = run(withPads('manual'), [
      { type: 'ANALYZE' },
      { type: 'SET_MODE', mode: 'manual' },
    ]);
    // switching mode while analyzing aborts analysis
    expect(s.phase).toBe('idle');
    expect(logs(effects)).toContain('analyze');

    const flow = run(withPads('manual'), [{ type: 'ANALYZE' }]);
    expect(flow.s.phase).toBe('analyzing');
    // analyze puts the device in AED mode (as an LP15 does)
    expect(flow.s.mode).toBe('aed');
    const timer = flow.effects.find((e) => e.kind === 'timer');
    expect(timer && timer.kind === 'timer' && timer.event.type).toBe('ANALYSIS_ELAPSED');
  });

  it('AED mode auto-charges when a shock is advised', () => {
    const { s, effects } = run(withPads('aed'), [{ type: 'ANALYZE' }, { type: 'ANALYSIS_ELAPSED' }], 'shock');
    expect(s.phase).toBe('charging');
    expect(s.lastResult).toBe('shock');
    expect(logs(effects)).toEqual(['analyze', 'analysis', 'charge']);
  });

  it('manual-mode shock advised waits for Charge', () => {
    const base = { ...withPads('manual') };
    // simulate an advisory without the auto-switch to AED
    const r = reduce({ ...base, phase: 'analyzing', mode: 'manual' }, { type: 'ANALYSIS_ELAPSED' }, { now: 5, analyze: () => 'shock' });
    expect(r.state.phase).toBe('shockAdvised');
    const c = reduce(r.state, { type: 'CHARGE' }, { now: 6, analyze: () => 'shock' });
    expect(c.state.phase).toBe('charging');
  });

  it('charges, shocks and counts shocks', () => {
    const { s, effects } = run(withPads(), [
      { type: 'SET_ENERGY', joules: 150 },
      { type: 'CHARGE' },
      { type: 'CHARGE_DONE' },
      { type: 'SHOCK' },
    ]);
    expect(s.phase).toBe('shocked');
    expect(s.shockCount).toBe(1);
    const shock = effects.find((e) => e.kind === 'deliverShock');
    expect(shock).toEqual({ kind: 'deliverShock', energy: 150 });
    const after = run(s, [{ type: 'RESET' }]);
    expect(after.s.phase).toBe('idle');
  });

  it('ignores shock unless charged', () => {
    const { s, effects } = run(withPads(), [{ type: 'CHARGE' }, { type: 'SHOCK' }]);
    expect(s.phase).toBe('charging');
    expect(effects.some((e) => e.kind === 'deliverShock')).toBe(false);
  });

  it('disarms on user request, on timeout, on energy change and on pad removal', () => {
    const charged = run(withPads(), [{ type: 'CHARGE' }, { type: 'CHARGE_DONE' }]).s;
    expect(charged.phase).toBe('charged');
    expect(run(charged, [{ type: 'DISARM' }]).s.phase).toBe('disarmed');
    const t = run(charged, [{ type: 'DISARM', reason: 'timeout' }]);
    expect(t.s.phase).toBe('disarmed');
    expect(t.s.message).toMatch(/60 S/);
    expect(run(charged, [{ type: 'SET_ENERGY', joules: 300 }]).s.phase).toBe('disarmed');
    expect(run(charged, [{ type: 'PADS', attached: false }]).s.phase).toBe('disarmed');
  });

  it('pad changes come from the instructor, so the device does not log them itself', () => {
    const { effects } = run({ ...initialDeviceState(0, 200, 'manual') }, [{ type: 'PADS', attached: true }]);
    expect(effects.filter((e) => e.kind === 'log')).toEqual([]);
  });

  it('charged state schedules a 60 s auto-disarm', () => {
    const { effects } = run(withPads(), [{ type: 'CHARGE' }, { type: 'CHARGE_DONE' }]);
    const timers = effects.filter((e) => e.kind === 'timer');
    expect(timers.at(-1)).toMatchObject({ event: { type: 'DISARM', reason: 'timeout' }, ms: 60_000 });
  });

  it('AED: no shock advised starts a 2-minute CPR period', () => {
    const { s, effects } = run(withPads('aed'), [{ type: 'ANALYZE' }, { type: 'ANALYSIS_ELAPSED' }], 'noShock');
    expect(s.phase).toBe('cpr');
    expect(s.message).toMatch(/NO SHOCK ADVISED - BEGIN CPR/);
    expect(s.cprUntil! - s.phaseSince).toBe(CPR_MS);
    expect(effects.at(-1)).toMatchObject({ kind: 'timer', event: { type: 'CPR_DONE' }, ms: 120_000 });
  });

  it('AED: shock advised auto-charges, prompts shock, then starts CPR', () => {
    const charged = run(withPads('aed'), [{ type: 'ANALYZE' }, { type: 'ANALYSIS_ELAPSED' }, { type: 'CHARGE_DONE' }], 'shock');
    expect(charged.s.phase).toBe('charged');
    expect(charged.s.message).toMatch(/PUSH SHOCK/);
    const { s, effects } = run(charged.s, [{ type: 'SHOCK' }]);
    expect(s.phase).toBe('cpr');
    expect(s.shockCount).toBe(1);
    expect(effects.some((e) => e.kind === 'deliverShock')).toBe(true);
    expect(effects.at(-1)).toMatchObject({ kind: 'timer', event: { type: 'CPR_DONE' } });
  });

  it('AED: when the CPR period ends it prompts to stop CPR and press Analyze, without analyzing', () => {
    const cpr = run(withPads('aed'), [{ type: 'ANALYZE' }, { type: 'ANALYSIS_ELAPSED' }], 'noShock').s;
    const { s, effects } = run(cpr, [{ type: 'CPR_DONE' }]);
    expect(s.phase).toBe('idle');
    expect(s.cprUntil).toBeNull();
    expect(s.message).toBe('STOP CPR - PRESS ANALYZE');
    expect(analyzePrompted(s)).toBe(true);
    expect(effects).toContainEqual({ kind: 'speak', text: 'Stop C P R. Press analyze.' });
    expect(effects).toContainEqual({ kind: 'log', type: 'cpr', detail: '2:00 CPR complete - Analyze prompted' });
    expect(logs(effects)).not.toContain('analyze');
    // pressing Analyze then runs the analysis and clears the prompt
    const a = run(s, [{ type: 'ANALYZE' }]).s;
    expect(a.phase).toBe('analyzing');
    expect(analyzePrompted(a)).toBe(false);
  });

  it('AED: an unanswered Analyze prompt is spoken again until Analyze is pressed', () => {
    const prompted = run(withPads('aed'), [{ type: 'PROMPT_ANALYZE' }]);
    expect(prompted.effects.at(-1)).toMatchObject({ kind: 'timer', event: { type: 'PROMPT_ANALYZE', repeat: true }, ms: ANALYZE_REPROMPT_MS });
    const again = run(prompted.s, [{ type: 'PROMPT_ANALYZE', repeat: true }]);
    expect(again.effects).toContainEqual({ kind: 'speak', text: 'Press analyze.' });
    expect(again.s.message).toBe('PRESS ANALYZE');
    // once analysis has started, a stale re-prompt does nothing
    const analyzing = run(prompted.s, [{ type: 'ANALYZE' }]).s;
    expect(reduce(analyzing, { type: 'PROMPT_ANALYZE', repeat: true }, { now: 9999, analyze: () => 'shock' }).state).toBe(analyzing);
  });

  it('AED: CPR period ending without pads asks for electrodes instead', () => {
    const cpr = run(withPads('aed'), [{ type: 'ANALYZE' }, { type: 'ANALYSIS_ELAPSED' }], 'noShock').s;
    const { s } = run({ ...cpr, padsAttached: false }, [{ type: 'CPR_DONE' }]);
    expect(s.phase).toBe('idle');
    expect(s.message).toBe('CONNECT ELECTRODES');
  });

  it('pressing Analyze during CPR analyzes straight away', () => {
    const cpr = run(withPads('aed'), [{ type: 'ANALYZE' }, { type: 'ANALYSIS_ELAPSED' }], 'noShock').s;
    expect(run(cpr, [{ type: 'ANALYZE' }]).s.phase).toBe('analyzing');
  });

  it('AED: pads applied prompts to press Analyze instead of analyzing', () => {
    const { s, effects } = run(withPads('aed'), [{ type: 'PROMPT_ANALYZE' }]);
    expect(s.phase).toBe('idle');
    expect(s.message).toBe('PRESS ANALYZE');
    expect(analyzePrompted(s)).toBe(true);
    expect(effects).toContainEqual({ kind: 'speak', text: 'Press analyze.' });
    expect(effects.some((e) => e.kind === 'timer' && e.event.type === 'ANALYSIS_ELAPSED')).toBe(false);
  });

  it('no Analyze prompt in manual mode, without pads, or mid-cycle', () => {
    const manual = withPads('manual');
    expect(reduce(manual, { type: 'PROMPT_ANALYZE' }, { now: 1, analyze: () => 'shock' }).state).toBe(manual);
    const noPads = initialDeviceState(0, 200, 'aed');
    expect(reduce(noPads, { type: 'PROMPT_ANALYZE' }, { now: 1, analyze: () => 'shock' }).state).toBe(noPads);
    const cpr = run(withPads('aed'), [{ type: 'ANALYZE' }, { type: 'ANALYSIS_ELAPSED' }], 'noShock').s;
    expect(reduce(cpr, { type: 'PROMPT_ANALYZE' }, { now: 1, analyze: () => 'shock' }).state).toBe(cpr);
  });

  it('removing pads or switching to manual clears the Analyze prompt', () => {
    const prompted = run(withPads('aed'), [{ type: 'PROMPT_ANALYZE' }]).s;
    expect(analyzePrompted(run(prompted, [{ type: 'PADS', attached: false }]).s)).toBe(false);
    const manual = run(prompted, [{ type: 'SET_MODE', mode: 'manual' }]).s;
    expect(analyzePrompted(manual)).toBe(false);
    expect(manual.message).toBe('');
  });

  it('motion during analysis aborts back to idle', () => {
    const { s } = run(withPads('aed'), [{ type: 'ANALYZE' }, { type: 'ANALYSIS_ELAPSED' }], 'motion');
    expect(s.phase).toBe('idle');
    expect(s.message).toMatch(/MOTION/);
  });

  it('changing energy while charging restarts the charge at the new energy', () => {
    const { s } = run(withPads(), [{ type: 'CHARGE' }, { type: 'SET_ENERGY', joules: 300 }, { type: 'CHARGE_DONE' }, { type: 'SHOCK' }]);
    expect(s.phase).toBe('shocked');
    expect(s.message).toContain('300 J');
  });

  it('clamps energy to 1–360 J', () => {
    expect(run(withPads(), [{ type: 'SET_ENERGY', joules: 999 }]).s.energy).toBe(360);
    expect(run(withPads(), [{ type: 'SET_ENERGY', joules: -5 }]).s.energy).toBe(1);
  });

  it('stale timers are ignored', () => {
    const idle = withPads();
    expect(reduce(idle, { type: 'CHARGE_DONE' }, { now: 1, analyze: () => 'shock' }).state).toBe(idle);
    expect(reduce(idle, { type: 'ANALYSIS_ELAPSED' }, { now: 1, analyze: () => 'shock' }).state).toBe(idle);
  });
});

describe('AED mode works like a real AED', () => {
  it('ignores Charge: only a shock-advised analysis charges', () => {
    const r = reduce(withPads('aed'), { type: 'CHARGE' }, { now: 1, analyze: () => 'shock' });
    expect(r.state.phase).toBe('idle');
    expect(r.effects).toEqual([]);
  });
  it('ignores energy select', () => {
    const s = withPads('aed');
    expect(reduce(s, { type: 'SET_ENERGY', joules: 360 }, { now: 1, analyze: () => 'shock' }).state.energy).toBe(s.energy);
  });
});
