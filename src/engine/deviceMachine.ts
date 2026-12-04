import { ANALYSIS_MS, chargeTimeMs, type AnalysisResult } from './analysis';
import type { EventType } from '../shared/types';

/**
 * The learner device's defibrillator state machine.
 *
 *   idle → analyzing → shockAdvised → charging → charged → shocked / disarmed → idle
 *
 * AED mode follows the real rescue cycle:
 *   pads on → "press Analyze" → analyzing → (shock advised → auto-charge → push shock) or (no shock advised)
 *           → cpr (2-minute countdown) → "stop CPR, press Analyze" → analyzing again → …
 * The device never analyzes on its own: the learner presses Analyze each time.
 *
 * Pure: `reduce(state, event, ctx)` returns the next state plus a list of side effects
 * (speech, tones, log entries, timers, shock delivery) that the `useDevice` hook performs.
 */

export type Phase = 'idle' | 'analyzing' | 'shockAdvised' | 'noShockAdvised' | 'charging' | 'charged' | 'shocked' | 'disarmed' | 'cpr';
export type DeviceMode = 'aed' | 'manual';

export interface DeviceState {
  phase: Phase;
  phaseSince: number;
  mode: DeviceMode;
  /** Selected energy in joules. */
  energy: number;
  /** Energy the capacitor is charging / charged to. */
  chargedEnergy: number | null;
  padsAttached: boolean;
  shockCount: number;
  /** Prompt shown in the device's message bar. */
  message: string;
  lastResult: AnalysisResult | null;
  /** Server time the current 2-minute CPR period ends (phase 'cpr'). */
  cprUntil: number | null;
  /** The device is prompting the learner to press Analyze (pads just applied, or CPR period over). */
  awaitingAnalyze: boolean;
}

export type DeviceEvent =
  | { type: 'PADS'; attached: boolean }
  | { type: 'SET_MODE'; mode: DeviceMode }
  | { type: 'SET_ENERGY'; joules: number }
  | { type: 'ANALYZE' }
  /** Ask the learner to press Analyze (pads applied in AED mode); `repeat` re-voices a standing prompt. */
  | { type: 'PROMPT_ANALYZE'; repeat?: boolean }
  | { type: 'CPR_DONE' }
  | { type: 'ANALYSIS_ELAPSED' }
  | { type: 'CHARGE' }
  | { type: 'CHARGE_DONE' }
  | { type: 'SHOCK' }
  | { type: 'DISARM'; reason?: 'user' | 'timeout' }
  | { type: 'RESET' };

export type Tone = 'charging' | 'charged' | 'shock' | 'stop' | 'error';

export type Effect =
  | { kind: 'speak'; text: string }
  | { kind: 'tone'; tone: Tone }
  | { kind: 'log'; type: EventType; detail: string; energy?: number }
  | { kind: 'timer'; event: DeviceEvent; ms: number }
  | { kind: 'deliverShock'; energy: number };

export interface ReduceContext {
  now: number;
  /** Called when analysis finishes; reads the current rhythm / override / artifact. */
  analyze: () => AnalysisResult;
}

export interface ReduceResult {
  state: DeviceState;
  effects: Effect[];
}

export const MIN_ENERGY = 1;
export const MAX_ENERGY = 360;
export const CHARGED_TIMEOUT_MS = 60_000;
export const SHOCKED_HOLD_MS = 3000;
export const DISARMED_HOLD_MS = 2000;
export const NO_SHOCK_HOLD_MS = 6000;
/** CPR period between analyses, as on real AEDs. */
export const CPR_MS = 120_000;
/** How often an unanswered "press Analyze" prompt is spoken again. */
export const ANALYZE_REPROMPT_MS = 15_000;

export function initialDeviceState(now: number, energy = 200, mode: DeviceMode = 'manual'): DeviceState {
  return {
    phase: 'idle',
    phaseSince: now,
    mode,
    energy,
    chargedEnergy: null,
    padsAttached: false,
    shockCount: 0,
    message: '',
    lastResult: null,
    cprUntil: null,
    awaitingAnalyze: false,
  };
}

const clampEnergy = (j: number) => Math.round(Math.min(MAX_ENERGY, Math.max(MIN_ENERGY, j)));

