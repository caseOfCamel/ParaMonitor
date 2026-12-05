/** The app's root address for a # path, keeping only ?sync=… (the sign-in link adds its own codes). */
export function rootUrl(path: string): string {
  const sync = new URLSearchParams(location.search).get('sync');
  return `/${sync ? `?sync=${encodeURIComponent(sync)}` : ''}#${path}`;
}

export function navigate(path: string) {
  // the sign-in link's page has its own path: go back to the app's root
  if (location.pathname !== '/') {
    history.replaceState(null, '', rootUrl(path));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  location.hash = path;
}
