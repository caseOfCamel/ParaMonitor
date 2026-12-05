import { rhythmInfo } from '../shared/rhythms';
import type { Artifact, RhythmId, ShockDecision } from '../shared/types';

export type AnalysisResult = 'shock' | 'noShock' | 'motion';

/**
 * The result of an Analyze.
 * - CPR / motion artifact during analysis aborts with "motion detected".
 * - 'random' (the default) is a coin flip, so learners cannot predict the advisory.
 * - 'shock' / 'noShock' are the instructor's pick for the next analysis.
 * - 'follow' advises what a real AED would for the rhythm on screen.
 */
export function analyzeDecision(decision: ShockDecision = 'random', artifact: Artifact = 'none', rand: () => number = Math.random, rhythm?: RhythmId): AnalysisResult {
  if (artifact !== 'none') return 'motion';
  if (decision === 'shock') return 'shock';
  if (decision === 'noShock') return 'noShock';
  if (decision === 'follow' && rhythm) return rhythmAdvisory(rhythm);
  return rand() < 0.5 ? 'shock' : 'noShock';
}

/**
 * What a real AED algorithm would advise for a rhythm (VF, pulseless VT and VT with a pulse
 * are shockable). Used when the shock setting is 'follow' (lab scenarios).
 */
export function rhythmAdvisory(rhythm: RhythmId): AnalysisResult {
  return rhythmInfo(rhythm).shockable ? 'shock' : 'noShock';
}

export const ANALYSIS_MS = 7000;

/** Biphasic charge time grows with energy: ~3 s at low energy to ~8 s at 360 J. */
export function chargeTimeMs(joules: number): number {
  const j = Math.min(360, Math.max(1, joules));
  return Math.round(3000 + (j / 360) * 5000);
}
