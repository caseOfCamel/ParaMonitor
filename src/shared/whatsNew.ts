/**
 * "What's new": a popup on the main menu and the instructor screen that people who used the app
 * before see once per release, until they close it. Brand-new users never see it (everything is
 * new to them). Remembered per device in localStorage. Tapping the version label reopens it.
 *
 * To announce a later release: change NEWS (its version and items). Releases with nothing to
 * announce leave NEWS alone, so the popup doesn't come back.
 */
import { compareVersions } from './appVersion';

export interface NewsItem {
  icon: string;
  title: string;
  text: string;
  /** A link to try it, shown on the main menu only. */
  action: { label: string; path: string };
}

export const NEWS: { version: string; items: NewsItem[] } = {
  // v2.4 = the popup release: shown again to people who only had the easy-to-miss chip
  version: 'v2.4',
  items: [
    {
      icon: '🎓',
      title: 'School sign-in for Lab Scenarios',
      text: 'Sign in once with your school email to open your course’s lab scenarios and practise cases on your own. Hosting and joining a room need no sign-in.',
      action: { label: 'Sign in', path: '/signin' },
    },
    {
      icon: '🩺',
      title: 'Solo practice',
      text: 'Run your course cases on your own, with the monitor reacting to what you do, and a debrief of what you hit and missed.',
      action: { label: 'Try Solo practice', path: '/solo' },
    },
  ],
};

/** Window event that reopens the What's new popup (sent by the version label). */
export const OPEN_NEWS_EVENT = 'par2:whatsnew';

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
