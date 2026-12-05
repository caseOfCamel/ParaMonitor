/**
 * The downloadable debrief: a short PDF the student can hand in or keep, and a CSV an instructor
 * can collect into a spreadsheet. Both are made on the student's device; nothing is uploaded.
 *
 * Hit/missed only, no scores (decided 4 Dec). Neither file carries the dispatch text or the
 * debrief questions, so the case content doesn't travel with it.
 */
import { DOMAINS } from '../cases/catalog';
import { runTimes } from '../cases/debrief';
import { fmtSec } from '../cases/runView';
import type { CaseFile, Debrief, DirectiveRow, RunEvent } from '../cases/types';
import { timelineRows } from './timeline';

export interface ReportInput {
  file: CaseFile;
  variation: string | null;
  hints: boolean;
  /** Exam mode run (typed commands). */
  exam?: boolean;
  events: RunEvent[];
  debrief: Debrief;
  /** Exam mode: targets changed by a debrief fix, target id → tag ("fixed after the run"). */
  tags?: Record<string, string>;
  /** The student's name, as they typed it (may be empty). */
  student: string;
  date: Date;
  appVersion: string;
}

export interface ReportLine {
  text: string;
  /** Shown before the text: "Missed", "Hit", "OK"... */
  mark?: string;
  /** Muted text after the main text. */
  note?: string;
  bad?: boolean;
}

export interface ReportSection {
  title: string;
  lines: ReportLine[];
  /** Small two-column rows (the timeline). */
  table?: [string, string][];
}

export interface ReportModel {
  title: string;
  meta: string[];
  sections: ReportSection[];
}

const pad = (n: number) => String(n).padStart(2, '0');
/** 2026-12-05 14:07, in the device's own time zone. */
export const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

const PARTS = [
  ['Decision', 'decision'],
  ['Indication', 'indication'],
  ['Conditions', 'conditions'],
  ['Contraindications', 'contraindications'],
  ['5 rights and dose', 'rights'],
] as const;

function directiveParts(row: DirectiveRow) {
  return PARTS.flatMap(([name, key]) => {
    const p = row[key];
    return p ? [{ name, ok: p.ok, notes: p.notes }] : [];
  });
}

const variationLabel = (file: CaseFile, variation: string | null) => (variation ? file.variations?.find((v) => v.id === variation)?.label ?? variation : null);

/** "Total 9:12 (CEMCAP 1:05, on scene 8:07)", for runs that logged their arrival. */
export function timesText(events: RunEvent[]): string | null {
  if (!events.some((e) => e.kind === 'arrive')) return null;
  const t = runTimes(events);
  return `Total ${fmtSec(t.totalSec)} (CEMCAP ${t.cemcapSec == null ? 'not started' : fmtSec(t.cemcapSec)}, on scene ${fmtSec(t.sceneSec)})`;
}
const timesLine = (events: RunEvent[]) => {
  const t = timesText(events);
  return t ? [`Time: ${t}`] : [];
};

export function buildReport(r: ReportInput): ReportModel {
  const { file, debrief: d } = r;
  const tag = (id: string) => (r.tags?.[id] ? ` · ${r.tags[id]}` : '');
  const missed = d.targets.filter((t) => t.status === 'missed');
  const hit = d.targets.filter((t) => t.status === 'hit');
  const v = variationLabel(file, r.variation);
  const meta = [
    r.student.trim() ? `Student: ${r.student.trim()}` : 'Student: (not given)',
    `Date: ${stamp(r.date)}`,
    ...(v ? [`Variation: ${v}`] : []),
    `Mode: ${r.exam ? 'Exam' : 'Practice'}`,
    `Hints: ${r.hints ? 'on' : 'off'}`,
    ...timesLine(r.events),
    `PAR2Monitor ${r.appVersion}`,
  ];
  const sections: ReportSection[] = [];
  if (d.critical.length) sections.push({ title: 'Critical', lines: d.critical.map((c) => ({ text: c, bad: true })) });
  sections.push({
    title: `Missed (${missed.length})`,
    lines: missed.length ? missed.map((t) => ({ mark: t.critical ? 'Critical' : 'Missed', text: t.label, note: `${t.detail} · ${DOMAINS[t.domain]}${tag(t.id)}`, bad: true })) : [{ text: 'Nothing missed.' }],
  });
  sections.push({
    title: `Hit (${hit.length})`,
    lines: hit.length ? hit.map((t) => ({ mark: 'Hit', text: t.label, note: `${t.detail} · ${DOMAINS[t.domain]}${tag(t.id)}` })) : [{ text: 'None.' }],
  });
  const lateRows = r.events.flatMap((e) => (e.kind === 'directive' ? [!!e.late] : []));
  if (d.directives.length) {
    sections.push({
      title: 'Directive checks',
      lines: d.directives.flatMap((row, i) => [
        { text: `${fmtSec(row.t)} ${row.label} ${row.given ? 'given' : 'withheld'}`, note: lateRows[i] ? 'fixed after the run' : undefined, bad: !!row.critical },
        ...directiveParts(row).map((p) => ({ mark: p.ok ? 'OK' : 'Missed', text: p.name, note: p.notes.join('; ') || undefined, bad: !p.ok })),
      ]),
    });
  }
  sections.push({ title: 'Timeline', lines: [], table: timelineRows(r.events, file).map((x) => [x.time, x.text]) });
  return { title: `${file.id} · ${file.title}`, meta, sections };
}

