import { rhythmInfo } from '../shared/rhythms';
import type { AnalysisOverride, Artifact, RhythmId } from '../shared/types';

export type AnalysisResult = 'shock' | 'noShock' | 'motion';

/**
 * What an AED analysis algorithm reports for a rhythm.
 * - VF and pulseless VT are shockable.
 * - VT *with* a pulse is also reported shockable: the algorithm cannot feel a pulse.
 *   (Teaching point: only analyse a pulseless patient.)
 * - CPR / motion artifact during analysis aborts with "motion detected".
 * - The Host override wins over everything except motion.
 */
export function analyzeRhythm(rhythm: RhythmId, override: AnalysisOverride = 'auto', artifact: Artifact = 'none'): AnalysisResult {
  if (artifact !== 'none') return 'motion';
  if (override === 'shock') return 'shock';
  if (override === 'noShock') return 'noShock';
  return rhythmInfo(rhythm).shockable ? 'shock' : 'noShock';
}

export const ANALYSIS_MS = 7000;

/** Biphasic charge time grows with energy: ~3 s at low energy to ~8 s at 360 J. */
export function chargeTimeMs(joules: number): number {
  const j = Math.min(360, Math.max(1, joules));
  return Math.round(3000 + (j / 360) * 5000);
}
