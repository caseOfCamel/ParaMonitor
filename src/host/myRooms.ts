import type { SyncBackend } from '../sync/backend';
import { saveNotes } from './notes';

/**
 * Rooms this device created. A room is only deleted when the instructor ends it; one left open
 * (tab closed, laptop shut) would stay in the database for ever. So this device remembers its
 * rooms and deletes its own ones that are more than a day old the next time the app opens.
 */
export interface MyRoom {
  code: string;
  createdAt: number;
}

export const MY_ROOM_MAX_AGE_MS = 24 * 60 * 60_000;
const KEY = 'par2monitor.myRooms';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function loadMyRooms(store: Store = localStorage): MyRoom[] {
  try {
    const list = JSON.parse(store.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? (list as MyRoom[]).filter((r) => r && typeof r.code === 'string' && typeof r.createdAt === 'number') : [];
  } catch {
    return [];
  }
}

function saveMyRooms(list: MyRoom[], store: Store) {
  try {
    store.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage blocked: cleanup just won't happen */
  }
}

export function rememberRoom(code: string, createdAt: number, store: Store = localStorage) {
  saveMyRooms([...loadMyRooms(store).filter((r) => r.code !== code), { code, createdAt }], store);
}

export function forgetRoom(code: string, store: Store = localStorage) {
  saveMyRooms(loadMyRooms(store).filter((r) => r.code !== code), store);
}

/** The remembered rooms that are old enough to delete. */
export const staleRooms = (list: MyRoom[], now: number, maxAge = MY_ROOM_MAX_AGE_MS) => list.filter((r) => now - r.createdAt > maxAge);

/** Delete this device's own rooms that are more than a day old. Best effort; never throws. */
export async function cleanUpMyRooms(backend: SyncBackend, store: Store = localStorage): Promise<void> {
  const stale = staleRooms(loadMyRooms(store), backend.serverNow());
  for (const r of stale) {
    await backend.endRoom(r.code).catch(() => undefined);
    saveNotes(r.code, []);
    forgetRoom(r.code, store);
  }
}
