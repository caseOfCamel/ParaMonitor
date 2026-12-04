import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import {
  get,
  getDatabase,
  limitToLast,
  onDisconnect,
  onValue,
  push,
  query,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
  type Database,
} from 'firebase/database';
import { normalizeScenario } from '../shared/scenario';
import type { Conversion, LogEvent, Member, RoomMeta, RoomSnapshot, Scenario } from '../shared/types';
import { randomRoomCode, type NewEvent, type SyncBackend, type Unsubscribe } from './backend';

export class FirebaseBackend implements SyncBackend {
  readonly kind = 'firebase' as const;
  uid = '';
  private db: Database;
  private auth;
  private offset = 0;
  /** Presence listeners per joined room, so leaving can stop them. */
  private presence = new Map<string, () => void>();

  constructor(options: FirebaseOptions) {
    const app = initializeApp(options);
    this.db = getDatabase(app);
    this.auth = getAuth(app);
    onValue(ref(this.db, '.info/serverTimeOffset'), (s) => {
      this.offset = Number(s.val()) || 0;
    });
  }

  async init(): Promise<string> {
    if (this.uid) return this.uid;
    const user = await new Promise<string>((resolve, reject) => {
      const stop = onAuthStateChanged(this.auth, (u) => {
        if (u) {
          stop();
          resolve(u.uid);
        }
      });
      signInAnonymously(this.auth).catch((e) => {
        stop();
        reject(e);
      });
    });
    this.uid = user;
    return user;
  }

  serverNow(): number {
    return Date.now() + this.offset;
  }

  async createRoom(title: string, scenario: Scenario): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = randomRoomCode();
      const meta: RoomMeta = { hostUid: this.uid, createdAt: this.serverNow(), title };
      const res = await runTransaction(ref(this.db, `rooms/${code}/meta`), (cur) => (cur === null ? meta : undefined));
      if (res.committed) {
        await set(ref(this.db, `rooms/${code}/scenario`), scenario);
        return code;
      }
    }
    throw new Error('Could not allocate a room code. Try again.');
  }

  async getRoomMeta(code: string): Promise<RoomMeta | null> {
    return ((await get(ref(this.db, `rooms/${code}/meta`))).val() as RoomMeta | null) ?? null;
  }

  async roomExists(code: string): Promise<boolean> {
    return (await get(ref(this.db, `rooms/${code}/meta`))).exists();
  }

  subscribeRoom(code: string, cb: (snap: RoomSnapshot) => void): Unsubscribe {
    const snap: RoomSnapshot = { meta: null, scenario: null, conversion: null };
    const emit = () => cb({ ...snap });
    const u1 = onValue(ref(this.db, `rooms/${code}/meta`), (s) => {
      snap.meta = s.val();
      emit();
    });
    const u2 = onValue(ref(this.db, `rooms/${code}/scenario`), (s) => {
      snap.scenario = s.exists() ? normalizeScenario(s.val(), this.serverNow()) : null;
      emit();
    });
    const u3 = onValue(ref(this.db, `rooms/${code}/conversion`), (s) => {
      snap.conversion = s.val();
      emit();
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }

  async writeScenario(code: string, scenario: Scenario): Promise<void> {
    await set(ref(this.db, `rooms/${code}/scenario`), scenario);
  }

  async writeConversion(code: string, conversion: Conversion): Promise<void> {
    await set(ref(this.db, `rooms/${code}/conversion`), conversion);
  }

  async joinRoom(code: string): Promise<string> {
    const me = ref(this.db, `rooms/${code}/members/${this.uid}`);
    const existing = await get(me);
    let name: string = existing.exists() ? (existing.val() as Member).name : '';
    if (!name) {
      let n: number;
      try {
        // Atomic counter so learners scanning the QR code at the same moment still get different numbers.
        const r = await runTransaction(ref(this.db, `rooms/${code}/learnerSeq`), (cur: number | null) => (cur ?? 0) + 1);
        n = r.snapshot.val() as number;
      } catch {
        // Older database rules without learnerSeq: fall back to counting members.
        n = Object.keys((await get(ref(this.db, `rooms/${code}/members`))).val() ?? {}).length + 1;
      }
      name = `Learner ${n}`;
    }
    // Re-register every time the connection comes back so rejoining after a drop is automatic.
    this.presence.get(code)?.();
    const stop = onValue(ref(this.db, '.info/connected'), async (s) => {
      if (s.val() !== true) return;
      try {
        await onDisconnect(me).update({ online: false, lastSeen: serverTimestamp() });
        const member: Member = { name, joinedAt: this.serverNow(), online: true, lastSeen: this.serverNow() };
        const current = await get(me);
        if (current.exists()) await update(me, { name, online: true, lastSeen: member.lastSeen });
        else await set(me, member);
      } catch {
        // the room has ended meanwhile: the rules refuse writes to a room without meta
      }
    });
    this.presence.set(code, stop);
    return name;
  }

  leaveRoom(code: string, opts: { stillOpen?: boolean } = {}): void {
    this.presence.get(code)?.();
    this.presence.delete(code);
    const me = ref(this.db, `rooms/${code}/members/${this.uid}`);
    void onDisconnect(me)
      .cancel()
      .catch(() => undefined);
    if (opts.stillOpen) void update(me, { online: false, lastSeen: serverTimestamp() }).catch(() => undefined);
  }

  async endRoom(code: string): Promise<void> {
    await remove(ref(this.db, `rooms/${code}`));
  }

  subscribeMembers(code: string, cb: (members: Record<string, Member>) => void): Unsubscribe {
    return onValue(ref(this.db, `rooms/${code}/members`), (s) => cb(s.val() ?? {}));
  }

  async pushEvent(code: string, ev: NewEvent): Promise<void> {
    const full: LogEvent = { ...ev, at: this.serverNow(), uid: this.uid };
    // RTDB rejects undefined values
    const clean = Object.fromEntries(Object.entries(full).filter(([, v]) => v !== undefined));
    await push(ref(this.db, `rooms/${code}/events`), clean);
  }

  subscribeEvents(code: string, cb: (events: LogEvent[]) => void): Unsubscribe {
    const q = query(ref(this.db, `rooms/${code}/events`), limitToLast(2000));
    return onValue(q, (s) => {
      const out: LogEvent[] = [];
      s.forEach((c) => {
        out.push(c.val());
      });
      out.sort((a, b) => a.at - b.at);
      cb(out);
    });
  }

  async clearEvents(code: string): Promise<void> {
    await remove(ref(this.db, `rooms/${code}/events`));
  }

  async getCourseCases(accessCode: string): Promise<unknown> {
    const snap = await get(ref(this.db, `courses/${accessCode}/cases`));
    return snap.exists() ? snap.val() : null;
  }
}
