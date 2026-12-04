import { useEffect, useRef } from 'react';
import { timeUpDue } from '../shared/scenario';
import type { Scenario } from '../shared/types';
import type { DeviceAudio } from './audio';

/**
 * Sounds the alarm and "Time's up" once when the scenario clock reaches 12:00.
 * Used on the instructor panel and on every learner device; Restart re-arms it.
 */
export function useTimeUp(scenario: Scenario | null, now: number, audio: DeviceAudio, onTimeUp?: () => void) {
  const soundedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!scenario || !timeUpDue(scenario, now, soundedFor.current)) return;
    soundedFor.current = scenario.resetAt;
    audio.timeUp();
    onTimeUp?.();
  }, [scenario, now, audio, onTimeUp]);
}
