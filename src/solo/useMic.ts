import { useEffect, useMemo, useRef, useState } from 'react';
import { errorMessage, installLocal, makeRecognizer, NOTICE_KEY, recognizerClass, speechLocal, splitHeard, type Recognizer } from './exam/speech';

/** off; notice: asking first; installing: the on-device pack; on: listening; paused: on, but held while the student edits. */
export type MicState = 'off' | 'notice' | 'installing' | 'on' | 'paused';

/** Errors that mean the mic can't work now, so it turns off instead of restarting. */
const FATAL = new Set(['not-allowed', 'audio-capture', 'service-not-allowed', 'language-not-supported', 'network']);

/**
 * A mic the student turns on and off. While on, it keeps listening (restarting when the browser
 * stops after a silence) and calls `onHeard` with what it's hearing, then with done = true for
 * each finished phrase.
 */
export function useMic(onHeard: (text: string, done: boolean) => void) {
  const C = useMemo(() => recognizerClass(), []);
  const [local, setLocal] = useState<Awaited<ReturnType<typeof speechLocal>> | null>(null);
  const [state, setState] = useState<MicState>('off');
  const [message, setMessage] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const rec = useRef<Recognizer | null>(null);
  /** Whether it should be listening: on, and not paused. */
  const want = useRef(false);
  const cb = useRef(onHeard);
  cb.current = onHeard;
  const localRef = useRef(local);
  localRef.current = local;

  useEffect(() => {
    if (C) void speechLocal().then(setLocal);
    return () => {
      want.current = false;
      rec.current?.abort();
    };
  }, [C]);

  const listen = () => {
    if (!C || rec.current || !want.current) return;
    const onDevice = localRef.current === 'available';
    const r = makeRecognizer(C, onDevice);
    let next = 0;
    r.onresult = (e) => {
      const h = splitHeard(e.results, next);
      next = h.next;
      for (const line of h.lines) cb.current(line, true);
      if (h.interim) cb.current(h.interim, false);
    };
    r.onerror = (e) => {
      if (!FATAL.has(e.error)) return;
      want.current = false;
      setState('off');
      setMessage(errorMessage(e.error));
      // on-device speech refused: the next try uses the browser's service (after the notice)
      if (onDevice && (e.error === 'service-not-allowed' || e.error === 'language-not-supported')) setLocal('unavailable');
    };
    r.onend = () => {
      rec.current = null;
      // the browser stops after a while of silence; keep going while the mic is on
      if (want.current) window.setTimeout(listen, 150);
    };
    rec.current = r;
    try {
      r.start();
    } catch {
      rec.current = null;
      want.current = false;
      setState('off');
      setMessage(errorMessage(''));
    }
  };

  const turnOn = () => {
    if (!C) return;
    setMessage(null);
    if (local === 'downloadable') {
      // the one-time English pack for on-device speech
      setState('installing');
      void installLocal(C).then((ok) => {
        setLocal(ok ? 'available' : 'unavailable');
        localRef.current = ok ? 'available' : 'unavailable';
        if (ok) {
          setState('on');
          want.current = true;
          listen();
        } else setState('off');
      });
      return;
    }
    if (local === 'downloading') {
      setMessage('The speech pack is still downloading. Try again in a moment, or type.');
      return;
    }
    if (local !== 'available' && localStorage.getItem(NOTICE_KEY) !== 'ok') {
      setState('notice');
      return;
    }
    setState('on');
    want.current = true;
    listen();
  };

  const turnOff = () => {
    want.current = false;
    rec.current?.stop();
    setState('off');
  };

  return {
    supported: !!C && !declined,
    /** Whether this browser has speech recognition at all (Firefox doesn't). */
    available: !!C,
    state,
    message,
    toggle: () => (state === 'on' || state === 'paused' ? turnOff() : state === 'off' ? turnOn() : undefined),
    /** Stops listening while the student edits the box; the mic stays on. */
    pause: () => {
      if (state !== 'on') return;
      want.current = false;
      rec.current?.abort();
      setState('paused');
    },
    resume: () => {
      if (state !== 'paused') return;
      setState('on');
      want.current = true;
      listen();
    },
    accept: () => {
      localStorage.setItem(NOTICE_KEY, 'ok');
      setState('on');
      want.current = true;
      listen();
    },
    decline: () => {
      setDeclined(true);
      setState('off');
    },
  };
}
