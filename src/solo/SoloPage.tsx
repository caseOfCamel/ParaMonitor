import { useCallback, useState } from 'react';
import { CATEGORIES, type CategoryId } from '../cases/catalog';
import type { CourseCases } from '../cases/course';
import { useSchoolCases, type Course } from '../cases/loadCourse';
import type { CaseFile, RunEvent } from '../cases/types';
import { navigate } from '../nav';
import type { SkinId } from '../shared/types';
import type { SyncBackend } from '../sync';
import { VersionTag } from '../components/VersionTag';
import { Debrief } from './Debrief';
import { speechLocal } from './exam/speech';
import { pickRandom, pickVariation, readRecent, rememberAttempt, searchCases } from './picker';
import { SoloRun } from './SoloRun';
import { markTipsSeen, SoloTips, tipsSeen } from './SoloTips';
import './solo.css';

const SKIN_KEY = 'paramonitor:solo:skin';

/** How the case was chosen. Random and category picks keep the case hidden until the debrief. */
export type PickMode = 'random' | 'category' | 'number';

export interface Attempt {
  file: CaseFile;
  variation: string | null;
  mode: PickMode;
  skin: SkinId;
  hints: boolean;
  /** Exam mode: the student types what they do; no lists of questions or treatments. */
  exam: boolean;
  /** Changes on every start, so Try again gets a fresh monitor. */
  key: number;
}

export function SoloPage(_props: { backend: SyncBackend }) {
  const { course } = useSchoolCases();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [result, setResult] = useState<{ attempt: Attempt; events: RunEvent[] } | null>(null);

  const start = useCallback((a: Omit<Attempt, 'key'>) => {
    rememberAttempt(a.file.id);
    localStorage.setItem(SKIN_KEY, a.skin);
    setResult(null);
    setAttempt({ ...a, key: Date.now() });
  }, []);

  if (attempt)
    return (
      <SoloRun
        key={attempt.key}
        attempt={attempt}
        onEnd={(events) => {
          setResult({ attempt, events });
          setAttempt(null);
        }}
        onQuit={() => setAttempt(null)}
      />
    );

  if (result)
    return (
      <Debrief
        attempt={result.attempt}
        events={result.events}
        onRetry={() => start({ ...result.attempt, variation: pickVariation(result.attempt.file) })}
        onPick={() => setResult(null)}
      />
    );

  if (course.status === 'ready') return <Picker schoolName={course.school.name} course={course.course} onStart={start} />;

  return <SignInGate course={course} />;
}

/** Solo practice needs the school sign-in: it opens the course cases. */
function SignInGate({ course }: { course: Exclude<Course, { status: 'ready' }> }) {
  return (
    <div className="landing">
      <div className="landing-card narrow solo-gate">
        <h2>Solo practice</h2>
        {course.status === 'loading' ? (
          <p className="tag">Opening your course cases…</p>
        ) : course.status === 'error' ? (
          <p className="error">{course.message}</p>
        ) : (
          <>
            <p className="tag">Solo practice uses your course cases. Sign in with your school email to open them. This device stays signed in.</p>
            <button className="primary big" onClick={() => navigate('/signin/solo')}>
              Sign in with school email
            </button>
          </>
        )}
        <button type="button" className="ghost" onClick={() => navigate('/')}>
          Main menu
        </button>
      </div>
    </div>
  );
}

