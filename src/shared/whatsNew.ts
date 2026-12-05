/**
 * "What's new": a popup on the main menu and the instructor screen that people who used the app
 * before see once per MAJOR version (v2, v3…), not on every v2.N update. Brand-new users never
 * see it (everything is new to them). Remembered per device in localStorage. Tapping the version
 * label reopens it.
 *
 * To announce v3: when VERSION_BASE.major goes to 3, set NEWS.major to 3 and write its items.
 * A test fails until the two match, so the old news can't go out under a new major.
 */

export interface NewsItem {
  icon: string;
  title: string;
  text: string;
  /** A link to try it, shown on the main menu only. */
  action: { label: string; path: string };
}

export const NEWS: { major: number; note: string; items: NewsItem[] } = {
  major: 2,
  /** Shown in bold under the title. */
  note: 'Hosting and joining a room work the same as always, with no sign-in needed.',
  items: [
    {
      icon: '🎓',
      title: 'School sign-in for Lab Scenarios',
      text: 'Sign in once with your school email to open your course’s lab scenarios and practice cases on your own.',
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

/**
 * The last major version whose news this device has seen, e.g. "2". (The older chip used
 * "paramonitor:whatsNewSeen"; that key now only counts as a sign of earlier use, so people who
 * had the easy-to-miss chip get the popup once.)
 */
export const SEEN_KEY = 'paramonitor:whatsNewSeenMajor';

/** Signs that this device used the app before (saved rooms, presets, solo settings…). */
const USED_BEFORE = /^(paramonitor[:.]|par2monitor[:.])/;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'>;

/**
 * Run once at start-up, before anything else saves to localStorage. A device with no sign of
 * earlier use is a new user: mark the news as seen so the popup never shows for them.
 */
export function initWhatsNew(store: Store = localStorage): void {
  try {
    if (store.getItem(SEEN_KEY) != null) return;
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && k !== SEEN_KEY && USED_BEFORE.test(k)) return;
    }
    store.setItem(SEEN_KEY, String(NEWS.major));
  } catch {
    // storage blocked: the popup just shows (and can be closed)
  }
}

/** Whether this device has yet to see the current news. */
export function hasNews(store: Pick<Storage, 'getItem'> = localStorage): boolean {
  try {
    const seen = Number(store.getItem(SEEN_KEY));
    return !(seen >= NEWS.major);
  } catch {
    return false;
  }
}

export function markNewsSeen(store: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    store.setItem(SEEN_KEY, String(NEWS.major));
  } catch {
    // nothing to do
  }
}
