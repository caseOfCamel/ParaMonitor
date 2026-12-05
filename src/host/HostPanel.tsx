import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { RHYTHM_LIST, rhythmInfo } from '../shared/rhythms';
import { ALL_VISIBLE, NONE_VISIBLE, TIME_LIMIT_MS, clockElapsed, defaultScenario, effectiveState } from '../shared/scenario';
import { initialCourse, loadCourse, rememberCourse, COURSE_CODE_KEY, type Course } from '../cases/loadCourse';
import type { CaseFile } from '../cases/types';
import { LabScenarios } from './LabScenarios';
import { CaseSheet } from './CaseSheet';
import { caseState, loadLoadedCase, saveLoadedCase, stateCapno, stateVitals, type LoadedCase } from './labCase';
import { useMediaQuery } from './useMediaQuery';
import { DeviceAudio } from '../audio/audio';
import { useTimeUp } from '../audio/useTimeUp';
import type { Conversion, LogEvent, Member, RhythmId, Scenario, ShockDecision, VitalKey, Vitals } from '../shared/types';
import type { NewEvent, SyncBackend } from '../sync/backend';
import { downloadText, eventClock, eventsToCsv, fmtElapsed, timeToFirstShock } from '../log/csv';
import { JoinQr } from './JoinQr';
import { Collapsible } from './Collapsible';
import { navigate } from '../nav';
import { LogoMark } from '../components/Logo';
import { VersionTag } from '../components/VersionTag';
import { PROCEDURES, doneProcedures, visibilityFor, type Procedure } from '../shared/procedures';
import { BUILT_IN_PRESETS, loadUserPresets, presetFromScenario, saveUserPresets, type Preset } from './presets';
import { NotesCard } from './NotesCard';
import { chronological, loadNotes, noteDetail, saveNotes, type Note } from './notes';
import { useFitHeight } from './useFitHeight';
import { forgetRoom } from './myRooms';
import { clampToField, vitalsValid } from './vitalsInput';

interface Props {
  backend: SyncBackend;
  code: string;
}

const NEEDS: Record<VitalKey, string> = {
  hr: 'Defib pads, 3-lead ECG or SpO2 probe',
  spo2: 'SpO2 probe on',
  sys: 'BP cuff on',
  dia: 'BP cuff on',
  rr: 'EtCO2 line connected',
  etco2: 'EtCO2 line connected',
  temp: 'Temp probe on',
};

const VITAL_FIELDS: { key: VitalKey; label: string; unit: string; min: number; max: number; step: number }[] = [
  { key: 'hr', label: 'HR', unit: 'bpm', min: 0, max: 250, step: 1 },
  { key: 'spo2', label: 'SpO2', unit: '%', min: 0, max: 100, step: 1 },
  { key: 'sys', label: 'BP systolic', unit: 'mmHg', min: 0, max: 260, step: 1 },
  { key: 'dia', label: 'BP diastolic', unit: 'mmHg', min: 0, max: 160, step: 1 },
  { key: 'rr', label: 'Resp rate', unit: '/min', min: 0, max: 60, step: 1 },
  { key: 'etco2', label: 'EtCO2', unit: 'mmHg', min: 0, max: 100, step: 1 },
  { key: 'temp', label: 'Temp', unit: '°C', min: 30, max: 43, step: 0.1 },
];

const DECISION_LABEL: Record<ShockDecision, string> = { follow: 'Follow rhythm', random: 'Random', shock: 'Shock', noShock: 'No shock' };

type PhoneTab = 'patient' | 'case' | 'notes' | 'setup';
const PHONE_TABS: { id: PhoneTab; label: string }[] = [
  { id: 'patient', label: 'Patient' },
  { id: 'case', label: 'Case' },
  { id: 'notes', label: 'Notes' },
  { id: 'setup', label: 'Setup' },
];

const roundVitals = (v: Vitals): Vitals => ({
  hr: Math.round(v.hr), spo2: Math.round(v.spo2), sys: Math.round(v.sys), dia: Math.round(v.dia),
  rr: Math.round(v.rr), etco2: Math.round(v.etco2), temp: Math.round(v.temp * 10) / 10,
});

