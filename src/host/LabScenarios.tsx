import { useState, type FormEvent } from 'react';
import { normalizeAccessCode } from '../cases/course';
import type { Course } from '../cases/loadCourse';
import type { CaseFile } from '../cases/types';
import { searchCases } from '../solo/picker';
import { Collapsible } from './Collapsible';
import { groupCases } from './labCase';

interface Props {
  course: Course;
  loaded: CaseFile | null;
  stateLabel: string | null;
  onUnlock: (code: string) => void;
  onForget: () => void;
  onLoad: (file: CaseFile) => void;
  onUnload: () => void;
}

/**
 * The course's lab scenarios. Locked: a code box (the same code as solo practice, remembered on
 * this device). Unlocked: the cases by category with a search box; once one is loaded the card
 * shrinks to one line.
 */
export function LabScenarios({ course, loaded, stateLabel, onUnlock, onForget, onLoad, onUnload }: Props) {
  const [browsing, setBrowsing] = useState(false);
  const [q, setQ] = useState('');

  if (course.status !== 'ready') return <LockedCard course={course} onUnlock={onUnlock} />;

  const cases = course.course.cases;
  if (loaded && !browsing)
    return (
      <section className="card primary-card lab-card">
        <h2>Lab Scenarios</h2>
        <div className="lab-loaded">
          <div>
            <b>
              {loaded.id} {loaded.title}
            </b>
            {stateLabel && <span className="muted"> · {stateLabel}</span>}
          </div>
          <button onClick={() => setBrowsing(true)}>Change</button>
        </div>
      </section>
    );

  const groups = groupCases(searchCases(cases, q));
  return (
    <section className="card primary-card lab-card">
      <h2>
        Lab Scenarios
        <span className="mini">
          <span className="lab-tag">{cases.length} cases</span>
          {loaded && (
            <button onClick={() => setBrowsing(false)} title="Keep the case that's loaded">
              Close
            </button>
          )}
        </span>
      </h2>
      <input className="lab-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by number or title…" aria-label="Search lab scenarios" />
      <div className="lab-list">
        {groups.length === 0 && <p className="muted">No case matches “{q}”.</p>}
        {groups.map((g) => (
          <div key={g.id}>
            <div className="lab-group">{g.title}</div>
            {g.cases.map((c) => (
              <div key={c.id} className={`lab-case ${loaded?.id === c.id ? 'sel' : ''}`}>
                <div>
                  <b>{c.id}</b> {c.title}
                </div>
                <button
                  className="primary"
                  onClick={() => {
                    onLoad(c);
                    setBrowsing(false);
                    setQ('');
                  }}
                >
                  {loaded?.id === c.id ? 'Reload' : 'Load'}
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="lab-foot">
        Loading a case fills the vitals and rhythm, sets the AED to follow the rhythm, and opens the Case sheet. Procedures start unticked.
      </p>
      <div className="row lab-foot-row">
        {loaded && (
          <button
            className="ghost"
            onClick={() => {
              onUnload();
              setBrowsing(false);
            }}
          >
            Close case sheet
          </button>
        )}
        <button className="ghost" onClick={onForget} title="Forget the course code on this device (solo practice too)">
          Forget code
        </button>
      </div>
    </section>
  );
}

function LockedCard({ course, onUnlock }: { course: Course; onUnlock: (code: string) => void }) {
  const [code, setCode] = useState('');
  const busy = course.status === 'loading';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const c = normalizeAccessCode(code);
    if (c) onUnlock(c);
  };
  return (
    <Collapsible title="Lab Scenarios" defaultOpen={course.status === 'error'} summary={<span className="muted">{busy ? 'Opening…' : 'Needs the course code'}</span>}>
      <form className="lab-unlock" onSubmit={submit}>
        <p className="muted">Enter the course code to run the course's lab scenarios. This device will remember it.</p>
        <div className="row">
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Course code" aria-label="Course code" autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          <button className="primary" type="submit" disabled={busy || !normalizeAccessCode(code)}>
            {busy ? 'Opening…' : 'Unlock'}
          </button>
        </div>
        {course.status === 'error' && <p className="pending-note">{course.message}</p>}
      </form>
    </Collapsible>
  );
}
