import { describe, expect, it } from 'vitest';
import { parseLocation, parseRoute } from './route';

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
  it('opens school sign-in, remembering where it came from', () => {
    expect(parseRoute('#/signin')).toEqual({ page: 'signin', from: null });
    expect(parseRoute('#/signin/solo')).toEqual({ page: 'signin', from: 'solo' });
    expect(parseRoute('#/signin/host')).toEqual({ page: 'signin', from: 'host' });
    expect(parseRoute('#/signin/elsewhere')).toEqual({ page: 'signin', from: null });
  });
  it('opens the finish page from the email link path, whatever the # says', () => {
    expect(parseLocation('/signin/finish', '')).toEqual({ page: 'finish' });
    expect(parseLocation('/signin/finish/', '#/solo')).toEqual({ page: 'finish' });
    expect(parseLocation('/', '#/solo')).toEqual({ page: 'solo' });
    expect(parseLocation('/signin', '')).toEqual({ page: 'landing' });
  });
});