// ---------- CSV ----------

export const CSV_COLUMNS = ['student', 'date', 'case', 'variation', 'mode', 'hints', 'section', 'time', 'item', 'result', 'detail'] as const;

const cell = (s: string) => (/[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s);

/**
 * One row per target, per Directive check part and per timeline event. Every row repeats the
 * student, date and case, so files from a whole group can be pasted into one sheet.
 */
export function buildCsv(r: ReportInput): string {
  const { file, debrief: d } = r;
  const base = [r.student.trim(), stamp(r.date), `${file.id} ${file.title}`, variationLabel(file, r.variation) ?? '', r.exam ? 'exam' : 'practice', r.hints ? 'on' : 'off'];
  const rows: string[][] = [];
  const tag = (id: string) => (r.tags?.[id] ? ` · ${r.tags[id]}` : '');
  const lateRows = r.events.flatMap((e) => (e.kind === 'directive' ? [!!e.late] : []));
  const order = (s: string) => (s === 'missed' ? 0 : 1);
  const times = timesText(r.events);
  if (times) rows.push([...base, 'times', '', 'Run time', '', times]);
  for (const t of [...d.targets].sort((a, b) => order(a.status) - order(b.status))) {
    rows.push([...base, 'target', '', t.label, t.status === 'missed' ? (t.critical ? 'missed (critical)' : 'missed') : 'hit', `${t.detail} · ${DOMAINS[t.domain]}${tag(t.id)}`]);
  }
  for (const [i, row] of d.directives.entries()) {
    const what = `${row.label} ${row.given ? 'given' : 'withheld'}${lateRows[i] ? ' (fixed after the run)' : ''}`;
    if (row.critical) rows.push([...base, 'directive', fmtSec(row.t), what, 'critical', row.critical]);
    for (const p of directiveParts(row)) rows.push([...base, 'directive', fmtSec(row.t), `${what}: ${p.name}`, p.ok ? 'ok' : 'missed', p.notes.join('; ')]);
  }
  for (const x of timelineRows(r.events, file)) rows.push([...base, 'timeline', x.time, x.text, '', '']);
  return [CSV_COLUMNS.join(','), ...rows.map((row) => row.map(cell).join(','))].join('\r\n') + '\r\n';
}

/** "par2monitor-1.12.1-2026-12-05" */
export const reportFileName = (r: Pick<ReportInput, 'file' | 'date'>) => `par2monitor-${r.file.id}-${stamp(r.date).slice(0, 10)}`;

/** Saves text or bytes as a file download. */
export function saveFile(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The debrief as plain text for "Copy timeline": the hit/missed summary, any Directive checks,
 * then every timeline line. No student name; like the files, no dispatch text or questions.
 */
export function buildText(r: Omit<ReportInput, 'student'>): string {
  const m = buildReport({ ...r, student: '' });
  const out = [`PAR2Monitor debrief · ${m.title}`, ...m.meta.filter((x) => !x.startsWith('Student:'))];
  for (const s of m.sections) {
    out.push('', s.title.toUpperCase());
    for (const l of s.lines) out.push(`${l.mark ? `${l.mark}: ` : ''}${l.text}${l.note ? ` (${l.note})` : ''}`);
    for (const [time, text] of s.table ?? []) out.push(`${time}  ${text}`);
  }
  return out.join('\n');
}
