import { useMemo, useState } from 'react';
import { ACTIONS, ASSESSMENTS, CATEGORIES, DOMAINS, QUESTIONS, type ActionId } from '../cases/catalog';
import { buildDebrief } from '../cases/debrief';
import type { ItemId } from '../cases/directives';
import { fmtSec, resolveCase } from '../cases/runView';
import type { DirectiveAttempt, RunEvent, TargetResult } from '../cases/types';
import { navigate } from '../nav';
import { getSchoolAuth } from '../auth';
import { APP_VERSION } from '../shared/appVersion';
import { buildCsv, buildReport, reportFileName, saveFile, stamp, timesText, type ReportInput } from './report';
import type { Attempt } from './SoloPage';
import { describeRunEvent } from './timeline';
import { DirectiveRecall } from './DirectiveRecall';
import { applyMarks, compareRows, type MarkPart } from './compare';
import { SOLO_ITEMS } from './directiveForm';
import { changedTargets, fixLog, hasFixes, misReport, linkedEvent, unplaced, type Fix, type Fixes } from './exam/fixes';
import { intentLabel } from './exam/labels';

/** The name a student types for their reports, kept on this device only. */
const NAME_KEY = 'paramonitor:solo:name';

/** Steps a student can pick in "I meant…". Analyze and Shock are monitor buttons, so they're left out. */
const MEANT_GROUPS: [string, [string, string][]][] = [
  ['Ask', Object.entries(QUESTIONS).map(([id, l]) => [`ask:${id}`, l])],
  ['Check', Object.entries(ASSESSMENTS).map(([id, l]) => [`assess:${id}`, l])],
  ['Do', (Object.entries(ACTIONS) as [ActionId, string][]).filter(([id]) => id !== 'analyze' && id !== 'shock').map(([id, l]) => [`do:${id}`, l])],
  ['Medications and directives', SOLO_ITEMS.map((id) => [`give:${id}`, intentLabel(`give:${id}`)])],
];