export function HostPanel({ backend, code }: Props) {
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [conversion, setConversion] = useState<Conversion | null>(null);
  const [members, setMembers] = useState<Record<string, Member>>({});
  const [events, setEvents] = useState<LogEvent[]>([]);
  const [now, setNow] = useState(backend.serverNow());
  const [staged, setStaged] = useState<Vitals | null>(null);
  const [trendSec, setTrendSec] = useState(0);
  const [keepHr, setKeepHr] = useState(false);
  const [userPresets, setUserPresets] = useState<Preset[]>(loadUserPresets);
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  // instructor notes live on this device only (never Firebase, never shown to learners)
  const [notes, setNotesState] = useState<Note[]>(() => loadNotes(code));
  const setNotes = (next: Note[]) => {
    setNotesState(next);
    saveNotes(code, next);
  };
  // lab scenarios: the course unlocks on this device; the loaded case is this instructor's only
  const [course, setCourse] = useState<Course>(initialCourse);
  const [loaded, setLoadedState] = useState<LoadedCase | null>(() => loadLoadedCase(code));
  const setLoaded = (c: LoadedCase | null) => {
    setLoadedState(c);
    saveLoadedCase(code, c);
  };
  // what a one-off Shock / No shock pick goes back to
  const baseDecision = useRef<ShockDecision>(loadLoadedCase(code) ? 'follow' : 'random');
  const phone = useMediaQuery('(max-width: 699px)');
  const [tab, setTab] = useState<PhoneTab>('case');
  const feedRef = useFitHeight({ minWidth: 1000 });
  const scenarioRef = useRef<Scenario | null>(null);
  scenarioRef.current = scenario;

  useEffect(() => backend.subscribeRoom(code, (s) => {
    setScenario(s.scenario);
    setConversion(s.conversion);
  }), [backend, code]);
  useEffect(() => backend.subscribeMembers(code, setMembers), [backend, code]);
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
  useEffect(() => backend.subscribeEvents(code, setEvents), [backend, code]);

  // A one-off Shock / No shock pick goes back to Random (or Follow rhythm, with a lab scenario)
  // once a learner's analysis has used it.
  useEffect(() => {
    const s = scenarioRef.current;
    if (!s || s.shockDecision === 'random' || s.shockDecision === 'follow') return;
    const used = events.some((e) => e.type === 'analysis' && e.at > s.shockDecisionSetAt && !/motion/i.test(e.detail));
    if (used) {
      const next = { ...s, shockDecision: baseDecision.current, shockDecisionSetAt: backend.serverNow() };
      setScenario(next);
      void backend.writeScenario(code, next);
    }
  }, [events, backend, code]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(backend.serverNow()), 500);
    return () => window.clearInterval(id);
  }, [backend]);

  // the instructor hears the 12:00 "Time's up" too (audio unlocks on the first tap)
  const audio = useMemo(() => new DeviceAudio(), []);
  useEffect(() => () => audio.dispose(), [audio]);
  useTimeUp(scenario, now, audio);

  const eff = useMemo(() => (scenario ? effectiveState(scenario, conversion, now) : null), [scenario, conversion, now]);

  // Staged vitals follow the scenario target until the instructor edits them.
  useEffect(() => {
    if (scenario && !staged) setStaged(roundVitals(scenario.vitals));
  }, [scenario, staged]);

  if (!scenario || !eff || !staged) return <div className="host-loading">Loading room {code}…</div>;

  const cases = course.status === 'ready' ? course.course.cases : [];
  const unlocked = course.status === 'ready';
  const caseFile: CaseFile | null = (loaded && cases.find((c) => c.id === loaded.id)) || null;

  const hostLog = (ev: Omit<NewEvent, 'who' | 'role'>) => {
    const s = scenarioRef.current;
    const clock = s ? clockElapsed(s, backend.serverNow()) : undefined;
    void backend.pushEvent(code, { who: 'Instructor', role: 'host', clock, ...ev }).catch(() => undefined);
  };

  const write = (patch: Partial<Scenario>) => {
    const cur = scenarioRef.current!;
    const next = { ...cur, ...patch };
    // the log entry written right after this change must see the new clock
    scenarioRef.current = next;
    setScenario(next);
    void backend.writeScenario(code, next);
  };

  const currentVitals = () => {
    const s = scenarioRef.current!;
    return effectiveState(s, conversion, backend.serverNow()).vitals;
  };

  const setRhythm = (r: RhythmId) => {
    const t = backend.serverNow();
    const info = rhythmInfo(r);
    const patch: Partial<Scenario> = { rhythm: r, rhythmSetAt: t };
    if (!keepHr) {
      const from = currentVitals();
      const vitals = { ...scenario.vitals, hr: info.defaultHr };
      patch.vitals = vitals;
      patch.vitalsFrom = { ...from, hr: info.defaultHr };
      patch.trendStartAt = t;
      patch.trendDurationMs = 0;
      setStaged(roundVitals({ ...staged, hr: info.defaultHr }));
    }
    write(patch);
    hostLog({ type: 'rhythm', detail: `Rhythm set: ${info.label}`, rhythm: r });
  };

  const applyVitals = (seconds: number, v: Vitals = staged) => {
    if (!vitalsValid(v)) return;
    const t = backend.serverNow();
    // a state picked on the Case sheet brings its rhythm and capnography with it
    if (caseFile && loaded && loaded.stateId !== loaded.applied) {
      const st = caseState(caseFile, loaded.stateId);
      const rhythmChanges = st.rhythm !== eff.rhythm;
      write({
        vitalsFrom: currentVitals(),
        vitals: { ...v },
        capnoShape: stateCapno(caseFile, st.id),
        // a new rhythm restarts like a preset (a pulseless one hides HR, SpO2 and BP again)
        ...(rhythmChanges ? { rhythm: st.rhythm, rhythmSetAt: t, trendStartAt: t } : { trendStartAt: Math.max(t, scenario.rhythmSetAt + 1) }),
        trendDurationMs: seconds * 1000,
      });
      setLoaded({ ...loaded, applied: st.id });
      hostLog({
        type: rhythmChanges ? 'rhythm' : 'vitals',
        detail: `Case state: ${st.label}${rhythmChanges ? `, rhythm ${rhythmInfo(st.rhythm).label}` : ''}. ${seconds > 0 ? `Trend over ${seconds}s to` : 'Set'} HR ${v.hr}, SpO2 ${v.spo2}, BP ${v.sys}/${v.dia}, RR ${v.rr}, EtCO2 ${v.etco2}, T ${v.temp}`,
        ...(rhythmChanges ? { rhythm: st.rhythm } : {}),
      });
      return;
    }
    // Always after the last rhythm / preset change, so these vitals count as the instructor's own
    // (they then override a pulseless preset such as VSA), even if the clock offset shifted.
    const start = Math.max(t, scenario.rhythmSetAt + 1);
    write({ vitalsFrom: currentVitals(), vitals: { ...v }, trendStartAt: start, trendDurationMs: seconds * 1000 });
    hostLog({
      type: 'vitals',
      detail: `${seconds > 0 ? `Trend over ${seconds}s to` : 'Set'} HR ${v.hr}, SpO2 ${v.spo2}, BP ${v.sys}/${v.dia}, RR ${v.rr}, EtCO2 ${v.etco2}, T ${v.temp}`,
    });
  };

  const done = doneProcedures(scenario.visibility);
  const setProcedure = (p: Procedure, on: boolean) => {
    const next = on ? [...done, p.id] : done.filter((d) => d !== p.id);
    write({ visibility: visibilityFor(next) });
    hostLog({ type: 'visibility', detail: `${p.label}: ${on ? 'yes' : 'removed'}` });
  };

  const setAllProcedures = (on: boolean) => {
    write({ visibility: on ? { ...ALL_VISIBLE } : { ...NONE_VISIBLE } });
    hostLog({ type: 'visibility', detail: on ? 'All sensors attached' : 'All sensors removed' });
  };

  const setDecision = (d: ShockDecision) => {
    if (d === 'random' || d === 'follow') baseDecision.current = d;
    write({ shockDecision: d, shockDecisionSetAt: backend.serverNow() });
    hostLog({ type: 'scenario', detail: `Next analysis: ${d === 'random' ? 'random' : d === 'follow' ? 'follows the rhythm' : d === 'shock' ? 'shock advised' : 'no shock advised'}` });
  };

  const loadCase = (file: CaseFile) => {
    const t = backend.serverNow();
    const s0 = file.states[0];
    const vitals = stateVitals(file, s0.id);
    baseDecision.current = 'follow';
    write({
      rhythm: s0.rhythm,
      rhythmSetAt: t,
      capnoShape: stateCapno(file, s0.id),
      vitals: { ...vitals },
      vitalsFrom: { ...vitals },
      trendStartAt: t,
      trendDurationMs: 0,
      // a case starts the patient fresh: no procedures done yet
      visibility: { ...NONE_VISIBLE },
      artifact: 'none',
      shockDecision: 'follow',
      shockDecisionSetAt: t,
      shockPlan: { ...scenario.shockPlan, mode: 'stay' },
    });
    setStaged(roundVitals(vitals));
    setLoaded({ id: file.id, variation: null, stateId: s0.id, applied: s0.id });
    hostLog({ type: 'scenario', detail: `Lab scenario loaded: ${file.id} ${file.title}`, rhythm: s0.rhythm });
    if (phone) setTab('case');
  };

  /** A state button on the Case sheet: fills the sliders; nothing reaches learners until Apply. */
  const pickState = (id: string) => {
    if (!caseFile || !loaded) return;
    setStaged(roundVitals(stateVitals(caseFile, id)));
    setLoaded({ ...loaded, stateId: id });
  };

  const unlockCourse = (c: string) => setCourse({ status: 'loading', code: c });
  const forgetCourse = () => {
    if (!window.confirm('Forget the course code on this device? Solo practice on this device will ask for it again too.')) return;
    localStorage.removeItem(COURSE_CODE_KEY);
    setCourse({ status: 'none' });
    setLoaded(null);
    baseDecision.current = 'random';
  };

  const loadPreset = (p: Preset) => {
    const t = backend.serverNow();
    const { visibility: _ignored, ...body } = p.body;
    void _ignored;
    write({
      ...body,
      vitals: { ...body.vitals },
      vitalsFrom: { ...body.vitals },
      // a preset starts the patient fresh: no procedures done yet
      visibility: { ...NONE_VISIBLE },
      shockPlan: { ...body.shockPlan },
      shockDecisionSetAt: t,
      rhythmSetAt: t,
      trendStartAt: t,
      trendDurationMs: 0,
    });
    setStaged(roundVitals(p.body.vitals));
    hostLog({ type: 'scenario', detail: `Preset loaded: ${p.name}`, rhythm: p.body.rhythm });
  };

  const savePreset = () => {
    const name = window.prompt('Preset name', `${rhythmInfo(scenario.rhythm).short} scenario`);
    if (!name) return;
    const next = [...userPresets, presetFromScenario(name, { ...scenario, vitals: staged })];
    setUserPresets(next);
    saveUserPresets(next);
  };

  const deletePreset = (id: string) => {
    const next = userPresets.filter((p) => p.id !== id);
    setUserPresets(next);
    saveUserPresets(next);
  };

  const startClock = () => {
    if (scenario.clockRunning) return;
    const t = backend.serverNow();
    // carry on from where it was paused
    write({ startedAt: t - (scenario.pausedAt - scenario.startedAt), clockRunning: true });
    hostLog({ type: 'scenario', detail: scenario.pausedAt > scenario.startedAt ? 'Scenario clock resumed' : 'Scenario clock started' });
  };
  const pauseClock = () => {
    if (!scenario.clockRunning) return;
    write({ pausedAt: backend.serverNow(), clockRunning: false });
    hostLog({ type: 'scenario', detail: 'Scenario clock paused' });
  };
  const endSession = async () => {
    hostLog({ type: 'scenario', detail: 'Session ended by instructor' });
    saveNotes(code, []);
    saveLoadedCase(code, null);
    forgetRoom(code);
    // leave first, so this page doesn't flash "room does not exist" while the room is deleted
    navigate('/');
    await backend.endRoom(code).catch(() => undefined);
  };

  /**
   * Reset: back to how a new room starts (clock stopped at 00:00, default vitals and rhythm, no
   * procedures) and the instructor notes cleared.
   */
  const resetScenario = () => {
    if (
      notes.length > 0 &&
      !window.confirm(`Reset the scenario? This also clears your ${notes.length} instructor note${notes.length === 1 ? '' : 's'}. Copy or download them first if you need them.`)
    )
      return;
    setNotes([]);
    const t = backend.serverNow();
    const fresh = defaultScenario(t);
    // the device skin is the instructor's choice of monitor, not part of the patient
    write({ ...fresh, skin: scenario.skin, resetAt: t });
    setStaged(roundVitals(fresh.vitals));
    setLoaded(null);
    baseDecision.current = 'random';
    hostLog({ type: 'scenario', detail: 'Scenario reset: clock 00:00, vitals, rhythm, procedures and settings reset' });
  };

  const undoEdits = () => {
    setStaged(roundVitals(eff.vitals));
    if (loaded && loaded.applied && loaded.stateId !== loaded.applied) setLoaded({ ...loaded, stateId: loaded.applied });
  };

  // which procedure puts each vital on the learner monitor
  const vis = scenario.visibility;
  const onMonitor = (k: VitalKey) =>
    ({ hr: vis.hr || vis.ecg || vis.pads, spo2: vis.spo2, sys: vis.nibp, dia: vis.nibp, rr: vis.rr, etco2: vis.etco2, temp: vis.temp })[k];

  // the sliders differ from what the monitor is heading to: remind the instructor to apply
  const statePending = !!(caseFile && loaded && loaded.stateId !== loaded.applied);
  const pendingRhythm = statePending ? caseState(caseFile!, loaded!.stateId).rhythm : null;
  const vitalsPending = statePending || VITAL_FIELDS.some((f) => Math.abs(staged[f.key] - scenario.vitals[f.key]) > 0.01);

  const joinUrl = `${location.origin}${location.pathname}#/join/${code}`;
  const ttfs = timeToFirstShock(events, scenario.startedAt, scenario.resetAt);
  const memberList = Object.entries(members).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
  const shocks = events.filter((e) => e.type === 'shock').length;

  const vitalsCard = (
    <section className="card primary-card">
      <h2>Vitals</h2>
      <div className="vitals-table">
        {VITAL_FIELDS.map((f) => (
          <Fragment key={f.key}>
            <div className="vital-row">
              <span className="v-label">{f.label}</span>
              <input
                type="range"
                min={f.min}
                max={f.max}
                step={f.step}
                value={staged[f.key]}
                onChange={(e) => setStaged({ ...staged, [f.key]: Number(e.target.value) })}
              />
              <NumField
                className="v-num"
                label={f.label}
                min={f.min}
                max={f.max}
                step={f.step}
                value={staged[f.key]}
                onCommit={(n) => setStaged({ ...staged, [f.key]: n })}
                onEnter={(n) => applyVitals(0, { ...staged, [f.key]: n })}
              />
              <span className="v-unit">{f.unit}</span>
              {onMonitor(f.key) ? (
                <span className="v-live" title="Live value on the monitor">
                  {f.key === 'temp' ? eff.vitals[f.key].toFixed(1) : Math.round(eff.vitals[f.key])}
                </span>
              ) : (
                <span className="v-live off" title={`Not on the learner monitor yet: tick ${NEEDS[f.key]} under Procedures completed`}>
                  off
                </span>
              )}
            </div>
            {f.key === 'etco2' && (
              <label className="check shark-fin" title="Shark-fin capnography waveform (bronchospasm, e.g. asthma or COPD). Applies straight away.">
                <input
                  type="checkbox"
                  checked={scenario.capnoShape === 'bronchospasm'}
                  onChange={(e) => {
                    const fin = e.target.checked;
                    write({ capnoShape: fin ? 'bronchospasm' : 'normal' });
                    hostLog({ type: 'scenario', detail: `Capnography: ${fin ? 'shark fin (bronchospasm)' : 'normal'}` });
                  }}
                />{' '}
                Shark-fin capnography
              </label>
            )}
          </Fragment>
        ))}
      </div>
      <div className="row apply">
        <button className={`primary ${vitalsPending ? 'pending' : ''}`} onClick={() => applyVitals(0)} disabled={!vitalsValid(staged)}>
          Apply now
        </button>
        <button onClick={() => applyVitals(trendSec || 30)} disabled={!vitalsValid(staged)}>
          Trend over
        </button>
        <input type="number" min={5} max={600} value={trendSec || 30} onChange={(e) => setTrendSec(Number(e.target.value))} className="v-num" aria-label="Trend seconds" />
        <span>s</span>
        <button className="ghost" onClick={undoEdits} title="Undo slider edits: put the sliders back to the live values">
          Undo edits
        </button>
      </div>
      {!vitalsValid(staged) && <p className="pending-note">BP diastolic must be lower than systolic.</p>}
      {vitalsPending && vitalsValid(staged) && (
        <p className="pending-note">
          Not on the monitor yet: press Apply now (or Enter) to send these vitals.
          {pendingRhythm && pendingRhythm !== eff.rhythm && ` The rhythm also changes to ${rhythmInfo(pendingRhythm).label}.`}
        </p>
      )}
    </section>
  );
  const proceduresCard = (
    <section className="card primary-card">
      <h2>
        Procedures completed
        <span className="mini">
          <button onClick={() => setAllProcedures(true)}>All</button>
          <button onClick={() => setAllProcedures(false)}>None</button>
        </span>
      </h2>
      <div className="vis-grid">
        {PROCEDURES.map((p) => {
          const isOn = done.includes(p.id);
          return (
            <label key={p.id} className={`toggle ${isOn ? 'on' : ''}`} title={`Shows: ${p.hint}`}>
              <input type="checkbox" checked={isOn} onChange={(e) => setProcedure(p, e.target.checked)} />
              <span className="tg-label">{p.label}</span>
            </label>
          );
        })}
      </div>
    </section>
  );
  const presetsCard = (
    <Collapsible title="Scenario presets" summary={<span className="muted">{BUILT_IN_PRESETS.length + userPresets.length} saved</span>}>
      <div className="presets">
        {[...BUILT_IN_PRESETS, ...userPresets].map((p) => (
          <div key={p.id} className="preset">
            <button onClick={() => loadPreset(p)} title={p.note}>
              <span className="preset-name">{p.name}</span>
            </button>
            {!p.builtIn && (
              <button className="ghost" title="Delete preset" onClick={() => deletePreset(p.id)}>
                ✕
              </button>
            )}
          </div>
        ))}
      </div>
      <button onClick={savePreset}>Save current as preset</button>
    </Collapsible>
  );
  const notesCard = (
    <NotesCard
      code={code}
      notes={notes}
      clockMs={clockElapsed(scenario, now)}
      stampNow={() => {
        const at = backend.serverNow();
        return { at, clockMs: clockElapsed(scenarioRef.current!, at) };
      }}
      onAdd={(n) => setNotes([...notes, n])}
      onDelete={(id) => setNotes(notes.filter((n) => n.id !== id))}
    />
  );
  const brandCard = (
    <section className="card primary-card">
      <h2>Monitor Brand</h2>
      <div className="seg big">
        <button className={scenario.skin === 'xseries' ? 'on' : ''} onClick={() => write({ skin: 'xseries' })}>
          ZOLL X-Series
        </button>
        <button className={scenario.skin === 'lp15' ? 'on' : ''} onClick={() => write({ skin: 'lp15' })}>
          LifePak 15
        </button>
      </div>
    </section>
  );
  const learnersCard = (
    <section className="card">
      <h2>
        Learners
        <span className="muted">{memberList.filter(([, m]) => m.online).length} online</span>
      </h2>
      <ul className="members">
        {memberList.length === 0 && <li className="muted">No one has joined yet.</li>}
        {memberList.map(([uid, m]) => (
          <li key={uid}>
            <span className={`dot ${m.online ? 'on' : ''}`} /> {m.name}
          </li>
        ))}
      </ul>
    </section>
  );
  const shockCard = (
    <Collapsible
      title="Shock settings"
      summary={
        <span className="muted">
          Next: {DECISION_LABEL[scenario.shockDecision]} · {scenario.shockPlan.mode === 'stay' ? 'Stay in rhythm' : `Convert to ${rhythmInfo(scenario.shockPlan.toRhythm).short}`}
        </span>
      }
    >
      <div className="field">
        <span className="field-label">Next Analyze</span>
        <div className="seg">
          {(['follow', 'random', 'shock', 'noShock'] as const).map((o) => (
            <button key={o} className={scenario.shockDecision === o ? 'on' : ''} onClick={() => setDecision(o)}>
              {DECISION_LABEL[o]}
            </button>
          ))}
        </div>
        {scenario.shockDecision === 'follow' && <span className="hint-line">Shock for VF and pulseless VT, no shock for other rhythms.</span>}
        {(scenario.shockDecision === 'shock' || scenario.shockDecision === 'noShock') && <span className="hint-line">Next Analyze only, then back to {DECISION_LABEL[baseDecision.current]}.</span>}
      </div>
      <div className="field">
        <span className="field-label">After a shock</span>
        <div className="seg">
          <button className={scenario.shockPlan.mode === 'stay' ? 'on' : ''} onClick={() => write({ shockPlan: { ...scenario.shockPlan, mode: 'stay' } })}>
            Stay in rhythm
          </button>
          <button className={scenario.shockPlan.mode === 'convert' ? 'on' : ''} onClick={() => write({ shockPlan: { ...scenario.shockPlan, mode: 'convert' } })}>
            Convert
          </button>
        </div>
      </div>
      {scenario.shockPlan.mode === 'convert' && (
        <div className="row">
          <label>
            to
            <select
              value={scenario.shockPlan.toRhythm}
              onChange={(e) => {
                const r = e.target.value as RhythmId;
                write({ shockPlan: { ...scenario.shockPlan, toRhythm: r, toHr: rhythmInfo(r).defaultHr } });
              }}
            >
              {RHYTHM_LIST.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            HR
            <NumField
              className="v-num"
              label="HR after conversion"
              min={0}
              max={250}
              step={1}
              value={scenario.shockPlan.toHr}
              onCommit={(n) => {
                if (n !== scenario.shockPlan.toHr) write({ shockPlan: { ...scenario.shockPlan, toHr: n } });
              }}
              live={false}
            />
          </label>
        </div>
      )}
    </Collapsible>
  );
  const rhythmCard = (
    <Collapsible
      title="Rhythm"
      summary={
        <>
          <b>{rhythmInfo(eff.rhythm).label}</b>
          {eff.converted && <span className="badge">converted by shock</span>}
          {!eff.hasPulse && <span className="badge danger">no pulse</span>}
        </>
      }
    >
      <div className="rhythm-grid">
        {RHYTHM_LIST.map((r) => (
          <button key={r.id} className={`rhythm-btn ${eff.rhythm === r.id ? 'on' : ''} ${r.shockable ? 'shockable' : ''}`} onClick={() => setRhythm(r.id)}>
            {r.short}
          </button>
        ))}
      </div>
      <label className="check">
        <input type="checkbox" checked={keepHr} onChange={(e) => setKeepHr(e.target.checked)} /> Keep current HR when changing rhythm
      </label>
      <div className="row">
        <label>
          ECG amplitude <b>{scenario.amplitude.toFixed(1)}×</b>
          <input type="range" min={0.2} max={2} step={0.1} value={scenario.amplitude} onChange={(e) => write({ amplitude: Number(e.target.value) })} />
        </label>
      </div>
    </Collapsible>
  );
  const logCard = (
    <Collapsible
      title="Event log"
      defaultOpen
      summary={
        <span className="muted">
          {shocks} shock{shocks === 1 ? '' : 's'} · first {ttfs == null ? '—' : fmtElapsed(ttfs)}
        </span>
      }
    >
      <div className="row">
        <button className="primary" onClick={() => downloadText(`par2monitor-${code}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`, eventsToCsv(events, scenario.startedAt, chronological(notes).map((n) => ({ at: n.at, clockMs: n.clockMs, detail: noteDetail(n) })), scenario.resetAt))}>
          Export CSV
        </button>
        <button
          className="ghost"
          onClick={() => {
            if (window.confirm('Clear the event log for this room?')) void backend.clearEvents(code);
          }}
        >
          Clear log
        </button>
      </div>
      <ol className="feed" ref={feedRef}>
        {[...events].reverse().map((e, i) => (
          <li key={`${e.at}-${i}`} className={`ev ev-${e.type} ev-by-${e.role}`}>
            <span className="ev-t">{fmtElapsed(eventClock(e, scenario.startedAt))}</span>
            <span className="ev-who">{e.who}</span>
            <span className="ev-d">{e.detail}</span>
          </li>
        ))}
      </ol>
    </Collapsible>
  );
  const labCard = (
    <LabScenarios
      course={course}
      loaded={caseFile}
      stateLabel={caseFile && loaded ? caseState(caseFile, loaded.applied ?? loaded.stateId).label : null}
      onUnlock={unlockCourse}
      onForget={forgetCourse}
      onLoad={loadCase}
      onUnload={() => setLoaded(null)}
    />
  );
  const caseSheet = caseFile && loaded && (
    <CaseSheet
      file={caseFile}
      variation={loaded.variation}
      stateId={loaded.stateId}
      appliedStateId={loaded.applied}
      onPickState={pickState}
      onVariation={(v) => setLoaded({ ...loaded, variation: v })}
      quickApply={phone ? { pending: vitalsPending && vitalsValid(staged), trendSec: trendSec || 30, onApply: () => applyVitals(0), onTrend: () => applyVitals(trendSec || 30) } : undefined}
    />
  );
  const noCaseYet = unlocked && !caseSheet && (
    <section className="card case-sheet-empty">
      <h2>Case sheet</h2>
      <p className="muted">Load a lab scenario to see its dispatch, findings and patient states here.</p>
    </section>
  );

  // Every card has a fixed key, so moving it between columns or tabs never mixes up card state.
  const cardsById: Record<string, ReactNode> = {
    vitals: vitalsCard,
    procedures: proceduresCard,
    presets: presetsCard,
    notes: notesCard,
    brand: brandCard,
    learners: learnersCard,
    shock: shockCard,
    rhythm: rhythmCard,
    log: logCard,
    lab: labCard,
    sheet: caseSheet || noCaseYet,
  };
  // Without the course code: the original layout. With it: lab scenarios in the middle, no presets.
  const columns: string[][] = unlocked
    ? [
        ['vitals', 'procedures', 'shock', 'rhythm'],
        ['lab', 'sheet'],
        ['learners', 'brand', 'notes', 'log'],
      ]
    : [
        ['vitals', 'procedures', 'lab', 'presets'],
        ['notes'],
        ['brand', 'learners', 'shock', 'rhythm', 'log'],
      ];
  const tabs: Record<PhoneTab, string[]> = {
    patient: ['vitals', 'procedures'],
    case: unlocked ? ['lab', 'sheet'] : ['lab', 'presets'],
    notes: ['notes', 'log'],
    setup: ['learners', 'brand', 'shock', 'rhythm'],
  };

  return (
    <div className={`host ${phone ? 'host-phone' : ''}`} onPointerDown={() => audio.unlock()}>
      <header className="host-head">
        <div className="host-brand">
          <LogoMark size={46} title="PAR2Monitor" />
          <div>
            <div className="host-title">
              Instructor panel <VersionTag />
            </div>
            <div className="host-sub">Training simulator. Not for clinical use.</div>
          </div>
        </div>
        <div className="host-code" title="Learners enter this code">
          <span>Room code</span>
          <b>{code}</b>
        </div>
        <JoinQr url={joinUrl} code={code} />
        <div className="host-join">
          <input readOnly value={joinUrl} onFocus={(e) => e.currentTarget.select()} />
          <button
            onClick={() => {
              void navigator.clipboard?.writeText(joinUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <a href={`#/join/${code}`} target="_blank" rel="noreferrer">
            Open learner view
          </a>
        </div>
        <div className="host-clock">
          <span>Scenario clock</span>
          <b className={`${scenario.clockRunning ? '' : 'paused'} ${clockElapsed(scenario, now) >= TIME_LIMIT_MS ? 'time-up' : ''}`} title="Time's up sounds at 12:00">
            {fmtElapsed(clockElapsed(scenario, now))}
          </b>
          <button className="primary" onClick={startClock} disabled={scenario.clockRunning}>
            Start timer
          </button>
          <button onClick={pauseClock} disabled={!scenario.clockRunning}>
            Pause timer
          </button>
          <button onClick={resetScenario} title="Reset the clock, vitals, rhythm, procedures, settings and instructor notes, and turn learner monitors off">
            Reset
          </button>
        </div>
        <div className="host-end">
          {confirmEnd ? (
            <>
              <span>
                End for all learners?
                {events.length > 0 || notes.length > 0 ? ` Export the CSV${notes.length > 0 ? ' or notes' : ''} first if you need ${notes.length > 0 ? 'them' : 'it'}.` : ''}
              </span>
              <button className="danger" onClick={() => void endSession()}>
                End session
              </button>
              <button onClick={() => setConfirmEnd(false)}>Cancel</button>
            </>
          ) : (
            <button className="danger-outline" onClick={() => setConfirmEnd(true)} title="End this session and go back to the main menu">
              Main menu
            </button>
          )}
        </div>
      </header>

      {phone ? (
        <>
          {PHONE_TABS.map((t) => (
            <div key={t.id} className="host-tab-pane" hidden={tab !== t.id}>
              {tabs[t.id].map((id) => (
                <Fragment key={id}>{cardsById[id]}</Fragment>
              ))}
            </div>
          ))}
          <nav className="host-tabbar" aria-label="Instructor sections">
            {PHONE_TABS.map((t) => (
              <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => { setTab(t.id); window.scrollTo(0, 0); }}>
                {t.label}
                {t.id === 'patient' && vitalsPending && <span className="tab-dot" title="Vitals not applied yet" />}
                {t.id === 'notes' && notes.length > 0 && <span className="tab-count">{notes.length}</span>}
              </button>
            ))}
          </nav>
        </>
      ) : (
        <div className={`host-grid ${unlocked ? 'lab' : ''}`}>
          {columns.map((col, i) => (
            <div key={i} className="host-col">
              {col.map((id) => (
                <Fragment key={id}>{cardsById[id]}</Fragment>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * A number box that can be cleared and retyped: while typing, only in-range values reach the
 * slider (`live`); Enter or leaving the box commits the value, clamped to the range. An empty box
 * puts the last value back instead of sending 0.
 */
function NumField({
  value, min, max, step, onCommit, onEnter, className, label, live = true,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onCommit: (n: number) => void;
  onEnter?: (n: number) => void;
  className?: string;
  label: string;
  live?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const parse = (t: string) => (t.trim() === '' || !Number.isFinite(Number(t)) ? null : clampToField(Number(t), min, max, step));
  const commit = () => {
    const n = text == null ? value : parse(text) ?? value;
    setText(null);
    if (n !== value) onCommit(n);
    return n;
  };
  return (
    <input
      type="number"
      className={className}
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={text ?? value}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        const n = Number(t);
        if (live && t.trim() !== '' && Number.isFinite(n) && n >= min && n <= max) onCommit(n);
      }}
      onBlur={() => commit()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          const n = commit();
          onEnter?.(n);
        }
      }}
    />
  );
}
