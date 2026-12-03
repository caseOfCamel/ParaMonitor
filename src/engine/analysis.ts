import { rhythmInfo } from '../shared/rhythms';
import type { Artifact, RhythmId, ShockDecision } from '../shared/types';

export type AnalysisResult = 'shock' | 'noShock' | 'motion';

/**
 * The result of an Analyze.
 * - CPR / motion artifact during analysis aborts with "motion detected".
 * - 'random' (the default) is a coin flip, so learners cannot predict the advisory.
 * - 'shock' / 'noShock' are the instructor's pick for the next analysis.
 */
export function analyzeDecision(decision: ShockDecision = 'random', artifact: Artifact = 'none', rand: () => number = Math.random): AnalysisResult {
  if (artifact !== 'none') return 'motion';
  if (decision === 'shock') return 'shock';
  if (decision === 'noShock') return 'noShock';
  return rand() < 0.5 ? 'shock' : 'noShock';
}

/**
 * What a real AED algorithm would advise for a rhythm (VF, pulseless VT and VT with a pulse
 * are shockable). Not used for the advisory right now; kept for a future "follow rhythm" option.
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
