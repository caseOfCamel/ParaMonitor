import { describe, expect, it } from 'vitest';
import { looksLikeEmail, schoolForEmail, schoolKey, whichEmailsWork, type School } from './schools';
import { clearPending, loadPending, resendWaitSec, savePending, signInError } from './signinFlow';

const fanshawe: School = { domain: 'fanshaweonline.ca', name: 'Fanshawe College' };

describe('school emails', () => {
  it('accepts the school domain, any case, with spaces around', () => {
    expect(schoolForEmail('student@fanshaweonline.ca')).toEqual(fanshawe);
    expect(schoolForEmail('  J.Smith5@FanshaweOnline.CA ')).toEqual(fanshawe);
  });

  it('refuses other domains and look-alikes', () => {
    for (const e of [
      'student@gmail.com',
      'student@fanshawec.ca',
      'student@evilfanshaweonline.ca',
      'student@mail.fanshaweonline.ca',
      'student@fanshaweonline.ca.evil.com',
      'student@fanshaweonline.ca@gmail.com',
      'fanshaweonline.ca',
      '@fanshaweonline.ca',
      'stu dent@fanshaweonline.ca',
      '',
    ])
      expect(schoolForEmail(e), e).toBeNull();
  });

  it('checks the email shape', () => {
    expect(looksLikeEmail('a@b.ca')).toBe(true);
    expect(looksLikeEmail('a@b')).toBe(false);
    expect(looksLikeEmail('a b@c.ca')).toBe(false);
  });

  it('makes a database key with commas for dots', () => {
    expect(schoolKey(fanshawe)).toBe('fanshaweonline,ca');
  });

  it('says which emails work', () => {
    expect(whichEmailsWork()).toBe('Use your Fanshawe College email (ending @fanshaweonline.ca).');
    expect(whichEmailsWork([fanshawe, { domain: 'x.ca', name: 'X' }])).toBe('Use your Fanshawe College email (ending @fanshaweonline.ca) or X email (ending @x.ca).');
  });
});

describe('sign-in flow', () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };

  it('remembers the email and where to go back to', () => {
    const s = mem();
    expect(loadPending(s)).toBeNull();
    savePending({ email: 'a@fanshaweonline.ca', returnTo: 'solo', sentAt: 5 }, s);
    expect(loadPending(s)).toEqual({ email: 'a@fanshaweonline.ca', returnTo: 'solo', sentAt: 5 });
    clearPending(s);
    expect(loadPending(s)).toBeNull();
  });

  it('ignores junk in storage', () => {
    const s = mem();
    s.setItem('paramonitor:signin:pending', '{not json');
    expect(loadPending(s)).toBeNull();
  });

  it('waits a minute between links', () => {
    expect(resendWaitSec(0, 0)).toBe(60);
    expect(resendWaitSec(0, 59_001)).toBe(1);
    expect(resendWaitSec(0, 60_000)).toBe(0);
  });

  it('explains errors in plain words', () => {
    expect(signInError({ code: 'auth/invalid-action-code' }, 'finish')).toMatch(/expired or was already used/);
    expect(signInError({ code: 'auth/invalid-email' }, 'finish')).toMatch(/doesn't match/);
    expect(signInError({ code: 'auth/invalid-email' }, 'send')).toMatch(/isn't a valid email/);
    expect(signInError({ code: 'auth/quota-exceeded' }, 'send')).toMatch(/Too many/);
    expect(signInError(new Error('boom'), 'send')).toBe('Something went wrong: boom');
  });
});
