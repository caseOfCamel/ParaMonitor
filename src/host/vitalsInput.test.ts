import { describe, expect, it } from 'vitest';
import { clampToField, vitalsValid } from './vitalsInput';

describe('vitals inputs', () => {
  it('clamps typed numbers to the field range and step', () => {
    expect(clampToField(999, 0, 250, 1)).toBe(250);
    expect(clampToField(3, 30, 43, 0.1)).toBe(30);
    expect(clampToField(37.04, 30, 43, 0.1)).toBe(37);
    expect(clampToField(-5, 0, 100, 1)).toBe(0);
  });
  it('needs diastolic below systolic, except no BP at all', () => {
    expect(vitalsValid({ sys: 120, dia: 80 })).toBe(true);
    expect(vitalsValid({ sys: 80, dia: 90 })).toBe(false);
    expect(vitalsValid({ sys: 0, dia: 0 })).toBe(true);
    expect(vitalsValid({ sys: 0, dia: 40 })).toBe(false);
  });
});
