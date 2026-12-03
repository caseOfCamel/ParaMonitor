import { describe, expect, it } from 'vitest';
import { pickDock } from './dock';

describe('pickDock', () => {
  it('puts controls at the side on wide screens', () => {
    expect(pickDock(844, 390, 1000, 806)).toBe('side');
    expect(pickDock(1920, 1080, 1200, 900)).toBe('side');
  });
  it('puts controls on top on tall screens', () => {
    expect(pickDock(390, 844, 1000, 806)).toBe('top');
    expect(pickDock(820, 1180, 1200, 900)).toBe('top');
  });
  it('picks whichever leaves the device bigger near square-ish windows', () => {
    // 1024x768 with the 4:3 LP15: side costs 104 px of width, top only 46 px of height
    expect(pickDock(1024, 768, 1200, 900)).toBe('top');
  });
});
