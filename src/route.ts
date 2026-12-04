import { ROOM_CODE_LENGTH } from './sync/backend';

export type Route =
  | { page: 'landing' }
  | { page: 'solo' }
  | { page: 'host'; code: string }
  | { page: 'join'; code: string }
  /** A link whose room code can't exist (wrong length or characters such as "." or "$"). */
  | { page: 'badCode'; code: string };

const VALID = new RegExp(`^[A-Z]{${ROOM_CODE_LENGTH}}$`);

export function parseRoute(hash: string): Route {
  const m = hash.replace(/^#\/?/, '').split('/');
  if (m[0] === 'solo') return { page: 'solo' };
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
