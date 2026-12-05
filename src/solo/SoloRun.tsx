import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ACTIONS, ASSESSMENTS, CATEGORIES, O2_IDS, QUESTIONS, type ActionId, type AssessmentId, type QuestionId } from '../cases/catalog';
import { CPAP_TITRATION, DIRECTIVES, ITEMS, type ItemId } from '../cases/directives';
import { fmtSec, RunView } from '../cases/runView';
import type { CaseFile, DirectiveAttempt, MeasuredVital, RunEvent } from '../cases/types';
import { useDevice } from '../device/useDevice';
import { rhythmAdvisory } from '../engine/analysis';
import { visibilityFor, type ProcedureId } from '../shared/procedures';
import { DEFAULT_VITALS, NONE_VISIBLE, defaultScenario, effectiveState, interpolateVitals } from '../shared/scenario';
import type { RhythmId, Scenario, SkinId, Vitals } from '../shared/types';
import { FitToScreen } from '../skins/FitToScreen';
import { LP15Skin, LP_H, LP_W } from '../skins/LP15Skin';
import { XSeriesSkin, XS_H, XS_TOP, XS_W } from '../skins/XSeriesSkin';
import { DirectiveCheck } from './DirectiveCheck';
import { DirectiveRecall } from './DirectiveRecall';
import { ExamCommand, type Pending } from './ExamCommand';
import { matchLine } from './exam/match';
import { toClause, type Value } from './exam/normalize';
import { attemptSummary, SOLO_DIRECTIVES } from './directiveForm';
import { dueHint, SENSOR_ACTIONS, SoloEngine, type Message, type Transition } from './engine';
import type { Attempt } from './SoloPage';
import { SOLO_CODE, SoloRoom } from './soloRoom';
import { SoloTips } from './SoloTips';
import { fromMonitorEvent } from './timeline';

const decisionFor = (r: RhythmId) => (rhythmAdvisory(r) === 'shock' ? 'shock' : 'noShock');

function initialScenario(file: CaseFile, skin: SkinId, now: number): Scenario {
  const s0 = file.states[0];
  const vitals = { ...DEFAULT_VITALS, ...s0.vitals } as Vitals;
  return {
    ...defaultScenario(now),
    skin,
    rhythm: s0.rhythm,
    rhythmSetAt: now,
    capnoShape: s0.capno ?? 'normal',
    vitals,
    vitalsFrom: vitals,
    trendStartAt: now,
    trendDurationMs: 0,
    visibility: { ...NONE_VISIBLE },
    shockDecision: decisionFor(s0.rhythm),
    shockDecisionSetAt: now,
  };
}

const GROUPS: { title: string; actions: ActionId[] }[] = [
  { title: 'Airway and breathing', actions: ['position', 'suction', 'clear_fbao', 'opa', 'npa', 'pocket_mask', 'bvm', 'coach_breathing'] },
  { title: 'Bleeding and trauma', actions: ['direct_pressure', 'hemostatic', 'tourniquet', 'stabilize_object', 'moist_dressing', 'eye_shield', 'splint', 'smr'] },
  { title: 'Talk, calls and transport', actions: ['introduce', 'backup', 'transport', 'notify'] },
];
const O2_DEVICES: [ActionId, string][] = [
  ['o2_nc', 'Nasal cannula'],
  ['o2_sfm', 'Simple face mask'],
  ['o2_nrb', 'Non-rebreather'],
  ['bvm', 'BVM with O2'],
];

