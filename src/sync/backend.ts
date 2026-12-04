import type { Conversion, LogEvent, Member, RoomMeta, RoomSnapshot, Scenario } from '../shared/types';

export type Unsubscribe = () => void;
export type NewEvent = Omit<LogEvent, 'at' | 'uid'>;

/**
 * Everything the app needs from the realtime backend. Two implementations:
 * - FirebaseBackend: Firebase Anonymous Auth + Realtime Database (production)
 * - LocalBackend: BroadcastChannel + localStorage (zero-setup demo, tabs of one browser)
 */
export interface SyncBackend {
  readonly kind: 'firebase' | 'local';
  /** Signs in and resolves to this device's uid. */
  init(): Promise<string>;
  readonly uid: string;
  /** Current time on the server clock (ms). All synced timestamps use this clock. */
  serverNow(): number;

  createRoom(title: string, scenario: Scenario): Promise<string>;
  roomExists(code: string): Promise<boolean>;
  /** The room's meta (host, created time), or null when there is no such room. */
  getRoomMeta(code: string): Promise<RoomMeta | null>;
  subscribeRoom(code: string, cb: (snap: RoomSnapshot) => void): Unsubscribe;
  writeScenario(code: string, scenario: Scenario): Promise<void>;
  writeConversion(code: string, conversion: Conversion): Promise<void>;

  /**
   * Registers presence (online is cleared automatically on disconnect) and resolves to this
   * learner's display name: "Learner 1", "Learner 2", … in join order. Rejoining keeps the name.
   */
  joinRoom(code: string): Promise<string>;
  subscribeMembers(code: string, cb: (members: Record<string, Member>) => void): Unsubscribe;

  pushEvent(code: string, ev: NewEvent): Promise<void>;
  subscribeEvents(code: string, cb: (events: LogEvent[]) => void): Unsubscribe;
  /** Host only: clears the log for a fresh run. */
  clearEvents(code: string): Promise<void>;
  /** Host only: deletes the whole room. Learners' devices see it disappear and show "session ended". */
  endRoom(code: string): Promise<void>;
  /**
   * Learner leaves: presence stops, so nothing is written back to the room later. `stillOpen`
   * (the learner pressed Leave) also marks them offline; for an ended room nothing is written.
   */
  leaveRoom(code: string, opts?: { stillOpen?: boolean }): void;

  /**
   * Solo practice: the course's case files stored under its access code, or null when there is
   * no course with that code. Only reads the one code asked for; codes can't be listed.
   */
  getCourseCases(accessCode: string): Promise<unknown>;
}

/** Letters only, without I and O (easily misread); 24^4 ≈ 330,000 codes. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 4;

export function randomRoomCode(len = ROOM_CODE_LENGTH, rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return s;
}

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z]/g, '').slice(0, ROOM_CODE_LENGTH);
}