function to(state: DeviceState, phase: Phase, now: number, patch: Partial<DeviceState> = {}): DeviceState {
  const moved = phase !== state.phase;
  // a standing "press Analyze" prompt ends when the device moves on
  const awaitingAnalyze = moved ? false : state.awaitingAnalyze;
  return { ...state, awaitingAnalyze, ...patch, phase, phaseSince: moved ? now : state.phaseSince };
}

function startCharging(state: DeviceState, now: number, message: string, speak?: string): ReduceResult {
  const energy = state.energy;
  const effects: Effect[] = [
    { kind: 'tone', tone: 'charging' },
    { kind: 'log', type: 'charge', detail: `Charging to ${energy} J`, energy },
    { kind: 'timer', event: { type: 'CHARGE_DONE' }, ms: chargeTimeMs(energy) },
  ];
  if (speak) effects.unshift({ kind: 'speak', text: speak });
  return { state: to(state, 'charging', now, { chargedEnergy: energy, message, cprUntil: null }), effects };
}

function disarm(state: DeviceState, now: number, reason: string): ReduceResult {
  return {
    state: to(state, 'disarmed', now, { chargedEnergy: null, message: reason.toUpperCase() }),
    effects: [
      { kind: 'tone', tone: 'stop' },
      { kind: 'log', type: 'disarm', detail: reason },
      { kind: 'timer', event: { type: 'RESET' }, ms: DISARMED_HOLD_MS },
    ],
  };
}

function needPads(state: DeviceState): ReduceResult {
  return {
    state: { ...state, message: 'CONNECT ELECTRODES' },
    effects: [
      { kind: 'tone', tone: 'error' },
      { kind: 'speak', text: 'Connect electrodes.' },
    ],
  };
}

const none = (state: DeviceState): ReduceResult => ({ state, effects: [] });

/** Prompt the learner to press Analyze, and keep repeating the voice prompt until they do. */
function promptAnalyze(state: DeviceState, now: number, message: string, speak: string, extra: Effect[] = []): ReduceResult {
  return {
    state: to(state, 'idle', now, { message, cprUntil: null, chargedEnergy: null, awaitingAnalyze: true }),
    effects: [
      ...extra,
      { kind: 'speak', text: speak },
      { kind: 'timer', event: { type: 'PROMPT_ANALYZE', repeat: true }, ms: ANALYZE_REPROMPT_MS },
    ],
  };
}

/** Start (or restart) the 2-minute CPR period. When it ends the device prompts for Analyze. */
function startCpr(state: DeviceState, now: number, message: string, speak: string, extra: Effect[] = []): ReduceResult {
  return {
    state: to(state, 'cpr', now, { message, cprUntil: now + CPR_MS, chargedEnergy: null }),
    effects: [
      ...extra,
      { kind: 'speak', text: speak },
      { kind: 'log', type: 'cpr', detail: 'CPR prompted - 2:00 timer started' },
      { kind: 'timer', event: { type: 'CPR_DONE' }, ms: CPR_MS },
    ],
  };
}

