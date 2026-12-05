import { useEffect, useMemo, useRef, useState } from 'react';
import { errorMessage, installLocal, localStatus, makeRecognizer, NOTICE_KEY, recognizerClass, transcriptOf, type Recognizer } from './exam/speech';

export type MicState = 'idle' | 'notice' | 'installing' | 'listening';

/**
 * Push to talk: `press` starts listening, `release` stops. `onHeard` gets the words so far while
 * listening, then once more with done = true when it stops.
 */
export function usePushToTalk(onHeard: (text: string, done: boolean) => void) {
  const C = useMemo(() => recognizerClass(), []);
  const [local, setLocal] = useState<Awaited<ReturnType<typeof localStatus>> | null>(null);
  const [state, setState] = useState<MicState>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const rec = useRef<Recognizer | null>(null);
  const heard = useRef('');
  const cb = useRef(onHeard);
  cb.current = onHeard;

  useEffect(() => {
    if (C) void localStatus(C).then(setLocal);
    return () => rec.current?.abort();
  }, [C]);

  const onDevice = local === 'available';

  const press = () => {
    if (!C || rec.current) return;
    setMessage(null);
    if (local === 'downloadable') {
      // the one-time English pack for on-device speech
      setState('installing');
      void installLocal(C).then((ok) => {
        setLocal(ok ? 'available' : 'unavailable');
        setState('idle');
        setMessage(ok ? 'Speech is set up on this device. Hold the mic to talk.' : null);
      });
      return;
    }
    if (local === 'downloading') {
      setMessage('The speech pack is still downloading. Try again in a moment, or type.');
      return;
    }
    if (!onDevice && localStorage.getItem(NOTICE_KEY) !== 'ok') {
      setState('notice');
      return;
    }
    heard.current = '';
    const r = makeRecognizer(C, onDevice);
    r.onresult = (e) => {
      heard.current = transcriptOf(e.results);
      cb.current(heard.current, false);
    };
    r.onerror = (e) => {
      setMessage(errorMessage(e.error));
      // on-device speech refused: the next try uses the browser's service (after the notice)
      if (onDevice && (e.error === 'service-not-allowed' || e.error === 'language-not-supported')) setLocal('unavailable');
    };
    r.onend = () => {
      rec.current = null;
      setState('idle');
      if (heard.current) cb.current(heard.current, true);
    };
    rec.current = r;
    try {
      r.start();
      setState('listening');
    } catch {
      rec.current = null;
      setMessage(errorMessage(''));
    }
  };

  const release = () => rec.current?.stop();

  const accept = () => {
    localStorage.setItem(NOTICE_KEY, 'ok');
    setState('idle');
    setMessage('Hold the mic, or Space in the empty box, while you talk.');
  };
  const decline = () => {
    setDeclined(true);
    setState('idle');
  };

  return { supported: !!C && !declined, state, message, onDevice, press, release, accept, decline };
}
