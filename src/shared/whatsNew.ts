/**
 * "What's new": a popup on the main menu and the instructor screen that every device sees once
 * per MAJOR version (v2, v3…), not on every v2.N update: brand-new users too, and anyone who
 * last used v1. Remembered per device in localStorage. The main menu's What's new button and the
 * version label reopen it.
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
 * The last major version whose news this device has seen, e.g. "2". (The older v2.1 chip used
 * "paramonitor:whatsNewSeen", which is ignored, so people who had the easy-to-miss chip get the
 * popup once.)
 */
export const SEEN_KEY = 'paramonitor:whatsNewSeenMajor';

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
