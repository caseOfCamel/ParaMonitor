/**
 * Hash routing: rooms live at #/host/ABCD and #/join/ABCD, while the main menu is the plain
 * site address with no "#" at all (par2monitor.web.app rather than par2monitor.web.app/#/).
 */
export const ROUTE_CHANGE = 'p2m-route-change';
const HOME = import.meta.env.BASE_URL || '/';

export function navigate(path: string) {
  if (path === '/' || path === '') {
    if (location.href.includes('#') || location.pathname !== HOME) history.pushState(null, '', HOME);
    // pushState doesn't fire hashchange, so tell the app ourselves
    window.dispatchEvent(new Event(ROUTE_CHANGE));
    return;
  }
  location.hash = path;
}

/** On the main menu, tidy the address bar to the bare site address ("/#/", "/#" or "/anything" → "/"). */
export function tidyHomeUrl() {
  if (location.href.includes('#') || location.pathname !== HOME) history.replaceState(null, '', HOME);
}

/** Link for learners to open a room, always from the site root. */
export function joinLink(code: string) {
  return `${location.origin}${HOME}#/join/${code}`;
}
