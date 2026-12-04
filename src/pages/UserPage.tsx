import { useEffect, useRef, useState } from 'react';
import type { SyncBackend } from '../sync';
import { useDevice } from '../device/useDevice';
import { XSeriesSkin, XS_W, XS_H, XS_TOP } from '../skins/XSeriesSkin';
import { LP15Skin, LP_W, LP_H } from '../skins/LP15Skin';
import { FitToScreen } from '../skins/FitToScreen';
import { navigate } from '../nav';
import { pickDock } from '../skins/dock';
import { VersionTag } from '../components/VersionTag';

/**
 * Learners don't type a name: the room numbers them in join order ("Learner 1", "Learner 2", …)
 * and the instructor's learner list and event log use that label.
 */
export function UserPage({ backend, code }: { backend: SyncBackend; code: string }) {
  const [name, setName] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [ended, setEnded] = useState(false);
  /** The instructor opened the learner view on their own device: shown, but not counted as a learner. */
  const [preview, setPreview] = useState(false);
  const endedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    let joined = false;
    void (async () => {
      const meta = await backend.getRoomMeta(code);
      if (!alive) return;
      if (!meta) {
        setMissing(true);
        return;
      }
      if (meta.hostUid === backend.uid) {
        setPreview(true);
        setName(PREVIEW_NAME);
        return;
      }
      const n = await backend.joinRoom(code);
      joined = true;
      if (alive) setName(n);
      else backend.leaveRoom(code, { stillOpen: true });
    })();
    return () => {
      alive = false;
      // Leave, the back button or any other way out of the room: stop presence and show as offline
      if (joined) backend.leaveRoom(code, { stillOpen: !endedRef.current });
    };
  }, [backend, code]);

  if (missing)
    return (
      <div className="center-msg">
        Room {code} does not exist. <button onClick={() => navigate('/')}>Back</button>
      </div>
    );
  if (ended)
    return (
      <div className="center-msg">
        The instructor has ended this session. <button onClick={() => navigate('/')}>Main menu</button>
      </div>
    );
  if (!name) return <div className="center-msg">Joining room {code}…</div>;
  return (
    <Device
      backend={backend}
      code={code}
      name={name}
      preview={preview}
      onEnded={() => {
        endedRef.current = true;
        if (!preview) backend.leaveRoom(code);
        setEnded(true);
      }}
    />
  );
}

const PREVIEW_NAME = 'Instructor preview';

function useWindowSize() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [size, setSize] = useState(read);
  useEffect(() => {
    const on = () => setSize(read());
    window.addEventListener('resize', on);
    window.visualViewport?.addEventListener('resize', on);
    return () => {
      window.removeEventListener('resize', on);
      window.visualViewport?.removeEventListener('resize', on);
    };
  }, []);
  return size;
}

type FsDoc = Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };

/** Full screen hides the browser's address bar and tabs, which matters most on phones. */
function useFullscreen() {
  const d = document as FsDoc;
  const supported = !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
  const [active, setActive] = useState(false);
  useEffect(() => {
    const on = () => setActive(!!(d.fullscreenElement || d.webkitFullscreenElement));
    document.addEventListener('fullscreenchange', on);
    document.addEventListener('webkitfullscreenchange', on);
    return () => {
      document.removeEventListener('fullscreenchange', on);
      document.removeEventListener('webkitfullscreenchange', on);
    };
  }, [d]);
  const toggle = () => {
    if (d.fullscreenElement || d.webkitFullscreenElement) {
      if (d.exitFullscreen) void d.exitFullscreen();
      else d.webkitExitFullscreen?.();
      return;
    }
    const el = document.documentElement as FsEl;
    if (el.requestFullscreen) void el.requestFullscreen().catch(() => {});
    else el.webkitRequestFullscreen?.();
  };
  return { supported, active, toggle };
}

/** Lock the page so the device fills the window and nothing scrolls or bounces. */
function useNoScroll() {
  useEffect(() => {
    document.documentElement.classList.add('no-scroll');
    return () => document.documentElement.classList.remove('no-scroll');
  }, []);
}

function Device({ backend, code, name, preview, onEnded }: { backend: SyncBackend; code: string; name: string; preview: boolean; onEnded: () => void }) {
  const view = useDevice(backend, code, name);
  // once the room has loaded, it disappearing means the instructor ended the session
  const [seenRoom, setSeenRoom] = useState(false);
  if (view.ready && !seenRoom) setSeenRoom(true);
  useEffect(() => {
    if (seenRoom && view.roomMissing) onEnded();
  }, [seenRoom, view.roomMissing, onEnded]);
  const win = useWindowSize();
  const fs = useFullscreen();
  useNoScroll();

  if (view.roomMissing)
    return (
      <div className="center-msg">
        Room {code} does not exist. <button onClick={() => navigate('/')}>Back</button>
      </div>
    );
  if (!view.ready) return <div className="center-msg">Connecting to room {code}…</div>;

  const lp = view.scenario!.skin === 'lp15';
  const devW = lp ? LP_W : XS_W;
  const devH = lp ? LP_H : XS_H - XS_TOP;
  const dock = pickDock(win.w, win.h, devW, devH);
  // Portrait phone: the monitor is limited by width, so it would be much bigger sideways.
  const suggestRotate = win.h > win.w && win.w < 700;
  return (
    <div className={`learner dock-${dock}`} onPointerDown={() => view.actions.unlockAudio()}>
      <div className="learner-bar">
        <span className="lb-room" title={preview ? 'Your own device: not counted as a learner' : undefined}>
          Room <b>{code}</b> · {name}
        </span>
        <VersionTag />
        {view.power === 'off' && <span className="lb-hint">Press {lp ? 'ON' : 'the power button'} to start the monitor</span>}
        <button onClick={view.actions.toggleMute}>{view.muted ? 'Unmute' : 'Mute'}</button>
        {fs.supported && <button onClick={fs.toggle}>{fs.active ? 'Exit full screen' : 'Full screen'}</button>}
        <button className="ghost" onClick={() => navigate('/')}>
          Leave
        </button>
      </div>
      {lp ? (
        <FitToScreen width={LP_W} height={LP_H}>
          <LP15Skin view={view} />
        </FitToScreen>
      ) : (
        <FitToScreen width={XS_W} height={XS_H - XS_TOP} offsetY={XS_TOP}>
          <XSeriesSkin view={view} />
        </FitToScreen>
      )}
      {suggestRotate && <div className="lb-rotate">⟳ Turn your phone sideways for a bigger monitor</div>}
    </div>
  );
}
