import { describe, expect, it } from 'vitest';
import { forgetRoom, loadMyRooms, rememberRoom, staleRooms, MY_ROOM_MAX_AGE_MS } from './myRooms';

const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('rooms this device created', () => {
  it('remembers and forgets rooms', () => {
    const s = memStore();
    rememberRoom('ABCD', 1, s);
    rememberRoom('WXYZ', 2, s);
    rememberRoom('ABCD', 3, s);
    expect(loadMyRooms(s)).toEqual([{ code: 'WXYZ', createdAt: 2 }, { code: 'ABCD', createdAt: 3 }]);
    forgetRoom('WXYZ', s);
    expect(loadMyRooms(s).map((r) => r.code)).toEqual(['ABCD']);
  });
  it('only rooms older than a day are stale', () => {
    const now = 10 * MY_ROOM_MAX_AGE_MS;
    const list = [{ code: 'OLDR', createdAt: now - MY_ROOM_MAX_AGE_MS - 1 }, { code: 'TODY', createdAt: now - 60_000 }];
    expect(staleRooms(list, now).map((r) => r.code)).toEqual(['OLDR']);
  });
});
