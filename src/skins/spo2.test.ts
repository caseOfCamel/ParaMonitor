import { describe, expect, it } from 'vitest';
import { lpMessage, lpSpo2 } from './common';

describe('LP15-style SpO2 readout', () => {
  it('shows <50 below 50 %, otherwise the number', () => {
    expect(lpSpo2(0)).toBe('<50');
    expect(lpSpo2(49)).toBe('<50');
    expect(lpSpo2(50)).toBe('50');
    expect(lpSpo2(100)).toBe('100');
    expect(lpSpo2(null)).toBe('---');
  });
});

describe('LP15-style message area', () => {
  it('always shows the AED prompt, even while alarms are silenced', () => {
    expect(lpMessage('PRESS ANALYZE', false)).toBe('PRESS ANALYZE');
    expect(lpMessage('STAND CLEAR - PUSH SHOCK', true)).toBe('STAND CLEAR - PUSH SHOCK');
  });
  it('shows ALARMS SILENCED only when there is no prompt', () => {
    expect(lpMessage('', true)).toBe('ALARMS SILENCED');
    expect(lpMessage('', false)).toBe('');
  });
});
