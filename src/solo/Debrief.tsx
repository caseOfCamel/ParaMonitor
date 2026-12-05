import { useMemo, useState } from 'react';
import { CATEGORIES, DOMAINS } from '../cases/catalog';
import { buildDebrief } from '../cases/debrief';
import { fmtSec } from '../cases/runView';
import type { RunEvent, TargetResult } from '../cases/types';
import { navigate } from '../nav';
import { APP_VERSION } from '../shared/appVersion';
import { buildCsv, buildReport, reportFileName, saveFile, stamp, type ReportInput } from './report';
import type { Attempt } from './SoloPage';
import { timelineRows } from './timeline';

/** The name a student types for their reports, kept on this device only. */
const NAME_KEY = 'paramonitor:solo:name';

function TargetRow({ r }: { r: TargetResult }) {
  return (
    <li className={`db-target ${r.status} ${r.critical ? 'critical' : ''}`}>
      <span className="db-mark">{r.status === 'hit' ? '✓' : '✗'}</span>
      <span className="db-label">
        {r.critical && r.status === 'missed' && <b className="db-crit">Critical </b>}
        {r.label}: <span className="db-detail">{r.detail}</span>
      </span>
      <span className="db-domain">{DOMAINS[r.domain]}</span>
    </li>
  );
}

export function Debrief({ attempt, events, onRetry, onPick }: { attempt: Attempt; events: RunEvent[]; onRetry: () => void; onPick: () => void }) {
  const { file, variation, hints, exam } = attempt;
  const d = useMemo(() => buildDebrief(file, events, variation), [file, events, variation]);
  const [date] = useState(() => new Date());
  const [student, setStudent] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = (): ReportInput => ({ file, variation, hints, exam, events, debrief: d, student, date, appVersion: APP_VERSION });

  const pdf = async () => {
    setBusy(true);
    setError(null);
    try {
      const { renderPdf } = await import('./reportPdf');
      saveFile(`${reportFileName(input())}.pdf`, await renderPdf(buildReport(input())), 'application/pdf');
    } catch {
      setError("The PDF couldn't be made. Try again, or download the CSV.");
    } finally {
      setBusy(false);
    }
  };
  // the byte-order mark lets Excel read the file as UTF-8
  const csv = () => saveFile(`${reportFileName(input())}.csv`, `\uFEFF${buildCsv(input())}`, 'text/csv;charset=utf-8');
  const missed = d.targets.filter((t) => t.status === 'missed');
  const hit = d.targets.filter((t) => t.status === 'hit');
  const v = variation ? file.variations?.find((x) => x.id === variation) : null;

  return (
    <div className="landing solo-debrief-page">
      <div className="landing-card solo-debrief">
        <p className="db-kicker">Debrief · {CATEGORIES[file.category]}</p>
        <h2>
          {file.id} · {file.title}
        </h2>
        <p className="db-meta">
          {stamp(date)} {v && <> · Variation: {v.label}</>} {exam && <span className="sr-badge">Exam mode</span>} {hints && <span className="sr-badge">Hints on</span>}
        </p>

        {d.critical.length > 0 && (
          <section className="db-critical">
            <h3>Critical</h3>
            <ul>
              {d.critical.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3>Missed ({missed.length})</h3>
          {missed.length ? <ul className="db-list">{missed.map((r) => <TargetRow key={r.id} r={r} />)}</ul> : <p className="db-none">Nothing missed.</p>}
        </section>
        <section>
          <h3>Hit ({hit.length})</h3>
          {hit.length ? <ul className="db-list">{hit.map((r) => <TargetRow key={r.id} r={r} />)}</ul> : <p className="db-none">None yet.</p>}
        </section>

        {d.directives.length > 0 && (
          <section>
            <h3>Directive checks</h3>
            <ul className="db-list">
              {d.directives.map((row, i) => {
                const parts = [
                  ['Decision', row.decision],
                  ['Indication', row.indication],
                  ['Conditions', row.conditions],
                  ['Contraindications', row.contraindications],
                  ['5 rights and dose', row.rights],
                ] as const;
                return (
                  <li key={i} className={`db-directive ${row.critical ? 'critical' : ''}`}>
                    <b>
                      <span className="sr-t">{fmtSec(row.t)}</span> {row.label} {row.given ? 'given' : 'withheld'}
                    </b>
                    <ul>
                      {parts.map(([name, p]) =>
                        p ? (
                          <li key={name} className={p.ok ? 'hit' : 'missed'}>
                            {p.ok ? '✓' : '✗'} {name}
                            {p.notes.length > 0 && `: ${p.notes.join('; ')}`}
                          </li>
                        ) : null,
                      )}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <details className="db-timeline">
          <summary>Timeline ({events.length} events)</summary>
          <table>
            <tbody>
              {timelineRows(events, file).map((r, i) => (
                <tr key={i}>
                  <td>{r.time}</td>
                  <td>{r.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>

        {file.teachingPoints.length > 0 && (
          <section>
            <h3>Questions to think about</h3>
            <ol>
              {file.teachingPoints.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </section>
        )}

        <section className="db-report">
          <h3>Save this debrief</h3>
          <p className="db-none">Made on this device; nothing is uploaded. The case details stay out of the files.</p>
          <div className="db-report-row">
            <label>
              Your name (optional)
              <input
                value={student}
                maxLength={80}
                onChange={(e) => {
                  setStudent(e.target.value);
                  localStorage.setItem(NAME_KEY, e.target.value);
                }}
              />
            </label>
            <button onClick={pdf} disabled={busy}>
              {busy ? 'Making PDF…' : 'Download PDF'}
            </button>
            <button onClick={csv}>Download CSV</button>
          </div>
          {error && <p className="db-error">{error}</p>}
        </section>

        <div className="db-actions">
          <button className="primary" onClick={onRetry}>
            Try again
          </button>
          <button onClick={onPick}>Choose another case</button>
          <button className="ghost" onClick={() => navigate('/')}>
            Main menu
          </button>
        </div>
      </div>
    </div>
  );
}
