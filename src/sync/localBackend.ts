import { normalizeScenario } from '../shared/scenario';
import type { Conversion, LogEvent, Member, RoomMeta, RoomSnapshot, Scenario } from '../shared/types';
import { randomRoomCode, type NewEvent, type SyncBackend, type Unsubscribe } from './backend';

interface LocalRoom {
  meta: RoomMeta;
  scenario: Scenario | null;
  conversion: Conversion | null;
  members: Record<string, Member>;
  events: LogEvent[];
}

const key = (code: string) => `paramonitor:room:${code}`;

/**
 * Zero-setup backend for demos and development: rooms live in localStorage and changes
 * are announced over a BroadcastChannel, so a Host tab and User tabs in the *same browser*
 * stay in sync. Use Firebase for separate devices.
 */
export class LocalBackend implements SyncBackend {
  readonly kind = 'local' as const;
  uid = '';
  private channel = new BroadcastChannel('paramonitor');
  private listeners = new Set<(code: string) => void>();

  constructor() {
    this.channel.onmessage = (e: MessageEvent<{ code: string }>) => this.listeners.forEach((l) => l(e.data.code));
    window.addEventListener('storage', (e) => {
      if (e.key?.startsWith('paramonitor:room:')) {
        const code = e.key.slice('paramonitor:room:'.length);
        this.listeners.forEach((l) => l(code));
      }
    });
  }

  async init(): Promise<string> {
    if (this.uid) return this.uid;
    // One identity per tab, so a Host tab and a User tab are different people.
    let id = sessionStorage.getItem('paramonitor:uid');
    if (!id) {
      id = `local-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem('paramonitor:uid', id);
    }
    this.uid = id;
    return id;
  }

  serverNow(): number {
    return Date.now();
  }

  private read(code: string): LocalRoom | null {
    const raw = localStorage.getItem(key(code));
    return raw ? (JSON.parse(raw) as LocalRoom) : null;
  }

  private write(code: string, mut: (r: LocalRoom) => void) {
    const room = this.read(code);
    if (!room) throw new Error('Room not found');
    mut(room);
    localStorage.setItem(key(code), JSON.stringify(room));
    this.channel.postMessage({ code });
    this.listeners.forEach((l) => l(code));
  }

  private watch(code: string, fn: () => void): Unsubscribe {
    const l = (c: string) => {
      if (c === code) fn();
    };
    this.listeners.add(l);
    queueMicrotask(fn);
    return () => this.listeners.delete(l);
  }

  async createRoom(title: string, scenario: Scenario): Promise<string> {
    let code = randomRoomCode();
    while (this.read(code)) code = randomRoomCode();
    const room: LocalRoom = {
      meta: { hostUid: this.uid, createdAt: this.serverNow(), title },
      scenario,
      conversion: null,
      members: {},
      events: [],
    };
    localStorage.setItem(key(code), JSON.stringify(room));
    return code;
  }

  async getRoomMeta(code: string): Promise<RoomMeta | null> {
    return this.read(code)?.meta ?? null;
  }

  async roomExists(code: string): Promise<boolean> {
    return !!this.read(code);
  }

  subscribeRoom(code: string, cb: (snap: RoomSnapshot) => void): Unsubscribe {
    return this.watch(code, () => {
      const r = this.read(code);
      cb({
        meta: r?.meta ?? null,
        scenario: r?.scenario ? normalizeScenario(r.scenario, this.serverNow()) : null,
        conversion: r?.conversion ?? null,
      });
    });
  }

  async writeScenario(code: string, scenario: Scenario): Promise<void> {
    this.write(code, (r) => {
      r.scenario = scenario;
    });
  }

  async writeConversion(code: string, conversion: Conversion): Promise<void> {
    this.write(code, (r) => {
      if (r.scenario?.shockPlan.mode === 'convert' && r.scenario.shockPlan.toRhythm === conversion.rhythm) r.conversion = conversion;
    });
  }

  async joinRoom(code: string): Promise<string> {
    const now = this.serverNow();
    let name = '';
    this.write(code, (r) => {
      const prev = r.members[this.uid];
      name = prev?.name || `Learner ${Object.keys(r.members).length + 1}`;
      r.members[this.uid] = { name, joinedAt: prev?.joinedAt ?? now, online: true, lastSeen: now };
    });
    window.addEventListener('pagehide', () => {
      try {
        this.write(code, (r) => {
          const m = r.members[this.uid];
          if (m) r.members[this.uid] = { ...m, online: false, lastSeen: Date.now() };
        });
      } catch {
        /* room may be gone */
      }
    });
    return name;
  }

  subscribeMembers(code: string, cb: (members: Record<string, Member>) => void): Unsubscribe {
    return this.watch(code, () => cb(this.read(code)?.members ?? {}));
  }

  async pushEvent(code: string, ev: NewEvent): Promise<void> {
    this.write(code, (r) => {
      r.events.push({ ...ev, at: this.serverNow(), uid: this.uid });
      if (r.events.length > 2000) r.events.splice(0, r.events.length - 2000);
    });
  }

  subscribeEvents(code: string, cb: (events: LogEvent[]) => void): Unsubscribe {
    return this.watch(code, () => cb([...(this.read(code)?.events ?? [])]));
  }

  async endRoom(code: string): Promise<void> {
    localStorage.removeItem(key(code));
    this.channel.postMessage({ code });
    this.listeners.forEach((l) => l(code));
  }

  leaveRoom(code: string, opts: { stillOpen?: boolean } = {}): void {
    if (!opts.stillOpen) return; // the pagehide handler already ignores rooms that are gone
    try {
      this.write(code, (r) => {
        const m = r.members[this.uid];
        if (m) r.members[this.uid] = { ...m, online: false, lastSeen: Date.now() };
      });
    } catch {
      /* room gone */
    }
  }

  async clearEvents(code: string): Promise<void> {
    this.write(code, (r) => {
      r.events = [];
    });
  }

  /** Demo mode has no database: case files can be put in localStorage for local testing only. */
  async getCourseCases(accessCode: string): Promise<unknown> {
    const raw = localStorage.getItem(`paramonitor:course:${accessCode}`);
    return raw ? (JSON.parse(raw) as unknown) : null;
  }
}
