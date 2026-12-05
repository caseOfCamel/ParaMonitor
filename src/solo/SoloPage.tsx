import { useCallback, useEffect, useState } from 'react';
import { CATEGORIES, type CategoryId } from '../cases/catalog';
import { normalizeAccessCode, type CourseCases } from '../cases/course';
import { COURSE_CODE_KEY, initialCourse, loadCourse, rememberCourse, type Course } from '../cases/loadCourse';
import type { CaseFile, RunEvent } from '../cases/types';
import { navigate } from '../nav';
import type { SkinId } from '../shared/types';
import type { SyncBackend } from '../sync';
import { VersionTag } from '../components/VersionTag';
import { Debrief } from './Debrief';
import { speechLocal } from './exam/speech';
import { pickRandom, pickVariation, readRecent, rememberAttempt, searchCases } from './picker';
import { SoloRun } from './SoloRun';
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

export function SoloPage({ backend }: { backend: SyncBackend }) {
  const [course, setCourse] = useState<Course>(initialCourse);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [result, setResult] = useState<{ attempt: Attempt; events: RunEvent[] } | null>(null);

  // a remembered code loads straight away
  useEffect(() => {
    if (course.status !== 'loading') return;
    let alive = true;
    void loadCourse(backend, course.code).then((c) => {
      if (!alive) return;
      rememberCourse(c);
      setCourse(c);
    });
    return () => {
      alive = false;
    };
  }, [backend, course]);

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

  if (course.status === 'ready')
    return (
      <Picker
        code={course.code}
        course={course.course}
        onStart={start}
        onChangeCode={() => {
          localStorage.removeItem(COURSE_CODE_KEY);
          setCourse({ status: 'none' });
        }}
      />
    );

  return (
    <CodeGate
      busy={course.status === 'loading'}
      error={course.status === 'error' ? course.message : null}
      onSubmit={(code) => setCourse({ status: 'loading', code })}
    />
  );
}

function CodeGate({ busy, error, onSubmit }: { busy: boolean; error: string | null; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState('');
  return (
    <div className="landing">
      <form
        className="landing-card narrow solo-gate"
        onSubmit={(e) => {
          e.preventDefault();
          const c = normalizeAccessCode(code);
          if (c) onSubmit(c);
        }}
      >
        <h2>Solo practice</h2>
        <p className="tag">Enter your course code to open the course cases. This device will remember it.</p>
        <input
          className="code-input"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Course code"
          autoCapitalize="characters"
          autoComplete="off"
          aria-label="Course code"
          disabled={busy}
        />
        <button className="primary big" type="submit" disabled={busy || !normalizeAccessCode(code)}>
          {busy ? 'Checking…' : 'Open cases'}
        </button>
        {error && <p className="error">{error}</p>}
        <button type="button" className="ghost" onClick={() => navigate('/')}>
          Main menu
        </button>
      </form>
    </div>
  );
}

function Picker({ code, course, onStart, onChangeCode }: { code: string; course: CourseCases; onStart: (a: Omit<Attempt, 'key'>) => void; onChangeCode: () => void }) {
  const [skin, setSkin] = useState<SkinId>(() => (localStorage.getItem(SKIN_KEY) === 'lp15' ? 'lp15' : 'xseries'));
  const [hints, setHints] = useState(false);
  // no default: the student picks Practice or Exam before every case
  const [exam, setExam] = useState<boolean | null>(null);
  const [q, setQ] = useState('');
  const { cases } = course;
  const go = (file: CaseFile | null, mode: PickMode) => {
    if (file && exam != null) onStart({ file, variation: pickVariation(file), mode, skin, hints: hints && !exam, exam });
  };
  const count = (cat: CategoryId) => cases.filter((c) => c.category === cat).length;
  const locked = exam == null;

  return (
    <div className="landing solo-picker-page">
      <div className="landing-card solo-picker">
        <div className="sp-head">
          <h2>Solo practice</h2>
          <span className="sp-course">
            Course <b>{code}</b> · {cases.length} case{cases.length === 1 ? '' : 's'}
            <button className="ghost small" onClick={onChangeCode}>
              Change code
            </button>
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
          <VersionTag />
        </div>
      </div>
    </div>
  );
}
