import { describe, expect, it } from 'vitest';
import { lpSpo2 } from './common';

describe('LP15-style SpO2 readout', () => {
  it('shows <50 below 50 %, otherwise the number', () => {
    expect(lpSpo2(0)).toBe('<50');
    expect(lpSpo2(49)).toBe('<50');
    expect(lpSpo2(50)).toBe('50');
    expect(lpSpo2(100)).toBe('100');
    expect(lpSpo2(null)).toBe('---');
  });
});
