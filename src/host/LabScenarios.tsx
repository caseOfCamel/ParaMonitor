import { useState } from 'react';
import type { Course } from '../cases/loadCourse';
import type { CaseFile } from '../cases/types';
import { searchCases } from '../solo/picker';
import { Collapsible } from './Collapsible';
import { groupCases } from './labCase';

interface Props {
  course: Course;
  loaded: CaseFile | null;
  stateLabel: string | null;
  onLoad: (file: CaseFile) => void;
  onUnload: () => void;
  /** Start the signed-out card open (the phone's Case tab, where it's the main thing). */
  openLocked?: boolean;
}

/**
 * The course's lab scenarios. Locked: a button to the school sign-in, in a new tab so this room
 * stays open; the card opens by itself once sign-in finishes in any tab. Unlocked: the cases by category with a search box; once one is loaded the card
 * shrinks to one line.
 */
export function LabScenarios({ course, loaded, stateLabel, onLoad, onUnload, openLocked = false }: Props) {
  const [browsing, setBrowsing] = useState(false);
  const [q, setQ] = useState('');

  if (course.status !== 'ready') return <LockedCard course={course} open={openLocked} />;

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
      {loaded && (
        <div className="row lab-foot-row">
          <button
            className="ghost"
            onClick={() => {
              onUnload();
              setBrowsing(false);
            }}
          >
            Close case sheet
          </button>
        </div>
      )}
    </section>
  );
}

function LockedCard({ course, open }: { course: Exclude<Course, { status: 'ready' }>; open: boolean }) {
  const busy = course.status === 'loading';
  return (
    <Collapsible title="Lab Scenarios" defaultOpen={open || course.status === 'error'} summary={<span className="muted">{busy ? 'Opening…' : 'Needs school sign-in'}</span>}>
      <div className="lab-unlock">
        {course.status === 'error' ? (
          <p className="pending-note">{course.message}</p>
        ) : busy ? (
          <p className="muted">Opening your course cases…</p>
        ) : (
          <>
            <p className="muted">Sign in with your school email to run your course's lab scenarios. Sign-in opens in a new tab, so this room stays open, and this card opens by itself once you're signed in.</p>
            <div className="row">
              <a className="lab-signin" href={`${location.pathname}${location.search}#/signin/host`} target="_blank" rel="noopener">
                Sign in with school email
              </a>
            </div>
          </>
        )}
      </div>
    </Collapsible>
  );
}
