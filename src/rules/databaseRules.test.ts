/// <reference types="node" />
/**
 * The database rules, checked against Firebase's database emulator. Run with:
 *   npm run test:rules
 * which starts the emulator (it needs the Firebase CLI and Java), loads database.rules.json and
 * runs this file. Under plain `npm test` there is no emulator, so this is skipped.
 *
 * Requests go through the emulator's REST API, acting as made-up users; "owner" stands for the
 * admin login that uploads cases.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
const project = process.env.GCLOUD_PROJECT || 'demo-par2monitor';
const ns = `${project}-default-rtdb`;

interface User {
  uid: string;
  email?: string;
  email_verified?: boolean;
  provider?: string;
}

/** The `auth` the rules see for this user, as Firebase builds it from a real sign-in. */
function authFor(u: User | null): unknown {
  if (!u) return null;
  const provider = u.provider ?? (u.email ? 'password' : 'anonymous');
  return {
    uid: u.uid,
    provider,
    token: {
      sub: u.uid,
      ...(u.email !== undefined ? { email: u.email, email_verified: u.email_verified ?? false } : {}),
      firebase: { sign_in_provider: provider, identities: {} },
    },
  };
}

/**
 * One REST request. "owner" is the admin (like `firebase database:set`); anyone else is the
 * emulator's admin acting as that user (auth_variable_override), so the rules apply to them.
 */
async function call(method: string, path: string, who: User | 'owner' | null, body?: unknown): Promise<number> {
  const q = new URLSearchParams({ ns });
  if (who !== 'owner') q.set('auth_variable_override', JSON.stringify(authFor(who)));
  const res = await fetch(`http://${host}/${path}.json?${q}`, {
    method,
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await res.text();
  if (process.env.RULES_DEBUG) console.log(method, path, typeof who === 'object' && who ? (who.email ?? who.uid) : who, res.status, t.slice(0, 80));
  return res.status;
}
const read = async (path: string, who: User | null) => (await call('GET', path, who)) === 200;
const write = async (path: string, who: User | null, body: unknown, method = 'PUT') => (await call(method, path, who, body)) === 200;

const FAN = 'schools/fanshaweonline,ca/cases';
const OTHER = 'schools/otherschool,ca/cases';
const student: User = { uid: 'stu1', email: 'student@fanshaweonline.ca', email_verified: true, provider: 'password' };
const anon: User = { uid: 'anon1' };
const anon2: User = { uid: 'anon2' };

describe.skipIf(!host)('database rules (emulator)', () => {
  beforeAll(async () => {
    await call('PUT', '', 'owner', {
      schools: {
        'fanshaweonline,ca': { cases: { '1-2-2': { id: '1.2.2', title: 'Test case' } } },
        'otherschool,ca': { cases: { '1-1-1': { id: '1.1.1' } } },
      },
      courses: { FAN_Y1: { cases: { '1-2-2': { id: '1.2.2' } } } },
    });
  });
  afterAll(async () => {
    await call('DELETE', '', 'owner');
  });

  describe('school cases', () => {
    it('a verified school email can read its school', async () => {
      expect(await read(FAN, student)).toBe(true);
      expect(await read(`${FAN}/1-2-2`, student)).toBe(true);
    });
    it('the email is matched in any case', async () => {
      expect(await read(FAN, { uid: 'u', email: 'Student@FanshaweOnline.CA', email_verified: true })).toBe(true);
    });
    it('an unverified school email cannot', async () => {
      expect(await read(FAN, { ...student, email_verified: false })).toBe(false);
    });
    it('other emails and look-alikes cannot', async () => {
      for (const email of ['someone@gmail.com', 'x@evilfanshaweonline.ca', 'x@mail.fanshaweonline.ca', 'x@fanshaweonline.ca.evil.com', 'fanshaweonline.ca'])
        expect(await read(FAN, { uid: 'u', email, email_verified: true }), email).toBe(false);
    });
    it('anonymous devices and signed-out visitors cannot', async () => {
      expect(await read(FAN, anon)).toBe(false);
      expect(await read(FAN, null)).toBe(false);
    });
    it("a school's students cannot read another school", async () => {
      expect(await read(OTHER, student)).toBe(false);
    });
    it('nobody can list the schools or read the top', async () => {
      expect(await read('schools', student)).toBe(false);
      expect(await read('schools/fanshaweonline,ca', student)).toBe(false);
      expect(await read('', student)).toBe(false);
    });
    it('nobody can write cases from the app', async () => {
      expect(await write(`${FAN}/9-9-9`, student, { id: '9.9.9' })).toBe(false);
      expect(await write(FAN, student, null)).toBe(false);
    });
    it('the old course code path is closed', async () => {
      expect(await read('courses/FAN_Y1/cases', student)).toBe(false);
      expect(await read('courses/FAN_Y1/cases', anon)).toBe(false);
    });
  });

  describe('rooms still work for anonymous devices', () => {
    const meta = (uid: string) => ({ hostUid: uid, createdAt: 1, title: 'Training session' });
    it('a host creates a room and writes the scenario; a learner can read but not take over', async () => {
      expect(await write('rooms/ABCD/meta', anon, meta(anon.uid))).toBe(true);
      expect(await write('rooms/ABCD/scenario', anon, { rhythm: 'nsr' })).toBe(true);
      expect(await read('rooms/ABCD/scenario', anon2)).toBe(true);
      expect(await write('rooms/ABCD/scenario', anon2, { rhythm: 'vf' })).toBe(false);
      expect(await write('rooms/ABCD/meta', anon2, meta(anon2.uid))).toBe(false);
    });
    it('a learner joins and logs an event in their own name only', async () => {
      expect(await write(`rooms/ABCD/members/${anon2.uid}`, anon2, { name: 'Learner 1', joinedAt: 1, online: true, lastSeen: 1 })).toBe(true);
      expect(await write('rooms/ABCD/members/someoneElse', anon2, { name: 'x' })).toBe(false);
      expect(await write('rooms/ABCD/events', anon2, { at: 1, uid: anon2.uid, type: 'analyze' }, 'POST')).toBe(true);
      expect(await write('rooms/ABCD/events', anon2, { at: 1, uid: 'someoneElse', type: 'analyze' }, 'POST')).toBe(false);
    });
    it('a school sign-in does not let a device into rooms it does not host', async () => {
      expect(await write('rooms/ABCD/scenario', student, { rhythm: 'vf' })).toBe(false);
    });
    it('only the host ends the room', async () => {
      expect(await write('rooms/ABCD', anon2, null)).toBe(false);
      expect(await call('DELETE', 'rooms/ABCD', anon)).toBe(200);
    });
  });
});
