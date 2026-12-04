import { useEffect, useState } from 'react';
import { getBackend, type SyncBackend } from './sync';
import { navigate } from './nav';
import { parseRoute, type Route } from './route';
import { Landing } from './pages/Landing';
import { HostPage } from './pages/HostPage';
import { UserPage } from './pages/UserPage';
import { SoloPage } from './solo/SoloPage';

export function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [backend, setBackend] = useState<SyncBackend | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(parseRoute(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    getBackend().then(setBackend, (e: Error) => setError(e.message));
  }, []);

  if (error) return <div className="center-msg">Could not connect: {error}</div>;
  if (!backend) return <div className="center-msg">Connecting…</div>;

  switch (route.page) {
    case 'badCode':
      return (
        <div className="center-msg">
          “{route.code}” is not a room code. Room codes are 4 letters. <button onClick={() => navigate('/')}>Back</button>
        </div>
      );
    case 'host':
      return <HostPage backend={backend} code={route.code} />;
    case 'solo':
      return <SoloPage backend={backend} />;
    case 'join':
      return <UserPage key={route.code} backend={backend} code={route.code} />;
    default:
      return <Landing backend={backend} />;
  }
}
