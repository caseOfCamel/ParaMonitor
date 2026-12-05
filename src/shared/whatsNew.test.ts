import { describe, expect, it } from 'vitest';
import { hasNews, initWhatsNew, markNewsSeen, NEWS, SEEN_KEY } from './whatsNew';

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
  it('comes back for a later release with news', () => {
    const s = store({ [SEEN_KEY]: 'v2.0' });
    expect(hasNews(s)).toBe(true);
    s.setItem(SEEN_KEY, NEWS.version);
    expect(hasNews(s)).toBe(false);
  });
  it('covers school sign-in and solo practice only', () => {
    expect(NEWS.items.map((i) => i.title)).toEqual(['School sign-in for Lab Scenarios', 'Solo practice']);
  });
});