/** Practice mode's oxygen: a device and a flow, like saying "NRB at 15 L" in Exam mode. */
function OxygenControl({ onApply, onStop }: { onApply: (id: ActionId, flow?: number) => void; onStop: () => void }) {
  const [device, setDevice] = useState<ActionId>('o2_nrb');
  const [flow, setFlow] = useState('');
  const n = Number(flow);
  return (
    <form
      className="sr-o2"
      onSubmit={(e) => {
        e.preventDefault();
        if (n > 0) onApply(device, n);
      }}
    >
      <b>Oxygen</b>
      <select value={device} onChange={(e) => setDevice(e.target.value as ActionId)} aria-label="Oxygen device">
        {O2_DEVICES.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      <label>
        <input type="number" min={1} max={25} step={1} value={flow} onChange={(e) => setFlow(e.target.value)} aria-label="Flow in L/min" placeholder="Flow" /> L/min
      </label>
      <button type="submit" disabled={!(n > 0)}>
        Apply
      </button>
      <button type="button" className="ghost" onClick={onStop}>
        Stop O2
      </button>
    </form>
  );
}

const SENSORS: ActionId[] = ['pads', 'leads', 'spo2_probe', 'bp_cuff', 'etco2_line', 'temp_probe'];
const ACTION_LABEL: Partial<Record<ActionId, string>> = { introduce: 'Introduce yourself', backup: 'Call 911 / backup', pads: 'Apply defib pads', leads: 'Attach 3-lead ECG', spo2_probe: 'Attach SpO2 probe', bp_cuff: 'Put on BP cuff', etco2_line: 'Connect EtCO2', temp_probe: 'Attach temp probe' };
const EXAM: AssessmentId[] = ['scene', 'bystanders', 'loa', 'airway', 'breathing', 'pulse', 'skin', 'shock', 'life_threats', 'gcs', 'pupils', 'auscultate', 'head_to_toe', 'wound', 'csm', 'bgl', 'gag'];
const HISTORY: QuestionId[] = Object.keys(QUESTIONS) as QuestionId[];

/** Vitals each sensor lets the student read. */
const SENSOR_READS: Partial<Record<ProcedureId, MeasuredVital[]>> = { leads: ['hr'], spo2: ['spo2', 'hr'], etco2: ['etco2', 'rr'], temp: ['temp'] };

export function SoloRun({ attempt, onEnd, onQuit }: { attempt: Attempt; onEnd: (events: RunEvent[]) => void; onQuit: () => void }) {
  const { file, variation, skin, hints, mode, exam } = attempt;
  const room = useMemo(() => new SoloRoom(initialScenario(file, skin, Date.now())), [file, skin]);
  const engine = useMemo(() => new SoloEngine(file, variation), [file, variation]);
  const view = useDevice(room, SOLO_CODE, 'Solo');
  /** Arrival at the patient: every case time counts from here. */
  const [startAt, setStartAt] = useState<number | null>(null);
  /** When the student started their CEMCAP (pre-arrival checklist), if they did. */
  const [cemcapAt, setCemcapAt] = useState<number | null>(null);
  const startRef = useRef<number | null>(null);
  const [feed, setFeed] = useState<Message[]>([]);
  const [attached, setAttached] = useState<Set<ProcedureId>>(new Set());
  const [cpr, setCpr] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [showTips, setShowTips] = useState(false);
  /** The item whose Directive check is open. */
  const [dirItem, setDirItem] = useState<ItemId | null>(null);
  /** CPAP pressure while CPAP is on. */
  const [cpapAt, setCpapAt] = useState<number | null>(null);
  const [, setVersion] = useState(0);
  /** Exam mode: steps waiting on "Did you mean". */
  const [pending, setPending] = useState<Pending[]>([]);
  const pendingId = useRef(0);
  // what's on the patient, read straight after a change (one typed line can do several things)
  const attachedRef = useRef(attached);
  const cprRef = useRef(cpr);
  const cpapRef = useRef(cpapAt);

  const tNow = useCallback(() => (startRef.current == null ? 0 : Math.max(0, Math.round((Date.now() - startRef.current) / 1000))), []);
  const say = useCallback((m: Message | null) => m && setFeed((f) => [m, ...f]), []);

  const apply = useCallback(
    (transitions: Transition[]) => {
      for (const tr of transitions) {
        const now = Date.now();
        room.update((s) => ({
          ...s,
          rhythm: tr.to.rhythm,
          rhythmSetAt: s.rhythm === tr.to.rhythm ? s.rhythmSetAt : now,
          vitalsFrom: interpolateVitals(s, now),
          vitals: engine.targetVitals(),
          trendStartAt: now,
          trendDurationMs: tr.overSec * 1000,
          capnoShape: tr.to.capno ?? file.states[0].capno ?? 'normal',
          shockDecision: decisionFor(tr.to.rhythm),
          shockDecisionSetAt: now,
        }));
        if (tr.to.update) say({ t: tr.t, kind: 'update', title: 'Patient', text: tr.to.update });
      }
    },
    [room, engine, file, say],
  );

  const current = useCallback(() => effectiveState(room.current, null, Date.now()), [room]);

  const record = useCallback(
    (ev: RunEvent) => {
      if (startRef.current == null) return;
      apply(engine.record(ev));
      const eff = current();
      say(engine.describe(ev, eff.vitals, eff.hasPulse));
      setVersion((v) => v + 1);
    },
    [apply, engine, current, say],
  );

  const measure = useCallback(
    (vitals: MeasuredVital[]) => {
      const eff = current();
      for (const v of vitals) {
        if ((v === 'hr' || v === 'spo2') && !eff.hasPulse) continue;
        const raw = eff.vitals[v];
        record({ t: tNow(), kind: 'measure', vital: v, value: v === 'temp' ? Math.round(raw * 10) / 10 : Math.round(raw) });
      }
    },
    [current, record, tNow],
  );

  // the monitor's own events (Analyze, Shock, AED prompts, NIBP readings)
  useEffect(() => room.onEvent((e) => {
    const ev = fromMonitorEvent(e, tNow());
    if (ev) record(ev);
  }), [room, record, tNow]);

  // the clock: time rules, timed updates and hints
  useEffect(() => {
    if (startAt == null) return;
    const id = window.setInterval(() => {
      const t = tNow();
      const { transitions, updates } = engine.tick(t);
      apply(transitions);
      updates.forEach(say);
      if (hints) setHint(dueHint(file.targets, new RunView(engine.c, engine.events, { o2Flow: true }), t));
    }, 1000);
    return () => window.clearInterval(id);
  }, [startAt, engine, apply, say, hints, file, tNow]);

  const startCemcap = () => setCemcapAt(Date.now());

  /** Arrive at the patient. Without a CEMCAP first, both clocks start now and the debrief flags it. */
  const begin = () => {
    const now = Date.now();
    startRef.current = now;
    setStartAt(now);
    room.update((s) => ({ ...s, clockRunning: true, startedAt: now, pausedAt: now }));
    const cemcapSec = cemcapAt == null ? null : Math.max(0, Math.round((now - cemcapAt) / 1000));
    record({ t: 0, kind: 'arrive', cemcapSec });
    say({ t: 0, kind: 'note', title: 'Patient contact', text: cemcapSec == null ? 'The clock is running. (CEMCAP wasn’t started.)' : 'The scenario clock is running.' });
  };

  const doAction = (id: ActionId) => {
    const proc = SENSOR_ACTIONS[id];
    if (proc) {
      if (attachedRef.current.has(proc)) return;
      const next = new Set(attachedRef.current).add(proc);
      attachedRef.current = next;
      setAttached(next);
      room.update((s) => ({ ...s, visibility: visibilityFor(next) }));
      record({ t: tNow(), kind: 'do', id });
      measure(SENSOR_READS[proc] ?? []);
      return;
    }
    record({ t: tNow(), kind: 'do', id });
    say({ t: tNow(), kind: 'note', title: id === 'introduce' ? 'Noted' : 'Done', text: ACTIONS[id] });
  };

  const toggleCpr = () => {
    const on = !cprRef.current;
    cprRef.current = on;
    setCpr(on);
    room.update((s) => ({ ...s, artifact: on ? 'cpr' : 'none' }));
    record({ t: tNow(), kind: 'do', id: on ? 'cpr_start' : 'cpr_stop' });
  };

  const assess = (id: AssessmentId) => {
    record({ t: tNow(), kind: 'assess', id });
    if (id === 'pulse') measure(['hr']);
    if (id === 'breathing') measure(['rr']);
  };

  const submitDirective = (check: DirectiveAttempt) => {
    const t = tNow();
    // the summary first, so the patient's response shows after it
    say({ t, kind: 'note', title: 'Directive check', text: attemptSummary(check) });
    record({ t, kind: 'directive', check });
    if (check.item === 'cpap' && check.give) {
      cpapRef.current = check.rights?.dose?.value ?? CPAP_TITRATION.start;
      setCpapAt(cpapRef.current);
    }
    setDirItem(null);
  };

  const setCpap = (value: number | null) => {
    const t = tNow();
    if (value == null) {
      record({ t, kind: 'do', id: 'cpap_off' });
      say({ t, kind: 'note', title: 'Done', text: ACTIONS.cpap_off });
    } else {
      record({ t, kind: 'do', id: 'cpap_pressure', value });
      say({ t, kind: 'note', title: 'CPAP', text: `Pressure set to ${value} cmH2O.` });
    }
    cpapRef.current = value;
    setCpapAt(value);
  };

  // ---------- oxygen ----------
  // on from the first oxygen line until "O2 stopped": a flow said on its own joins it
  const o2Open = useRef(false);
  const oxygen = (id: ActionId, flow?: number) => {
    const t = tNow();
    record({ t, kind: 'do', id, ...(flow != null ? { value: flow } : {}) });
    o2Open.current = true;
    const at = flow != null ? ` at ${flow} L/min` : '';
    say({ t, kind: 'note', title: 'Done', text: id === 'bvm' ? `${ACTIONS.bvm} with O2${at}` : id === 'o2' ? (flow != null ? `Oxygen flow set to ${flow} L/min` : ACTIONS.o2) : ACTIONS[id] + at });
  };

  // ---------- Exam mode: typed lines ----------
  const partner = (text: string): Message => ({ t: tNow(), kind: 'note', title: 'Partner', text });

  /** Does one matched step, the same way its button would. */
  const perform = (intent: string, step: { text: string; value?: Value }) => {
    const [kind, id] = intent.split(':');
    const t = tNow();
    if (kind === 'ask') return record({ t, kind: 'ask', id: id as QuestionId });
    if (kind === 'assess') return assess(id as AssessmentId);
    if (kind === 'give') return setDirItem(id as ItemId);
    const a = id as ActionId;
    const proc = SENSOR_ACTIONS[a];
    if (proc) {
      if (attachedRef.current.has(proc)) return say(partner("That's already on."));
      doAction(a);
      return say({ t, kind: 'note', title: 'Done', text: ACTIONS[a] });
    }
    if (a === 'analyze' || a === 'shock') return say(partner(`Use the ${a === 'analyze' ? 'Analyze' : 'Shock'} button on the monitor.`));
    if (a === 'cpr_start' || a === 'cpr_stop') {
      if ((a === 'cpr_start') !== cprRef.current) {
        toggleCpr();
        return say({ t, kind: 'note', title: 'Done', text: ACTIONS[a] });
      }
      return say(partner(cprRef.current ? 'CPR is already going.' : "CPR isn't running."));
    }
    if (a === 'cpap_pressure' || a === 'cpap_off') {
      const at = cpapRef.current;
      if (at == null) return say(partner("CPAP isn't on."));
      if (a === 'cpap_off') return setCpap(null);
      const down = toClause(step.text).tokens.includes('decrease');
      return setCpap(step.value?.value ?? at + (down ? -1 : 1) * CPAP_TITRATION.step);
    }
    if (O2_IDS.includes(a)) return oxygen(a, step.value && step.value.unit !== 'cmH2O' ? step.value.value : undefined);
    // a BVM with a flow (or "with oxygen") is oxygen too; a bare number is the breathing rate
    if (a === 'bvm' && step.value && (step.value.unit === 'L/min' || toClause(step.text).tokens.includes('oxygen'))) return oxygen('bvm', step.value.value);
    if (a === 'o2_stop') o2Open.current = false;
    doAction(a);
  };

  const runLine = (line: string) => {
    say({ t: tNow(), kind: 'you', title: 'You', text: line });
    const asks: Pending[] = [];
    for (const s of matchLine(line)) {
      const outcome = s.reason === 'negated' ? 'negated' : s.outcome;
      // "15 L" on its own line: the oxygen flow
      const flow = s.outcome === 'none' && s.reason !== 'negated' && s.value && (s.value.unit === 'L/min' || (!s.value.unit && o2Open.current)) ? s.value.value : null;
      if (flow != null) {
        record({ t: tNow(), kind: 'said', text: s.text, outcome: 'sure', intents: ['do:o2'] });
        oxygen('o2', flow);
        continue;
      }
      record({ t: tNow(), kind: 'said', text: s.text, outcome, intents: s.intents });
      if (s.outcome === 'sure') perform(s.intents[0], s);
      else if (s.outcome === 'close') asks.push({ id: ++pendingId.current, text: s.text, intents: s.intents, value: s.value });
      else say(partner(outcome === 'negated' ? 'Okay, holding off.' : 'Sorry, what do you want to do?'));
    }
    // a new line replaces questions left unanswered
    setPending(asks);
  };

  const choose = (p: Pending, intent: string | null) => {
    setPending((list) => list.filter((x) => x.id !== p.id));
    record({ t: tNow(), kind: 'said', text: p.text, outcome: intent ? 'chosen' : 'dismissed', intents: intent ? [intent] : p.intents });
    if (intent) perform(intent, p);
    else say(partner('Okay.'));
  };

  const end = () => {
    record({ t: tNow(), kind: 'end' });
    onEnd([...engine.events]);
  };

  const cpapBar =
    cpapAt == null ? null : (
      <div className="sr-cpap">
        <span>
          CPAP on at <b>{cpapAt} cmH2O</b>
        </span>
        <button className="small" disabled={cpapAt - CPAP_TITRATION.step < CPAP_TITRATION.start} onClick={() => setCpap(cpapAt - CPAP_TITRATION.step)}>
          −{CPAP_TITRATION.step}
        </button>
        <button className="small" onClick={() => setCpap(cpapAt + CPAP_TITRATION.step)}>
          +{CPAP_TITRATION.step}
        </button>
        <button className="small" onClick={() => setCpap(null)}>
          Remove CPAP
        </button>
      </div>
    );

  const lp = skin === 'lp15';
  const started = startAt != null;
  const clock = started ? fmtSec((view.now - startAt) / 1000) : '0:00';
  const firstAt = cemcapAt ?? startAt;
  const total = firstAt != null ? fmtSec((view.now - firstAt) / 1000) : '0:00';
  const label = mode === 'number' ? `${file.id} · ${file.title}` : `${CATEGORIES[file.category]} case`;

  return (
    <div className="solo-run" onPointerDown={() => view.actions.unlockAudio()}>
      <div className="sr-bar">
        <span className="sr-case">{label}</span>
        <span className="sr-clocks">
          <span className="sr-clock-l">Total</span>
          <span className="sr-clock sr-clock-total" aria-label="Total time, from CEMCAP">
            {total}
          </span>
          <span className="sr-clock-l">On scene</span>
          <span className="sr-clock" aria-label="Scenario clock, from arrival">
            {clock}
          </span>
        </span>
        {exam && <span className="sr-badge">Exam mode</span>}
        {hints && <span className="sr-badge">Hints on</span>}
        <button onClick={view.actions.toggleMute}>{view.muted ? 'Unmute' : 'Mute'}</button>
        <button onClick={() => setShowTips(true)} title="Tips (the clock keeps running)">
          Tips
        </button>
        {started &&
          (confirmEnd ? (
            <>
              <button className="primary" onClick={end}>
                End and debrief
              </button>
              <button onClick={() => setConfirmEnd(false)}>Keep going</button>
            </>
          ) : (
            <button onClick={() => setConfirmEnd(true)}>End scenario</button>
          ))}
        <button className="ghost" onClick={onQuit}>
          Quit
        </button>
      </div>
      <div className="sr-body">
        <div className="sr-monitor">
          {lp ? (
            <FitToScreen width={LP_W} height={LP_H}>
              <LP15Skin view={view} />
            </FitToScreen>
          ) : (
            <FitToScreen width={XS_W} height={XS_H - XS_TOP} offsetY={XS_TOP}>
              <XSeriesSkin view={view} />
            </FitToScreen>
          )}
        </div>
        <aside className="sr-panel">
          <div className="sr-dispatch">
            <h3>Dispatch</h3>
            <p>{file.dispatch}</p>
            {!started && (
              <div className="sr-start">
                {cemcapAt == null ? (
                  <button className="primary big" onClick={startCemcap}>
                    Start CEMCAP (starts the total clock)
                  </button>
                ) : (
                  <p className="sr-cemcap">✓ CEMCAP started. Say it out loud, then arrive.</p>
                )}
                <button className={`big ${cemcapAt != null ? 'primary' : ''}`} onClick={begin}>
                  Arrive at the patient (starts the scenario clock)
                </button>
                <p className="sr-note">Anything timed in the case counts from arrival.</p>
              </div>
            )}
          </div>
          {started && (
            <>
              {/* stays in view while the student scrolls the buttons, so every answer is seen */}
              <div className="sr-sticky">
                {hint && <div className="sr-hint">Hint: {hint}</div>}
                <div className="sr-feed" aria-live="polite">
                  {feed.map((m, i) => (
                    <div key={feed.length - i} className={`sr-msg sr-msg-${m.kind}`}>
                      <span className="sr-t">{fmtSec(m.t)}</span> <b>{m.title}:</b> {m.text}
                    </div>
                  ))}
                </div>
                {exam && <ExamCommand onLine={runLine} pending={pending} onChoose={choose} />}
              </div>
              {dirItem ? (
                exam ? (
                  <DirectiveRecall key={dirItem} item={dirItem} patient={engine.c.patient} onSubmit={submitDirective} onCancel={() => setDirItem(null)} />
                ) : (
                  <DirectiveCheck key={dirItem} item={dirItem} patient={engine.c.patient} onSubmit={submitDirective} onCancel={() => setDirItem(null)} />
                )
              ) : exam ? (
                <>
                  <details open>
                    <summary>Monitor and CPR</summary>
                    <div className="sr-grid">
                      {SENSORS.map((id) => {
                        const on = attached.has(SENSOR_ACTIONS[id]!);
                        return (
                          <button key={id} className={on ? 'on' : ''} disabled={on} onClick={() => doAction(id)}>
                            {on ? `✓ ${ACTIONS[id]}` : ACTION_LABEL[id] ?? ACTIONS[id]}
                          </button>
                        );
                      })}
                      <button className={cpr ? 'on' : ''} onClick={toggleCpr}>
                        {cpr ? 'Stop CPR' : 'Start CPR'}
                      </button>
                    </div>
                    <p className="sr-note">Everything else, type it: questions, exam, treatment, medications and calls. Analyze and Shock are on the monitor.</p>
                  </details>
                  {cpapAt != null && cpapBar}
                </>
              ) : (
                <>
                <details open>
                  <summary>Assess</summary>
                  <div className="sr-grid">
                    {EXAM.map((id) => (
                      <button key={id} onClick={() => assess(id)}>
                        {ASSESSMENTS[id]}
                      </button>
                    ))}
                  </div>
                </details>
                <details>
                  <summary>Ask</summary>
                  <div className="sr-grid">
                    {HISTORY.map((id) => (
                      <button key={id} onClick={() => record({ t: tNow(), kind: 'ask', id })}>
                        {QUESTIONS[id]}
                      </button>
                    ))}
                  </div>
                </details>
                <details open>
                  <summary>Monitor and CPR</summary>
                  <div className="sr-grid">
                    {SENSORS.map((id) => {
                      const on = attached.has(SENSOR_ACTIONS[id]!);
                      return (
                        <button key={id} className={on ? 'on' : ''} disabled={on} onClick={() => doAction(id)}>
                          {on ? `✓ ${ACTIONS[id]}` : ACTION_LABEL[id] ?? ACTIONS[id]}
                        </button>
                      );
                    })}
                    <button className={cpr ? 'on' : ''} onClick={toggleCpr}>
                      {cpr ? 'Stop CPR' : 'Start CPR'}
                    </button>
                    <button onClick={() => doAction('switch_compressor')}>{ACTIONS.switch_compressor}</button>
                  </div>
                  <p className="sr-note">Analyze and Shock are on the monitor. Turn it on first.</p>
                </details>
                {GROUPS.map((g) => (
                  <details key={g.title}>
                    <summary>{g.title}</summary>
                    <div className="sr-grid">
                      {g.actions.map((id) => (
                        <button key={id} onClick={() => doAction(id)}>
                          {ACTION_LABEL[id] ?? ACTIONS[id]}
                        </button>
                      ))}
                    </div>
                    {g.title === 'Airway and breathing' && <OxygenControl onApply={oxygen} onStop={() => ((o2Open.current = false), doAction('o2_stop'))} />}
                  </details>
                ))}
                <details open={cpapAt != null}>
                  <summary>Medications and directives</summary>
                  <p className="sr-note">Each one opens a Directive check. You can check and then withhold.</p>
                  {SOLO_DIRECTIVES.map((d) => (
                    <div key={d.directive} className="sr-dir">
                      <h4>{DIRECTIVES[d.directive].label}</h4>
                      <div className="sr-grid">
                        {d.items.map((id) => (
                          <button key={id} onClick={() => setDirItem(id)}>
                            {ITEMS[id].label}…
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {cpapAt != null && cpapBar}
                </details>
                </>
              )}
            </>
          )}
        </aside>
      </div>
      {showTips && <SoloTips onClose={() => setShowTips(false)} />}
    </div>
  );
}
