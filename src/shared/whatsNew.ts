/**
 * "What's new": a small chip on the main menu and the instructor screen that people who used
 * the app before see once per release, until they open or close it. Brand-new users never see
 * it (everything is new to them). Remembered per device in localStorage.
 *
 * To announce a later release: change NEWS (its version and items). Releases with nothing to
 * announce leave NEWS alone, so the chip doesn't come back.
 */
import { compareVersions } from './appVersion';

export interface NewsItem {
  title: string;
  text: string;
  /** Where to find it, in a few words. */
  where: string;
}

export const NEWS: { version: string; items: NewsItem[] } = {
  version: 'v2.1',
  items: [
    {
      title: 'School sign-in for Lab Scenarios',
      text: 'Sign in once with your school email to open your course’s lab scenarios. The course code is gone. Hosting and joining a room still need no sign-in.',
      where: 'Main menu → Sign in. Then Host a session → Lab Scenarios.',
    },
    {
      title: 'Solo practice',
      text: 'Run your course cases on your own, with the monitor reacting to what you do. Practice mode gives you lists to pick from; Exam mode has you type or say what you do, like a real call. You get a debrief of what you hit and missed, which you can save as a PDF.',
      where: 'Main menu → Solo practice (needs school sign-in).',
    },
  ],
};

export const SEEN_KEY = 'paramonitor:whatsNewSeen';

/** Signs that this device used the app before (saved rooms, presets, solo settings…). */
const USED_BEFORE = /^(paramonitor[:.]|par2monitor[:.])/;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'>;

/**
 * Run once at start-up, before anything else saves to localStorage. A device with no sign of
 * earlier use is a new user: mark the news as seen so the chip never shows for them.
 */
export function initWhatsNew(store: Store = localStorage): void {
  try {
    if (store.getItem(SEEN_KEY) != null) return;
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && k !== SEEN_KEY && USED_BEFORE.test(k)) return;
    }
    store.setItem(SEEN_KEY, NEWS.version);
  } catch {
    // storage blocked: the chip just shows (and can be closed)
  }
}

/** Whether this device has yet to see the current news. */
export function hasNews(store: Pick<Storage, 'getItem'> = localStorage): boolean {
  try {
    const seen = store.getItem(SEEN_KEY);
    return seen == null || compareVersions(seen, NEWS.version) < 0;
  } catch {
    return false;
  }
}

export function markNewsSeen(store: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    store.setItem(SEEN_KEY, NEWS.version);
  } catch {
    // nothing to do
  }
}
