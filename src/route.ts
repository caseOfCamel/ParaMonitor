import { ROOM_CODE_LENGTH } from './sync/backend';

export type Route =
  | { page: 'landing' }
  | { page: 'solo' }
  /** Misunderstanding reports, for the reader set in the database's admins list. */
  | { page: 'reports' }
  /** School sign-in. `from` says where to go back to afterwards. */
  | { page: 'signin'; from: 'solo' | 'host' | 'reports' | null }
  /** The page the email's sign-in link opens (a real path, not a # address: see FINISH_PATH). */
  | { page: 'finish' }
  | { page: 'host'; code: string }
  | { page: 'join'; code: string }
  /** A link whose room code can't exist (wrong length or characters such as "." or "$"). */
  | { page: 'badCode'; code: string };

const VALID = new RegExp(`^[A-Z]{${ROOM_CODE_LENGTH}}$`);

/**
 * Where the sign-in email's link leads. A real path rather than a # address, because Firebase
 * adds its sign-in code to the end of the link. Hosting serves the app on every path.
 */
export const FINISH_PATH = '/signin/finish';

/** The route for the whole address: the sign-in link's path first, then the # address. */
export function parseLocation(pathname: string, hash: string): Route {
  if (pathname.replace(/\/+$/, '') === FINISH_PATH) return { page: 'finish' };
  return parseRoute(hash);
}

export function parseRoute(hash: string): Route {
  const m = hash.replace(/^#\/?/, '').split('/');
  if (m[0] === 'solo') return { page: 'solo' };
  if (m[0] === 'reports') return { page: 'reports' };
  if (m[0] === 'signin') return { page: 'signin', from: m[1] === 'solo' || m[1] === 'host' || m[1] === 'reports' ? m[1] : null };
  if ((m[0] === 'host' || m[0] === 'join') && m[1]) {
    let code = m[1];
    try {
      code = decodeURIComponent(code);
    } catch {
      /* keep it as typed */
    }
    code = code.trim().toUpperCase();
    if (!VALID.test(code)) return { page: 'badCode', code };
    return { page: m[0], code };
  }
  return { page: 'landing' };
}
