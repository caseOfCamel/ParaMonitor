/**
 * A one-device, in-memory "room" so the existing monitor (useDevice + skins) can run a solo
 * case unchanged. Nothing is sent to the server. The solo page writes the scenario; the monitor's
 * own log events (Analyze, Shock, NIBP…) come back through onEvent.
 */
import type { Conversion, LogEvent, Member, RoomMeta, RoomSnapshot, Scenario } from '../shared/types';
import type { NewEvent, SyncBackend, Unsubscribe } from '../sync/backend';

export const SOLO_CODE = 'SOLO';

export class SoloRoom implements SyncBackend {
  readonly kind = 'local' as const;
  readonly uid = 'solo';
  private scenario: Scenario;
  private readonly meta: RoomMeta;
  private listeners = new Set<(s: RoomSnapshot) => void>();
  private eventListeners = new Set<(e: LogEvent) => void>();

  constructor(scenario: Scenario) {
    this.scenario = scenario;
    this.meta = { hostUid: 'solo-engine', createdAt: Date.now(), title: 'Solo practice' };
  }

  async init() {
    return this.uid;
  }
  serverNow() {
    return Date.now();
  }

  get current(): Scenario {
    return this.scenario;
  }

  /** The solo page's way to change what the monitor shows. */
  update(fn: (s: Scenario) => Scenario) {
    this.scenario = fn(this.scenario);
    const snap = this.snapshot();
    this.listeners.forEach((l) => l(snap));
  }

  onEvent(fn: (e: LogEvent) => void): Unsubscribe {
    this.eventListeners.add(fn);
    return () => this.eventListeners.delete(fn);
  }

  private snapshot(): RoomSnapshot {
    return { meta: this.meta, scenario: this.scenario, conversion: null };
  }

  subscribeRoom(_code: string, cb: (snap: RoomSnapshot) => void): Unsubscribe {
    this.listeners.add(cb);
    queueMicrotask(() => cb(this.snapshot()));
    return () => this.listeners.delete(cb);
  }

  async pushEvent(_code: string, ev: NewEvent) {
    const e: LogEvent = { ...ev, at: this.serverNow(), uid: this.uid };
    this.eventListeners.forEach((l) => l(e));
  }

  // The solo engine changes rhythms itself, so the monitor's own shock conversion is never used.
  async writeConversion(_code: string, _c: Conversion) {}

  async createRoom(): Promise<string> {
    return SOLO_CODE;
  }
  async roomExists() {
    return true;
  }
  async getRoomMeta() {
    return this.meta;
  }
  async writeScenario(_code: string, s: Scenario) {
    this.update(() => s);
  }
  async joinRoom() {
    return 'Solo';
  }
  subscribeMembers(_code: string, _cb: (m: Record<string, Member>) => void): Unsubscribe {
    return () => {};
  }
  subscribeEvents(_code: string, _cb: (e: LogEvent[]) => void): Unsubscribe {
    return () => {};
  }
  async clearEvents() {}
  async endRoom() {}
  leaveRoom() {}
  async getCourseCases() {
    return null;
  }
}
