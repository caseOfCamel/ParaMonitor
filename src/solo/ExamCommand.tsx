import { useEffect, useRef, useState } from 'react';
import { intentLabel } from './exam/labels';
import type { Value } from './exam/normalize';

/** A step the app wasn't sure about, waiting for the student to pick. */
export interface Pending {
  id: number;
  text: string;
  intents: string[];
  value?: Value;
}

/**
 * Exam mode's command bar: the student types what they do or say, and close calls show as
 * "Did you mean" buttons under it. Nothing here lists what they could do. (The mic was taken out
 * for now on 5 Dec 2026; useMic, exam/speech and exam/heard are kept for when it comes back.)
 */
export function ExamCommand({ onLine, pending, onChoose }: { onLine: (text: string) => void; pending: Pending[]; onChoose: (p: Pending, intent: string | null) => void }) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);

  const send = (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    onLine(t);
    setText('');
  };

  return (
    <div className="ex-cmd">
      <form
        className="ex-form"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What do you do or say?"
          aria-label="What do you do or say?"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={200}
        />
        <button type="submit" className="primary" disabled={!text.trim()}>
          Send
        </button>
      </form>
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