export function reduce(state: DeviceState, event: DeviceEvent, ctx: ReduceContext): ReduceResult {
  const { now } = ctx;
  const p = state.phase;

  switch (event.type) {
    case 'PADS': {
      if (event.attached === state.padsAttached) return none(state);
      // Pads are set by the instructor (Procedures completed), who logs the change.
      const next = { ...state, padsAttached: event.attached, message: event.attached ? '' : 'CONNECT ELECTRODES', awaitingAnalyze: false };
      if (!event.attached && (p === 'charging' || p === 'charged')) return disarm(next, now, 'Pads removed - disarmed');
      if (!event.attached && p === 'analyzing') {
        return { state: to(next, 'idle', now), effects: [{ kind: 'speak', text: 'Connect electrodes.' }] };
      }
      return none(next);
    }

    case 'SET_MODE': {
      if (event.mode === state.mode) return none(state);
      const logged: Effect = { kind: 'log', type: 'mode', detail: `Mode: ${event.mode === 'aed' ? 'AED' : 'Manual'}` };
      const next = { ...state, mode: event.mode };
      if (p === 'charging' || p === 'charged') {
        const r = disarm(next, now, 'Mode changed - disarmed');
        return { state: r.state, effects: [logged, ...r.effects] };
      }
      if (p === 'analyzing' || p === 'cpr') return { state: to(next, 'idle', now, { message: '', cprUntil: null }), effects: [logged] };
      if (state.awaitingAnalyze && event.mode === 'manual') return { state: { ...next, message: '', awaitingAnalyze: false }, effects: [logged] };
      return { state: next, effects: [logged] };
    }

    case 'SET_ENERGY': {
      // An AED sets its own energy; only manual mode lets the user choose.
      if (state.mode === 'aed') return none(state);
      const joules = clampEnergy(event.joules);
      if (joules === state.energy) return none(state);
      const logged: Effect = { kind: 'log', type: 'energy', detail: `Energy selected ${joules} J`, energy: joules };
      const next = { ...state, energy: joules };
      if (p === 'charged') {
        const r = disarm(next, now, 'Energy changed - disarmed');
        return { state: r.state, effects: [logged, ...r.effects] };
      }
      if (p === 'charging') {
        const r = startCharging(next, now, `CHARGING TO ${joules} J`);
        return { state: r.state, effects: [logged, ...r.effects] };
      }
      return { state: next, effects: [logged] };
    }

    case 'ANALYZE': {
      if (p === 'analyzing' || p === 'charging') return none(state);
      if (!state.padsAttached) return needPads(state);
      const effects: Effect[] = [];
      if (state.mode !== 'aed') effects.push({ kind: 'log', type: 'mode', detail: 'Mode: AED' });
      if (p === 'charged') effects.push({ kind: 'tone', tone: 'stop' }, { kind: 'log', type: 'disarm', detail: 'Disarmed for analysis' });
      effects.push(
        { kind: 'speak', text: 'Analyzing now. Stand clear.' },
        { kind: 'log', type: 'analyze', detail: 'Analyze pressed' },
        { kind: 'timer', event: { type: 'ANALYSIS_ELAPSED' }, ms: ANALYSIS_MS },
      );
      return {
        state: to(state, 'analyzing', now, { mode: 'aed', chargedEnergy: null, message: 'ANALYZING NOW - STAND CLEAR', lastResult: null, cprUntil: null }),
        effects,
      };
    }

    case 'ANALYSIS_ELAPSED': {
      if (p !== 'analyzing') return none(state);
      const result = ctx.analyze();
      if (result === 'motion') {
        return {
          state: to(state, 'idle', now, { message: 'MOTION DETECTED - STOP MOTION', lastResult: result }),
          effects: [
            { kind: 'speak', text: 'Motion detected. Stop motion.' },
            { kind: 'log', type: 'analysis', detail: 'Motion detected - analysis aborted' },
          ],
        };
      }
      if (result === 'noShock' && state.mode === 'aed') {
        return startCpr(
          { ...state, lastResult: result },
          now,
          'NO SHOCK ADVISED - BEGIN CPR',
          'No shock advised. Start C P R.',
          [{ kind: 'log', type: 'analysis', detail: 'No shock advised' }],
        );
      }
      if (result === 'noShock') {
        return {
          state: to(state, 'noShockAdvised', now, { message: 'NO SHOCK ADVISED', lastResult: result }),
          effects: [
            { kind: 'speak', text: 'No shock advised. If needed, begin C P R.' },
            { kind: 'log', type: 'analysis', detail: 'No shock advised' },
            { kind: 'timer', event: { type: 'RESET' }, ms: NO_SHOCK_HOLD_MS },
          ],
        };
      }
      const advised = to(state, 'shockAdvised', now, { message: 'SHOCK ADVISED', lastResult: result });
      const logged: Effect = { kind: 'log', type: 'analysis', detail: 'Shock advised' };
      if (state.mode === 'aed') {
        const r = startCharging(advised, now, `SHOCK ADVISED - CHARGING ${advised.energy} J`, 'Shock advised. Charging.');
        return { state: r.state, effects: [logged, ...r.effects] };
      }
      return { state: advised, effects: [logged, { kind: 'speak', text: 'Shock advised.' }] };
    }

    case 'CHARGE': {
      // In AED mode the device only charges itself after a "shock advised" analysis.
      if (state.mode === 'aed') return none(state);
      if (p === 'analyzing' || p === 'charging') return none(state);
      if (!state.padsAttached) return needPads(state);
      return startCharging(state, now, `CHARGING TO ${state.energy} J`);
    }

    case 'CHARGE_DONE': {
      if (p !== 'charging') return none(state);
      const energy = state.chargedEnergy ?? state.energy;
      const aed = state.mode === 'aed';
      const effects: Effect[] = [
        { kind: 'tone', tone: 'charged' },
        { kind: 'log', type: 'charged', detail: `Charged ${energy} J`, energy },
        { kind: 'timer', event: { type: 'DISARM', reason: 'timeout' }, ms: CHARGED_TIMEOUT_MS },
      ];
      if (aed) effects.unshift({ kind: 'speak', text: 'Stand clear. Push shock button.' });
      return {
        state: to(state, 'charged', now, {
          message: aed ? 'STAND CLEAR - PUSH SHOCK' : `${energy} J CHARGED - PRESS SHOCK`,
        }),
        effects,
      };
    }

    case 'SHOCK': {
      if (p !== 'charged' || !state.padsAttached) return none(state);
      const energy = state.chargedEnergy ?? state.energy;
      const count = state.shockCount + 1;
      if (state.mode === 'aed') {
        return startCpr({ ...state, shockCount: count }, now, `SHOCK ${count} DELIVERED - BEGIN CPR`, 'Shock delivered. Start C P R.', [
          { kind: 'tone', tone: 'shock' },
          { kind: 'deliverShock', energy },
          { kind: 'log', type: 'shock', detail: `Shock ${count} delivered at ${energy} J`, energy },
        ]);
      }
      return {
        state: to(state, 'shocked', now, { shockCount: count, chargedEnergy: null, message: `SHOCK ${count} DELIVERED - ${energy} J` }),
        effects: [
          { kind: 'tone', tone: 'shock' },
          { kind: 'deliverShock', energy },
          { kind: 'log', type: 'shock', detail: `Shock ${count} delivered at ${energy} J`, energy },
          { kind: 'speak', text: 'Shock delivered.' },
          { kind: 'timer', event: { type: 'RESET' }, ms: SHOCKED_HOLD_MS },
        ],
      };
    }

    case 'DISARM': {
      if (p !== 'charging' && p !== 'charged' && p !== 'shockAdvised') return none(state);
      if (p === 'shockAdvised') return { state: to(state, 'idle', now, { message: '' }), effects: [] };
      return disarm(state, now, event.reason === 'timeout' ? 'Auto-disarmed after 60 s' : 'Disarmed by user');
    }

    case 'PROMPT_ANALYZE': {
      if (!state.padsAttached || state.mode !== 'aed') return none(state);
      if (event.repeat) {
        // re-voice only while the prompt is still standing
        if (!state.awaitingAnalyze || p !== 'idle') return none(state);
        return promptAnalyze(state, now, state.message, state.message.startsWith('STOP CPR') ? 'Stop C P R. Press analyze.' : 'Press analyze.');
      }
      if (p !== 'idle') return none(state);
      return promptAnalyze(state, now, 'PRESS ANALYZE', 'Press analyze.');
    }

    case 'CPR_DONE': {
      if (p !== 'cpr') return none(state);
      if (!state.padsAttached) return { ...needPads(to(state, 'idle', now, { cprUntil: null })) };
      return promptAnalyze(state, now, 'STOP CPR - PRESS ANALYZE', 'Stop C P R. Press analyze.', [
        { kind: 'log', type: 'cpr', detail: '2:00 CPR complete - Analyze prompted' },
      ]);
    }

    case 'RESET': {
      if (p === 'shocked' || p === 'disarmed' || p === 'noShockAdvised') {
        return { state: to(state, 'idle', now, { message: '' }), effects: [] };
      }
      return none(state);
    }
  }
}

/** True when the Shock button should flash / be enabled. */
export const shockReady = (s: DeviceState) => s.phase === 'charged';
/** True when the Analyze button should flash: the device is waiting for the learner to press it. */
export const analyzePrompted = (s: DeviceState) => s.phase === 'idle' && s.awaitingAnalyze;