function Picker({ schoolName, course, onStart }: { schoolName: string; course: CourseCases; onStart: (a: Omit<Attempt, 'key'>) => void }) {
  const [skin, setSkin] = useState<SkinId>(() => (localStorage.getItem(SKIN_KEY) === 'lp15' ? 'lp15' : 'xseries'));
  const [hints, setHints] = useState(false);
  // no default: the student picks Practice or Exam before every case
  const [exam, setExam] = useState<boolean | null>(null);
  const [q, setQ] = useState('');
  const { cases } = course;
  /** Tips open: on their own, or before the first case (which starts when they're closed). */
  const [tips, setTips] = useState<{ then?: Omit<Attempt, 'key'> } | null>(null);
  const go = (file: CaseFile | null, mode: PickMode) => {
    if (!file || exam == null) return;
    const a = { file, variation: pickVariation(file), mode, skin, hints: hints && !exam, exam };
    if (tipsSeen()) onStart(a);
    else setTips({ then: a });
  };
  const closeTips = () => {
    markTipsSeen();
    const then = tips?.then;
    setTips(null);
    if (then) onStart(then);
  };
  const count = (cat: CategoryId) => cases.filter((c) => c.category === cat).length;
  const locked = exam == null;

  return (
    <div className="landing solo-picker-page">
      <div className="landing-card solo-picker">
        <div className="sp-head">
          <h2>Solo practice</h2>
          <span className="sp-course">
            <b>{schoolName}</b> · {cases.length} case{cases.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="sp-mode" role="radiogroup" aria-label="Mode">
          <button role="radio" aria-checked={exam === false} className={exam === false ? 'on' : ''} onClick={() => setExam(false)}>
            <b>Practice</b>
            <span>Pick from lists of questions, checks and treatments.</span>
          </button>
          <button
            role="radio"
            aria-checked={exam === true}
            className={exam === true ? 'on' : ''}
            onClick={() => {
              setExam(true);
              // ask now about on-device speech for the mic, before any run starts
              void speechLocal();
            }}
          >
            <b>Exam</b>
            <span>Type what you say and do, like a real call. No lists, no hints.</span>
          </button>
        </div>

        <div className="sp-settings">
          <label>
            Monitor{' '}
            <select value={skin} onChange={(e) => setSkin(e.target.value as SkinId)}>
              <option value="xseries">ZOLL X-Series</option>
              <option value="lp15">LifePak 15</option>
            </select>
          </label>
          <label className="sp-hints" title={exam ? 'No hints in Exam mode' : undefined}>
            <input type="checkbox" checked={hints && !exam} disabled={!!exam} onChange={(e) => setHints(e.target.checked)} /> Hints
          </label>
        </div>

        {locked && cases.length > 0 && <p className="sp-lock">Choose Practice or Exam first.</p>}

        {cases.length === 0 ? (
          <p className="error">This course has no cases yet.</p>
        ) : (
          <div className="sp-ways">
            <section className="landing-box">
              <h3>Random case</h3>
              <p>Any case. You only get the dispatch, like a real call.</p>
              <button className="primary big" disabled={locked} onClick={() => go(pickRandom(cases, readRecent()), 'random')}>
                Start a random case
              </button>
            </section>
            <section className="landing-box">
              <h3>By category</h3>
              <p>A random case from one category.</p>
              {(Object.keys(CATEGORIES) as CategoryId[]).map((cat) => (
                <button key={cat} className="big" disabled={locked || !count(cat)} onClick={() => go(pickRandom(cases, readRecent(), cat), 'category')}>
                  {CATEGORIES[cat]} <span className="sp-n">({count(cat)})</span>
                </button>
              ))}
            </section>
            <section className="landing-box sp-list-box">
              <h3>By case number</h3>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search number or title" aria-label="Search cases" />
              <ul className="sp-list">
                {searchCases(cases, q).map((c) => (
                  <li key={c.id}>
                    <button disabled={locked} onClick={() => go(c, 'number')}>
                      <b>{c.id}</b> <span>{c.title}</span> <em>{CATEGORIES[c.category]}</em>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
        {course.rejected.length > 0 && (
          <p className="local-note">
            {course.rejected.length} case{course.rejected.length === 1 ? '' : 's'} couldn't be loaded and {course.rejected.length === 1 ? 'is' : 'are'} not listed.
          </p>
        )}
        <div className="sp-foot">
          <button className="ghost" onClick={() => navigate('/')}>
            Main menu
          </button>
          <button className="ghost" onClick={() => setTips({})}>
            Tips
          </button>
          <VersionTag />
        </div>
      </div>
      {tips && <SoloTips onClose={closeTips} closeLabel={tips.then ? 'Got it, start the case' : 'Got it'} />}
    </div>
  );
}
