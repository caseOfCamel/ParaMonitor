import { useState } from 'react';
import { fmtSec } from '../cases/runView';
import type { CaseFile } from '../cases/types';
import { rhythmInfo } from '../shared/rhythms';
import { caseState, patientLine, ruleText, sheetAnswers, sheetFindings, stateVitals } from './labCase';

interface Props {
  file: CaseFile;
  variation: string | null;
  stateId: string;
  /** The state whose vitals are on the monitor (null: the instructor changed them since). */
  appliedStateId: string | null;
  onPickState: (id: string) => void;
  onVariation: (v: string | null) => void;
  /** Phone only: Apply now / Trend over right under the state buttons. */
  quickApply?: { pending: boolean; trendSec: number; onApply: () => void; onTrend: () => void };
}

/** What the instructor needs to run a lab scenario: read-aloud text, findings, states, debrief. */
export function CaseSheet({ file, variation, stateId, appliedStateId, onPickState, onVariation, quickApply }: Props) {
  const [hidden, setHidden] = useState(false);
  const state = caseState(file, stateId);
  const v = stateVitals(file, stateId);
  const findings = sheetFindings(file, variation, stateId);
  const answers = sheetAnswers(file, variation);

  return (
    <section className="card primary-card case-sheet">
      <h2>
        Case sheet
        <span className="mini">
          <button onClick={() => setHidden((h) => !h)}>{hidden ? 'Show' : 'Hide'}</button>
        </span>
      </h2>
      <div className="cs-title">
        <b>{file.id}</b> {file.title}
      </div>

      {!hidden && (
        <>
          <div className="cs-sec">Dispatch (read aloud)</div>
          <p className="cs-read">{file.dispatch}</p>
          {file.objective && (
            <>
              <div className="cs-sec">Objective</div>
              <p className="cs-p">{file.objective}</p>
            </>
          )}

          <div className="cs-sec">Patient</div>
          <p className="cs-p">{patientLine(file, variation)}</p>
          {file.variations && file.variations.length > 0 && (
            <label className="cs-version">
              Version{' '}
              <select value={variation ?? ''} onChange={(e) => onVariation(e.target.value || null)}>
                <option value="">As written</option>
                {file.variations.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}

      <div className="cs-sec">Patient state</div>
      <div className="seg cs-states">
        {file.states.map((s) => (
          <button key={s.id} className={s.id === stateId ? 'on' : ''} onClick={() => onPickState(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      <p className="cs-vitals">
        {rhythmInfo(state.rhythm).label} · HR {v.hr} · SpO2 {v.spo2} · BP {v.sys}/{v.dia} · RR {v.rr} · EtCO2 {v.etco2} · T {v.temp}
        {appliedStateId === stateId ? <span className="cs-ok"> · on the monitor</span> : <span className="cs-wait"> · not applied yet</span>}
      </p>
      {state.update && <p className="cs-p cs-update">Tell the learners: “{state.update}”</p>}
      {quickApply && quickApply.pending && (
        <div className="row cs-quick">
          <button className="primary pending" onClick={quickApply.onApply}>
            Apply now
          </button>
          <button onClick={quickApply.onTrend}>Trend over {quickApply.trendSec}s</button>
        </div>
      )}
      {!quickApply && <p className="cs-note">A state button fills the vitals sliders. Learners see nothing until you press Apply now or Trend over.</p>}

      {!hidden && (
        <>
          {file.rules.length > 0 && (
            <>
              <div className="cs-sec">What changes the patient</div>
              <ul className="cs-list">
                {file.rules.map((r) => (
                  <li key={r.id}>{ruleText(r, file)}</li>
                ))}
              </ul>
            </>
          )}
          {file.updates && file.updates.length > 0 && (
            <>
              <div className="cs-sec">Timed updates</div>
              <ul className="cs-list">
                {file.updates.map((u, i) => (
                  <li key={i}>
                    <b>{fmtSec(u.atSec)}</b> {u.text}
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="cs-sec">Findings (give when checked)</div>
          <dl className="cs-rows">
            {findings.map((r) => (
              <div key={r.label}>
                <dt>{r.label}</dt>
                <dd>{r.text}</dd>
              </div>
            ))}
          </dl>

          {answers.length > 0 && (
            <>
              <div className="cs-sec">History (answer when asked)</div>
              <dl className="cs-rows">
                {answers.map((r) => (
                  <div key={r.label}>
                    <dt>{r.label}</dt>
                    <dd>{r.text}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          {file.teachingPoints.length > 0 && (
            <>
              <div className="cs-sec">Debrief questions</div>
              <ol className="cs-list">
                {file.teachingPoints.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
    </section>
  );
}
