import { describe, expect, it } from 'vitest';
import { hasNews, initWhatsNew, markNewsSeen, NEWS, SEEN_KEY } from './whatsNew';
import { VERSION_BASE } from './appVersion';

function store(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

describe("What's new", () => {
  it('never shows for a brand-new device', () => {
    const s = store();
    initWhatsNew(s);
    expect(hasNews(s)).toBe(false);
  });
  it('shows once for someone who used the app before, until they open or close it', () => {
    const s = store({ 'paramonitor:solo:skin': 'lp15' });
    initWhatsNew(s);
    expect(hasNews(s)).toBe(true);
    markNewsSeen(s);
    expect(hasNews(s)).toBe(false);
  });
  it('counts saved rooms and presets as earlier use', () => {
    for (const k of ['par2monitor.myRooms', 'paramonitor:presets']) {
      const s = store({ [k]: '[]' });
      initWhatsNew(s);
      expect(hasNews(s), k).toBe(true);
    }
  });
  it('shows once per major version, not on every v2.N update', () => {
    const s = store({ [SEEN_KEY]: String(NEWS.major) });
    expect(hasNews(s)).toBe(false);
    s.setItem(SEEN_KEY, String(NEWS.major - 1));
    expect(hasNews(s)).toBe(true);
  });
  it('shows once to people who only had the old chip', () => {
    const s = store({ 'paramonitor:whatsNewSeen': 'v2.1' });
    initWhatsNew(s);
    expect(hasNews(s)).toBe(true);
  });
  it('matches the app major version (write new items when going to v3)', () => {
    expect(NEWS.major).toBe(VERSION_BASE.major);
  });
  it('covers school sign-in and solo practice only', () => {
    expect(NEWS.items.map((i) => i.title)).toEqual(['School sign-in for Lab Scenarios', 'Solo practice']);
  });
});
