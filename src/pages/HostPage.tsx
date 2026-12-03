import { useEffect, useState } from 'react';
import type { SyncBackend } from '../sync';
import { HostPanel } from '../host/HostPanel';
import { navigate } from '../nav';

export function HostPage({ backend, code }: { backend: SyncBackend; code: string }) {
  const [state, setState] = useState<'checking' | 'ok' | 'missing' | 'notHost'>('checking');

  useEffect(() => {
    return backend.subscribeRoom(code, (s) => {
      if (!s.meta) setState('missing');
      else if (s.meta.hostUid !== backend.uid) setState('notHost');
      else setState('ok');
    });
  }, [backend, code]);

  if (state === 'checking') return <div className="center-msg">Loading room…</div>;
  if (state === 'missing')
    return (
      <div className="center-msg">
        Room {code} does not exist. <button onClick={() => navigate('/')}>Back</button>
      </div>
    );
  if (state === 'notHost')
    return (
      <div className="center-msg">
        You are not the host of room {code} on this device.
        <button onClick={() => navigate(`/join/${code}`)}>Join as learner</button>
      </div>
    );
  return <HostPanel backend={backend} code={code} />;
}
