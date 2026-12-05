import { APP_VERSION } from '../shared/appVersion';
import { OPEN_NEWS_EVENT } from '../shared/whatsNew';

/**
 * Small "v2.N" label so it's easy to tell which build is live. With `news`, it's a button that
 * reopens the What's new popup (on pages that show it).
 */
export function VersionTag({ className = '', news = false }: { className?: string; news?: boolean }) {
  if (news)
    return (
      <button
        type="button"
        className={`version-tag version-tag-btn ${className}`}
        title="What’s new"
        onClick={() => window.dispatchEvent(new Event(OPEN_NEWS_EVENT))}
      >
        {APP_VERSION}
      </button>
    );
  return (
    <span className={`version-tag ${className}`} title={`PAR2Monitor ${APP_VERSION}`}>
      {APP_VERSION}
    </span>
  );
}
