/**
 * Lab scenarios on the instructor panel: what the Case sheet shows for a course case and what
 * each patient state puts on the monitor. The instructor drives the case by hand; nothing here
 * changes the patient on its own.
 */
import { ASSESSMENTS, CATEGORIES, QUESTIONS, type AssessmentId, type CategoryId, type QuestionId } from '../cases/catalog';
import { fmtSec, matchLabel, resolveCase } from '../cases/runView';
import type { CaseFile, CaseState, Rule } from '../cases/types';
import { DEFAULT_VITALS } from '../shared/scenario';
import type { Vitals } from '../shared/types';

/** The case loaded on this instructor's device, remembered per room. */
export interface LoadedCase {
  id: string;
  /** A variation id, or null for the case as written. */
  variation: string | null;
  /** The state picked on the Case sheet (its vitals may not be applied yet). */
  stateId: string;
  /** The state last sent to the monitor, or null before the first Apply. */
  applied: string | null;
}

const caseStoreKey = (room: string) => `paramonitor:host:case:${room}`;

export function loadLoadedCase(room: string): LoadedCase | null {
  try {
    const raw = JSON.parse(localStorage.getItem(caseStoreKey(room)) ?? 'null') as LoadedCase | null;
    return raw && typeof raw.id === 'string' && typeof raw.stateId === 'string' ? { id: raw.id, variation: raw.variation ?? null, stateId: raw.stateId, applied: raw.applied ?? null } : null;
  } catch {
    return null;
  }
}

export function saveLoadedCase(room: string, c: LoadedCase | null) {
  if (c) localStorage.setItem(caseStoreKey(room), JSON.stringify(c));
  else localStorage.removeItem(caseStoreKey(room));
}

/** The state by id, falling back to the baseline (first) state. */
export function caseState(file: CaseFile, stateId: string): CaseState {
  return file.states.find((s) => s.id === stateId) ?? file.states[0];
}

/** A state's full vitals: later states only list what changes from the baseline. */
export function stateVitals(file: CaseFile, stateId: string): Vitals {
  const base = file.states[0];
  const s = caseState(file, stateId);
  return { ...DEFAULT_VITALS, ...base.vitals, ...(s === base ? {} : s.vitals) } as Vitals;
}

/** The capnography shape for a state (a state can change it, else the baseline's). */
export const stateCapno = (file: CaseFile, stateId: string) => caseState(file, stateId).capno ?? file.states[0].capno ?? 'normal';

export interface SheetRow {
  label: string;
  text: string;
}

/** Exam findings in this state, in the catalog's order, with the variation applied. */
export function sheetFindings(file: CaseFile, variation: string | null, stateId: string): SheetRow[] {
  const base = resolveCase(file, variation).findings;
  const s = caseState(file, stateId);
  const merged: Partial<Record<AssessmentId, string>> = { ...base, ...(s === file.states[0] ? {} : s.findings) };
  return (Object.keys(ASSESSMENTS) as AssessmentId[]).filter((k) => merged[k]).map((k) => ({ label: SHEET_LABEL[k] ?? ASSESSMENTS[k], text: merged[k]! }));
}

/** On the instructor's sheet these keys hold one part of the check, so they're named for it. */
const SHEET_LABEL: Partial<Record<AssessmentId, string>> = { shock: 'Cap refill', life_threats: 'Life threats (rapid body survey)' };

/** Answers to give when the learners ask, in the catalog's order, with the variation applied. */
export function sheetAnswers(file: CaseFile, variation: string | null): SheetRow[] {
  const a = resolveCase(file, variation).answers;
  return (Object.keys(QUESTIONS) as QuestionId[]).filter((k) => a[k]).map((k) => ({ label: QUESTIONS[k], text: a[k]! }));
}

const stateLabel = (file: CaseFile, id: string) => file.states.find((s) => s.id === id)?.label ?? id;

/** One rule as a plain hint for the instructor, e.g. "Tourniquet applied → Bleed controlled". */
export function ruleText(rule: Rule, file: CaseFile): string {
  const w = rule.when;
  const cause = 'atSec' in w ? `At ${fmtSec(w.atSec)}` : 'on' in w ? matchLabel(w.on) : `${matchLabel(w.event)} not done by ${fmtSec(w.notBySec)}`;
  const from = rule.inStates?.length ? ` (from ${rule.inStates.map((id) => stateLabel(file, id)).join(' or ')})` : '';
  return `${cause}${from} → ${stateLabel(file, rule.goTo)}`;
}

/** "24 y male, 70 kg" */
export function patientLine(file: CaseFile, variation: string | null): string {
  const p = resolveCase(file, variation).patient;
  const sex = p.sex === 'F' ? ' female' : p.sex === 'M' ? ' male' : '';
  return `${p.age} y${sex}, ${p.weightKg} kg`;
}

/** Cases grouped by category, in the catalog's order; empty groups are left out. */
export function groupCases(cases: CaseFile[]): { id: CategoryId; title: string; cases: CaseFile[] }[] {
  return (Object.keys(CATEGORIES) as CategoryId[])
    .map((id) => ({ id, title: CATEGORIES[id], cases: cases.filter((c) => c.category === id) }))
    .filter((g) => g.cases.length > 0);
}
