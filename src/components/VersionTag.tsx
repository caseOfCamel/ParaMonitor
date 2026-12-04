import { APP_VERSION } from '../shared/appVersion';

/** Small "v1.N" label so it's easy to tell which build is live. */
export function VersionTag({ className = '' }: { className?: string }) {
  return (
    <span className={`version-tag ${className}`} title={`PAR2Monitor ${APP_VERSION}`}>
      {APP_VERSION}
    </span>
  );
}
