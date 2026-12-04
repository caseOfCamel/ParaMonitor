import { describe, expect, it } from 'vitest';
import { ROOM_CODE_LENGTH, normalizeCode, randomRoomCode } from './backend';

describe('room codes', () => {
  it('are 4 letters, no digits and no I or O', () => {
    expect(ROOM_CODE_LENGTH).toBe(4);
    for (let i = 0; i < 500; i++) expect(randomRoomCode()).toMatch(/^[A-HJ-NP-Z]{4}$/);
  });

  it('normalise typed input to 4 upper-case letters', () => {
    expect(normalizeCode(' ab-cd ')).toBe('ABCD');
    expect(normalizeCode('a1b2c3d4e')).toBe('ABCD');
  });
});
