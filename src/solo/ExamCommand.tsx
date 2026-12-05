import { useEffect, useRef, useState } from 'react';
import { intentLabel } from './exam/labels';
import type { Value } from './exam/normalize';
import { usePushToTalk } from './usePushToTalk';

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
  const spaceHeld = useRef(false);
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
    input.current?.focus();
  };
  const hold = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setSending(false);
  };
  const mic = usePushToTalk((heard, done) => {
    setText(heard);
    if (!done) return;
    hold();
    setSending(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setSending(false);
      send(heard);
    }, SPEAK_DELAY_MS);
  });

  return (
    <div className="ex-cmd">
      <form
        className="ex-form"
        onSubmit={(e) => {
          e.preventDefault();
          hold();
          send(text);
        }}
      >
        <input
          ref={input}
          value={text}
          onChange={(e) => {
            hold();
            setText(e.target.value);
          }}
          onPointerDown={hold}
          onKeyDown={(e) => {
            // Space in an empty box is push to talk
            if (mic.supported && e.key === ' ' && !text && !e.repeat) {
              e.preventDefault();
              spaceHeld.current = true;
              mic.press();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' && spaceHeld.current) {
              spaceHeld.current = false;
              mic.release();
            }
          }}
          placeholder={mic.state === 'listening' ? 'Listening…' : 'What do you do or say?'}
          aria-label="What do you do or say?"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={200}
        />
        {mic.supported && (
          <button
            type="button"
            className={`ex-mic ${mic.state === 'listening' ? 'on' : ''}`}
            aria-label="Hold to talk"
            title="Hold to talk"
            aria-pressed={mic.state === 'listening'}
            disabled={mic.state === 'installing'}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              hold();
              mic.press();
            }}
            onPointerUp={mic.release}
            onPointerCancel={mic.release}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                mic.press();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') mic.release();
            }}
          >
            {mic.state === 'listening' ? '● Listening' : mic.state === 'installing' ? 'Setting up…' : '🎤 Hold'}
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
              hold();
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
