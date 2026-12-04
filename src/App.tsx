import { useEffect, useState } from 'react';
import { getBackend, type SyncBackend } from './sync';
import { Landing } from './pages/Landing';
import { HostPage } from './pages/HostPage';
import { UserPage } from './pages/UserPage';
import { ROUTE_CHANGE, tidyHomeUrl } from './nav';

type Route = { page: 'landing' } | { page: 'host'; code: string } | { page: 'join'; code: string };

function parse(hash: string): Route {
  const m = hash.replace(/^#\/?/, '').split('/');
  if (m[0] === 'host' && m[1]) return { page: 'host', code: m[1].toUpperCase() };
  if (m[0] === 'join' && m[1]) return { page: 'join', code: m[1].toUpperCase() };
  return { page: 'landing' };
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parse(location.hash));
  const [backend, setBackend] = useState<SyncBackend | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(parse(location.hash));
    // hashchange: room links; popstate: Back/Forward to the main menu; ROUTE_CHANGE: navigate('/')
    const events = ['hashchange', 'popstate', ROUTE_CHANGE];
    events.forEach((e) => window.addEventListener(e, onHash));
    return () => events.forEach((e) => window.removeEventListener(e, onHash));
  }, []);

  // the main menu lives at the bare site address, with no "#"
  useEffect(() => {
    if (route.page === 'landing') tidyHomeUrl();
  }, [route]);

  useEffect(() => {
    getBackend().then(setBackend, (e: Error) => setError(e.message));
  }, []);

  if (error) return <div className="center-msg">Could not connect: {error}</div>;
  if (!backend) return <div className="center-msg">Connecting…</div>;

  switch (route.page) {
    case 'host':
      return <HostPage backend={backend} code={route.code} />;
    case 'join':
      return <UserPage key={route.code} backend={backend} code={route.code} />;
    default:
      return <Landing backend={backend} />;
  }
}
