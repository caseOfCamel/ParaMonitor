import { useState } from 'react';
import { downloadText, fmtElapsed } from '../log/csv';
import { TAG_LABEL, notesToText, type Note, type NoteTag } from './notes';
import { useFitHeight } from './useFitHeight';

interface Props {
  code: string;
  notes: Note[];
  /** The scenario clock right now: elapsed ms, and the server time it was read at. */
  stampNow: () => { clockMs: number; at: number };
  /** The scenario clock shown while nothing is being typed. */
  clockMs: number;
  onAdd: (note: Note) => void;
  onDelete: (id: string) => void;
}

const TAGS: { id: NoteTag; icon: string }[] = [
  { id: 'good', icon: '✓' },
  { id: 'improve', icon: '△' },
];

/**
 * Timestamped feedback the instructor writes during the scenario, for the debrief. A note is
 * stamped when the instructor starts typing it, so a note that takes a while to write still
 * points at the moment it is about.
 */
export function NotesCard({ code, notes, stampNow, clockMs, onAdd, onDelete }: Props) {
  const [text, setText] = useState('');
  const [tag, setTag] = useState<NoteTag | null>(null);
  const [stamp, setStamp] = useState<{ clockMs: number; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const fitRef = useFitHeight({ minPx: 140 });

  const add = () => {
    const body = text.trim();
    if (!body) return;
    const s = stamp ?? stampNow();
    onAdd({ id: `${s.at}-${Math.random().toString(36).slice(2, 8)}`, clockMs: s.clockMs, at: s.at, text: body, ...(tag ? { tag } : {}) });
    setText('');
    setTag(null);
    setStamp(null);
  };

  const copy = () => {
    void navigator.clipboard?.writeText(notesToText(notes, code));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const download = () =>
    downloadText(`par2monitor-${code}-notes-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`, notesToText(notes, code), 'text/plain');

  // newest at the top, next to the box you type in
  const shown = [...notes].sort((a, b) => b.clockMs - a.clockMs || b.at - a.at);

  return (
    <section className="card primary-card notes-card">
      <h2>
        Instructor notes
        <span className="mini">
          <span className="notes-count">
            {notes.length} note{notes.length === 1 ? '' : 's'}
          </span>
          <button onClick={copy} disabled={!notes.length} title="Copy all notes as text">
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button onClick={download} disabled={!notes.length} title="Download the notes as a text file">
            Download
          </button>
        </span>
      </h2>
      <div className="note-compose">
        <textarea
          rows={2}
          value={text}
          placeholder="Type feedback… Enter saves, Shift+Enter for a new line"
          aria-label="New instructor note"
          onChange={(e) => {
            const v = e.target.value;
            if (!v.trim()) setStamp(null);
            else if (!stamp) setStamp(stampNow());
            setText(v);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            }
          }}
        />
        <div className="note-side">
          <button
            className={`note-stamp ${stamp ? 'held' : ''}`}
            onClick={() => text.trim() && setStamp(stampNow())}
            title={stamp ? 'Stamped when you started typing. Click to stamp with the clock now.' : 'This note will be stamped with the scenario clock when you start typing'}
          >
            @ {fmtElapsed(stamp ? stamp.clockMs : clockMs)}
          </button>
          <button className="primary" onClick={add} disabled={!text.trim()}>
            Add
          </button>
        </div>
      </div>
      <div className="note-tags" role="group" aria-label="Tag for the next note (optional)">
        {TAGS.map((t) => (
          <button key={t.id} className={`note-tag ${t.id} ${tag === t.id ? 'on' : ''}`} aria-pressed={tag === t.id} onClick={() => setTag(tag === t.id ? null : t.id)}>
            {t.icon} {TAG_LABEL[t.id]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="muted notes-empty">No notes yet. They stay on this device only and are cleared by Reset.</p>
      ) : (
        <ol className="notes-list" ref={fitRef}>
          {shown.map((n) => (
            <li key={n.id} className={`note ${n.tag ?? ''}`}>
              <span className="note-t">{fmtElapsed(n.clockMs)}</span>
              <span className="note-d">
                {n.tag && <span className={`note-badge ${n.tag}`}>{TAG_LABEL[n.tag]}</span>}
                {n.text}
              </span>
              <button className="ghost note-del" title="Delete this note" aria-label="Delete this note" onClick={() => onDelete(n.id)}>
                ✕
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
