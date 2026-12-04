import { describe, expect, it } from 'vitest';
import { parseRoute } from './route';

describe('hash routes', () => {
  it('accepts 4-letter codes in any case', () => {
    expect(parseRoute('#/join/abcd')).toEqual({ page: 'join', code: 'ABCD' });
    expect(parseRoute('#/host/WXYZ')).toEqual({ page: 'host', code: 'WXYZ' });
  });
  it('rejects codes that cannot exist instead of hanging', () => {
    expect(parseRoute('#/join/AB.C').page).toBe('badCode');
    expect(parseRoute('#/host/AB$C').page).toBe('badCode');
    expect(parseRoute('#/join/ABCDE').page).toBe('badCode');
    expect(parseRoute('#/join/A%20BC').page).toBe('badCode');
  });
  it('opens solo practice', () => {
    expect(parseRoute('#/solo')).toEqual({ page: 'solo' });
  });
  it('falls back to the landing page', () => {
    expect(parseRoute('')).toEqual({ page: 'landing' });
    expect(parseRoute('#/whatever')).toEqual({ page: 'landing' });
  });
});
