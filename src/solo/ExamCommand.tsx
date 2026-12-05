import { useEffect, useRef, useState } from 'react';
import { fixHeard } from './exam/heard';
import { intentLabel } from './exam/labels';
import type { Value } from './exam/normalize';
import { useMic } from './useMic';

/** How long a spoken line waits in the box before it's sent. */
const SPEAK_DELAY_MS = 1200;

/** A step the app wasn't sure about, waiting for the student to pick. */
export interface Pending {
  id: number;
  text: string;
  intents: string[];
  value?: Value;
}

/**
 * Exam mode's command bar: the student types what they do or say, and close calls show as
 * "Did you mean" buttons under it. Nothing here lists what they could do.
 */
export function ExamCommand({ onLine, pending, onChoose }: { onLine: (text: string) => void; pending: Pending[]; onChoose: (p: Pending, intent: string | null) => void }) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  // a spoken line shows in the box for a moment before it acts, so a wrong word can be fixed
  const [sending, setSending] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => {
    input.current?.focus();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const send = (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    onLine(t);
    setText('');
  };
  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setSending(false);
  };
  // what the browser heard goes straight into the box, with paramedic words put right
  const mic = useMic((raw, done) => {
    const heard = fixHeard(raw);
    setText(heard);
    if (!done) return;
    stopTimer();
    setSending(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setSending(false);
      send(heard);
    }, SPEAK_DELAY_MS);
  });
  /** The student is typing or fixing a line: hold it, and stop listening until they send. */
  const edit = () => {
    stopTimer();
    mic.pause();
  };
  const listening = mic.state === 'on' || mic.state === 'paused';

  return (
    <div className="ex-cmd">
      <form
        className="ex-form"
        onSubmit={(e) => {
          e.preventDefault();
          stopTimer();
          send(text);
          mic.resume();
        }}
      >
        <input
          ref={input}
          value={text}
          onChange={(e) => {
            edit();
            setText(e.target.value);
          }}
          onPointerDown={() => (sending || mic.state === 'on') && edit()}
          placeholder={mic.state === 'on' ? 'Listening… just talk' : mic.state === 'paused' ? 'Mic paused while you type. Send to carry on.' : 'What do you do or say?'}
          aria-label="What do you do or say?"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={200}
        />
        {mic.supported && (
          <button
            type="button"
            className={`ex-mic ${listening ? 'on' : ''}`}
            aria-pressed={listening}
            title={listening ? 'Turn the mic off' : 'Turn the mic on'}
            disabled={mic.state === 'installing' || mic.state === 'notice'}
            onClick={mic.toggle}
          >
            {mic.state === 'on' ? '● Mic on' : mic.state === 'paused' ? '❚❚ Mic paused' : mic.state === 'installing' ? 'Setting up…' : '🎤 Mic off'}
          </button>
        )}
        <button type="submit" className="primary" disabled={!text.trim()}>
          Send
        </button>
      </form>
      {sending && (
        <p className="ex-note">
          Sending what you said… tap the text to change it.{' '}
          <button
            type="button"
            className="small ghost"
            onClick={() => {
              stopTimer();
              send(text);
            }}
          >
            Send now
          </button>
        </p>
      )}
      {mic.state === 'notice' && (
        <div className="ex-dym" role="alert">
          <span>This browser turns speech into text on its maker's servers. Only your spoken words are sent, never the case.</span>
          <button type="button" className="small" onClick={mic.accept}>
            Use the mic
          </button>
          <button type="button" className="small ghost" onClick={mic.decline}>
            Type instead
          </button>
        </div>
      )}
      {mic.message && <p className="ex-note">{mic.message}</p>}
      {!mic.available && <p className="ex-note">Talking instead of typing works in Chrome, Edge and Safari. In this browser, type what you do.</p>}
      {pending.map((p) => (
        <div key={p.id} className="ex-dym" role="group" aria-label={`Did you mean, for "${p.text}"`}>
          <span>“{p.text}”: did you mean</span>
          {p.intents.map((i) => (
            <button key={i} className="small" onClick={() => onChoose(p, i)}>
              {intentLabel(i)}
            </button>
          ))}
          <button className="small ghost" onClick={() => onChoose(p, null)}>
            Neither
          </button>
        </div>
      ))}
    </div>
  );
}