function MeantPicker({ onPick }: { onPick: (key: string) => void }) {
  return (
    <select className="db-meant" value="" aria-label="I meant" onChange={(e) => e.target.value && onPick(e.target.value)}>
      <option value="">I meant…</option>
      {MEANT_GROUPS.map(([group, opts]) => (
        <optgroup key={group} label={group}>
          {opts.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

const REASON: Record<string, string> = {
  none: 'not understood',
  dismissed: 'you picked Neither',
  negated: 'a “don’t” line, not acted on',
  close: '“Did you mean” left unanswered',
  removed: 'match removed',
};

function TargetRow({ r, tag }: { r: TargetResult; tag?: string }) {
  return (
    <li className={`db-target ${r.status} ${r.critical ? 'critical' : ''}`}>
      <span className="db-mark">{r.status === 'hit' ? '✓' : '✗'}</span>
      <span className="db-label">
        {r.critical && r.status === 'missed' && <b className="db-crit">Critical </b>}
        {r.label}: <span className="db-detail">{r.detail}</span>
        {tag && <span className="db-tag">{tag}</span>}
      </span>
      <span className="db-domain">{DOMAINS[r.domain]}</span>
    </li>
  );
}

export function Debrief({ attempt, events, onRetry, onPick }: { attempt: Attempt; events: RunEvent[]; onRetry: () => void; onPick: () => void }) {
  const { file, variation, hints, exam } = attempt;
  // Exam mode fixes made in this debrief; they change scoring only, never the run itself
  const [fixes, setFixes] = useState<Fixes>({});
  const [giving, setGiving] = useState<{ i: number; item: ItemId } | null>(null);
  const log = useMemo(() => fixLog(events, fixes), [events, fixes]);
  const d0 = useMemo(() => buildDebrief(file, events, variation), [file, events, variation]);
  const d = useMemo(() => (hasFixes(fixes) ? buildDebrief(file, log.events, variation) : d0), [file, log, variation, fixes, d0]);
  const tags = useMemo(() => changedTargets(d0, d), [d0, d]);
  const patient = useMemo(() => resolveCase(file, variation).patient, [file, variation]);
  const lines = exam ? unplaced(events, fixes) : [];
  const [sent, setSent] = useState<'sending' | 'sent' | string | null>(null);
  const report = async () => {
    const r = misReport(file.id, APP_VERSION, events, fixes);
    if (!r.lines.length) return;
    setSent('sending');
    try {
      await (await getSchoolAuth()).sendReport(r);
      setSent('sent');
    } catch (e) {
      const msg = (e as Error).message ?? '';
      setSent(/permission/i.test(msg) ? 'Couldn’t send. Wait 20 seconds between reports, and make sure you’re signed in with your school email.' : `Couldn’t send: ${msg || 'no connection'}`);
    }
  };
  const setFix = (i: number, f: Fix | null) =>
    setFixes((all) => {
      const next = { ...all };
      if (f) next[i] = { ...next[i], ...f };
      else delete next[i];
      return next;
    });
  const pickMeant = (i: number, key: string) => {
    if (key.startsWith('give:')) setGiving({ i, item: key.slice(5) as ItemId });
    else setFix(i, { meant: key, check: undefined });
  };
  const gave = (i: number, check: DirectiveAttempt) => {
    setFix(i, { meant: `give:${check.item}`, check });
    setGiving(null);
  };
  // which Directive check rows were filled in after the run (rows follow the log's order)
  const lateRows = log.events.flatMap((e) => (e.kind === 'directive' ? [!!e.late] : []));
  const attempts = log.events.flatMap((e) => (e.kind === 'directive' ? [e.check] : []));
  // "Compare with the directive": parts the student marked right themselves, per row
  const [marks, setMarks] = useState<Record<number, MarkPart[]>>({});
  const toggleMark = (i: number, p: MarkPart) =>
    setMarks((m) => {
      const cur = m[i] ?? [];
      return { ...m, [i]: cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p] };
    });
  const shownRows = d.directives.map((row, i) => applyMarks(row, marks[i]));
  const [date] = useState(() => new Date());
  const [student, setStudent] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = (): ReportInput => ({ file, variation, hints, exam, events: log.events, debrief: { ...d, directives: shownRows }, tags, student, date, appVersion: APP_VERSION });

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

        {timesText(events) && <p className="db-meta db-times">{timesText(events)}</p>}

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

        {lines.length > 0 && (
          <section className="db-unplaced">
            <h3>Not understood ({lines.length})</h3>
            <p className="db-none">Pick what you meant. It counts at the time you said it and is tagged “fixed after the run”. The patient’s course during the run stays as it was.</p>
            <ul className="db-list">
              {lines.map((i) => {
                const ev = events[i];
                if (ev.kind !== 'said') return null;
                const f = fixes[i];
                return (
                  <li key={i} className="db-line">
                    <div className="db-line-row">
                      <span className="sr-t">{fmtSec(ev.t)}</span>
                      <span className="db-said">“{ev.text}”</span>
                      <em className="db-reason">{REASON[f?.removed ? 'removed' : ev.outcome]}</em>
                      {f?.meant ? (
                        <>
                          <span>
                            → <b>{intentLabel(f.meant)}</b>
                          </span>
                          <span className="db-tag">fixed after the run</span>
                          <button className="small ghost" onClick={() => setFix(i, { meant: undefined, check: undefined })}>
                            Undo
                          </button>
                        </>
                      ) : (
                        <MeantPicker onPick={(key) => pickMeant(i, key)} />
                      )}
                    </div>
                    {giving?.i === i && <DirectiveRecall key={giving.item} item={giving.item} patient={patient} onSubmit={(c) => gave(i, c)} onCancel={() => setGiving(null)} afterRun />}
                  </li>
                );
              })}
            </ul>
            <div className="db-copy">
              <button type="button" onClick={report} disabled={sent === 'sending' || sent === 'sent' || !lines.length}>
                {sent === 'sent' ? 'Report sent' : sent === 'sending' ? 'Sending…' : 'Report misunderstanding'}
              </button>
              <span className="db-none">
                {sent === 'sent'
                  ? 'Thanks. This helps the app understand more ways of saying things.'
                  : sent && sent !== 'sending'
                    ? sent
                    : 'Sends only these lines and what you meant, with the case number and your school email, so the app can learn more ways of saying things.'}
              </span>
            </div>
          </section>
        )}

        <section>
          <h3>Missed ({missed.length})</h3>
          {missed.length ? <ul className="db-list">{missed.map((r) => <TargetRow key={r.id} r={r} tag={tags[r.id]} />)}</ul> : <p className="db-none">Nothing missed.</p>}
        </section>
        <section>
          <h3>Hit ({hit.length})</h3>
          {hit.length ? <ul className="db-list">{hit.map((r) => <TargetRow key={r.id} r={r} tag={tags[r.id]} />)}</ul> : <p className="db-none">None yet.</p>}
        </section>

        {d.directives.length > 0 && (
          <section>
            <h3>Directive checks</h3>
            <ul className="db-list">
              {shownRows.map((row, i) => {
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
                    {lateRows[i] && <span className="db-tag">fixed after the run</span>}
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
                    {attempts[i] && (
                      <details className="db-compare">
                        <summary>Compare with the directive</summary>
                        <table>
                          <thead>
                            <tr>
                              <th />
                              <th>You</th>
                              <th>Directive</th>
                            </tr>
                          </thead>
                          <tbody>
                            {compareRows(attempts[i]).map((r) => (
                              <tr key={r.part}>
                                <th>
                                  {r.title}
                                  {!d.directives[i][r.part].ok && (
                                    <label className="db-selfmark">
                                      <input type="checkbox" checked={!!marks[i]?.includes(r.part)} onChange={() => toggleMark(i, r.part)} /> I had this right
                                    </label>
                                  )}
                                </th>
                                <td>{r.you.map((x, k) => <div key={k}>{x}</div>)}</td>
                                <td>{r.directive.map((x, k) => <div key={k}>{x}</div>)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <details className="db-timeline">
          <summary>Timeline ({log.events.length} events)</summary>
          {exam && <p className="db-none">If a line was matched to the wrong step, tap “Not what I meant”. That step stops counting, and you can pick what you meant under Not understood.</p>}
          <table>
            <tbody>
              {log.events.map((e, k) => {
                const i = log.origin[k];
                const canRemove = exam && i != null && linkedEvent(events, i) != null;
                return (
                  <tr key={k} className={e.kind === 'said' ? 'db-you' : undefined}>
                    <td>{fmtSec(e.t)}</td>
                    <td>
                      {describeRunEvent(e, file)}
                      {canRemove &&
                        (fixes[i]?.removed ? (
                          <button className="small ghost" onClick={() => setFix(i, null)}>
                            Undo
                          </button>
                        ) : (
                          <button className="small ghost" onClick={() => setFix(i, { removed: true })}>
                            Not what I meant
                          </button>
                        ))}
                    </td>
                  </tr>
                );
              })}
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
