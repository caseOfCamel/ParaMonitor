/**
 * The case file format (one per course scenario) and the solo run's event log.
 *
 * Case files are private course material: they live in the database behind the course access
 * code and in a folder outside this repo. Nothing in src/ may import a real case. The only cases
 * in the repo are the fictional test fixtures in src/cases/fixtures.
 */
import type { CapnoShape, RhythmId, Vitals } from '../shared/types';
import type { ActionId, AssessmentId, CategoryId, DomainId, FactId, QuestionId } from './catalog';
import type { DoseUnit, ItemId, Route } from './directives';

export const CASE_FORMAT = 1;

/** Vitals the student can read off the monitor (or count, for RR). */
export type MeasuredVital = 'hr' | 'spo2' | 'sys' | 'rr' | 'etco2' | 'temp';

// ---------- the run's event log ----------

/** A Directive check, as the student filled it in. */
export interface DirectiveAttempt {
  item: ItemId;
  /** The indication picked, or 'none' for "not indicated". */
  indication: string;
  /** One entry per condition of the item: whether the student says it is met, and the value they read. */
  conditions: { id: string; met: boolean; value?: number }[];
  /** One entry per contraindication: present or ruled out, and how the student found out. */
  contraindications: { fact: FactId; present: boolean; how?: 'asked' | 'medlist' | 'exam' }[];
  /** The student's decision. */
  give: boolean;
  /**
   * Exam mode: what the student typed that the app couldn't place, kept as written. Never
   * blocks the check; the student compares it with the directive in the debrief.
   */
  /** Every indication the student named, when more than one (Exam mode); `indication` is the one scored. */
  indications?: string[];
  words?: { indication?: string | string[]; conditions?: string[]; contraindications?: string[] };
  /** The 5 rights. Required when give is true. Time is the event's own time. */
  rights?: {
    patient: boolean;
    formulation: string;
    route: Route;
    /** Not used for SGA. */
    dose?: { value: number; unit: DoseUnit };
  };
}

/** One entry in a solo run's log. `t` is the scenario clock in seconds from patient contact. */
export type RunEvent =
  | { t: number; kind: 'do'; id: ActionId; /** e.g. CPAP pressure or O2 flow */ value?: number; late?: true }
  | { t: number; kind: 'ask'; id: QuestionId; late?: true }
  | { t: number; kind: 'assess'; id: AssessmentId; late?: true }
  /** The student read a value (from the monitor, or by counting). */
  | { t: number; kind: 'measure'; vital: MeasuredVital; value: number }
  /** The patient moved to a case state (written by the engine). */
  | { t: number; kind: 'state'; id: string }
  /** The monitor showed a prompt, e.g. 'analyze' or 'begin_cpr' (written by the engine). */
  | { t: number; kind: 'prompt'; id: string }
  | { t: number; kind: 'directive'; check: DirectiveAttempt; late?: true }
  /**
   * Exam mode: what the student typed or said, one entry per step in the line, and what the
   * app made of it. The steps it acted on follow as their own events.
   */
  | { t: number; kind: 'said'; text: string; outcome: SaidOutcome; intents: string[]; fix?: SaidFix }
  /**
   * Solo: arrival at the patient, always at t = 0 (every case time counts from arrival).
   * `cemcapSec` is how long the CEMCAP ran before it; null when it wasn't started.
   */
  | { t: number; kind: 'arrive'; cemcapSec: number | null }
  | { t: number; kind: 'end' };

/**
 * sure: acted on. close: "Did you mean" was offered (intents = the options). none: not understood.
 * negated: a "don't…" line, never acted on. chosen: the student picked intents[0] from "Did you
 * mean". dismissed: they picked Neither.
 */
/**
 * Exam mode debrief fixes, made after the run. `late` on a do/ask/assess/directive event means it
 * was added by an "I meant…" fix: scored at the line's time, but the patient never got it.
 */
export interface SaidFix {
  /** "Not what I meant": the step this line triggered is taken out of scoring. */
  removed?: boolean;
  /** "I meant…": the intent key the student picked. */
  meant?: string;
}

export type SaidOutcome = 'sure' | 'close' | 'none' | 'negated' | 'chosen' | 'dismissed';

/**
 * Picks events out of the log. `nth` (from 1) picks that occurrence; the default is the first.
 * `give` matches a directive item actually given; `check` matches any Directive check for it.
 */
export type Match =
  | { do: ActionId; nth?: number }
  | { ask: QuestionId; nth?: number }
  | { assess: AssessmentId; nth?: number }
  | { measure: MeasuredVital; nth?: number }
  | { state: string; nth?: number }
  | { prompt: string; nth?: number }
  | { give: ItemId; nth?: number }
  | { check: ItemId; nth?: number }
  /** Whichever of these happens first, e.g. O2 by nasal cannula or non-rebreather. */
  | { anyOf: Match[]; nth?: number };

// ---------- targets ----------

interface TargetBase {
  id: string;
  label: string;
  domain: DomainId;
}

export type Target =
  /** `event` happens within `withinSec` of `from` (default: patient contact, t = 0). */
  | (TargetBase & { kind: 'time'; event: Match; withinSec: number; from?: Match })
  /** `first` happens before `then`. Not applicable if `then` never happens. */
  | (TargetBase & { kind: 'order'; first: Match; then: Match })
  /**
   * `event` happens. With `after`, it must happen after the first `after` (not applicable if
   * that never happens). With `afterEach`, it must follow every `afterEach` before the next one.
   */
  | (TargetBase & { kind: 'mustDo'; event: Match; after?: Match; afterEach?: Match })
  /** `event` never happens. Always critical. */
  | (TargetBase & { kind: 'never'; event: Match });

// ---------- the case ----------

export interface CaseState {
  id: string;
  label: string;
  rhythm: RhythmId;
  /** The first state must give every vital; later states only list what changes from the first. */
  vitals: Partial<Vitals>;
  capno?: CapnoShape;
  /** Facts that change in this state (e.g. fbao: false once the obstruction is cleared). */
  facts?: Partial<Record<FactId, boolean>>;
  /** Exam findings that change in this state. */
  findings?: Partial<Record<AssessmentId, string>>;
  /** Shown to the student on entering this state, e.g. "Patient is now responsive". */
  update?: string;
}

export type Trigger =
  /** At this time on the clock. */
  | { atSec: number }
  /** When this happens. */
  | { on: Match }
  /** When this hasn't happened by this time. */
  | { notBySec: number; event: Match };

/** "If X then Y": moves the patient to another state. Used by the engine (phase 2). */
export interface Rule {
  id: string;
  when: Trigger;
  /** Only fires while the patient is in one of these states. */
  inStates?: string[];
  goTo: string;
  /** Seconds to trend the vitals over. 0 or unset: at once. */
  overSec?: number;
}

export interface Patient {
  age: number;
  weightKg: number;
  sex?: 'F' | 'M';
}

/** A named version of the case (e.g. the patient has taken an NSAID before, or hasn't). */
export interface Variation {
  id: string;
  label: string;
  patient?: Partial<Patient>;
  facts?: Partial<Record<FactId, boolean>>;
  answers?: Partial<Record<QuestionId, string>>;
  findings?: Partial<Record<AssessmentId, string>>;
}

/** Two scripted runs that must give the right debrief, or the case is rejected. */
export interface SelfTest {
  /** Does everything right: every target hit, no critical items, every Directive check fully correct. */
  model: { variation?: string; events: RunEvent[] };
  /** Makes set mistakes: exactly these targets are missed, and exactly these items are flagged critical. */
  mistakes: { variation?: string; events: RunEvent[]; missed: string[]; critical: ItemId[] };
}

export interface CaseFile {
  format: typeof CASE_FORMAT;
  /** The course case number, e.g. "1.12.1". */
  id: string;
  title: string;
  category: CategoryId;
  /** What the student hears before patient contact. */
  dispatch: string;
  objective?: string;
  patient: Patient;
  /** Answers to the questions the student can ask. Unlisted questions get a neutral reply. */
  answers: Partial<Record<QuestionId, string>>;
  /**
   * Exam findings at baseline. Two keys work differently: `shock` holds only the cap refill (the
   * shock assessment shows the skin finding with it), and `life_threats` holds only what threatens
   * life (a rapid body survey reveals nothing else; unset means none found).
   */
  findings: Partial<Record<AssessmentId, string>>;
  /** Facts that are true at baseline. Anything unset is false. */
  facts: Partial<Record<FactId, boolean>>;
  /** 'aed' for arrest cases (AED / SAED mode), 'monitor' otherwise. */
  monitorMode: 'aed' | 'monitor';
  /** The first state is the baseline. */
  states: CaseState[];
  rules: Rule[];
  targets: Target[];
  variations?: Variation[];
  /** Timed messages that don't change the patient, e.g. "A second bystander offers to help". */
  updates?: { atSec: number; text: string }[];
  /** Reflection questions for the debrief. */
  teachingPoints: string[];
  /** Required in the case file; removed before upload, so cases loaded in the app don't have it. */
  selfTest: SelfTest;
}

// ---------- results ----------

export type TargetStatus = 'hit' | 'missed' | 'n/a';

export interface TargetResult {
  id: string;
  label: string;
  domain: DomainId;
  kind: Target['kind'];
  status: TargetStatus;
  critical: boolean;
  /** e.g. "1:42 (target 1:00)" or "not done". */
  detail: string;
}

export interface PartResult {
  ok: boolean;
  notes: string[];
}

export interface DirectiveRow {
  t: number;
  item: ItemId;
  label: string;
  given: boolean;
  /** Whether the directive allowed it at that moment. */
  allowed: boolean;
  /** give/withhold matched what the directive allowed. */
  decision: PartResult;
  indication: PartResult;
  conditions: PartResult;
  contraindications: PartResult;
  /** 5 rights and dose. Null when the student withheld. */
  rights: PartResult | null;
  /** Why this administration is a critical item, or null. */
  critical: string | null;
}

export interface Debrief {
  /** Missed critical first, then other missed, then hit. Targets that didn't apply are left out. */
  targets: TargetResult[];
  directives: DirectiveRow[];
  /** One line per critical item, for the top of the debrief. */
  critical: string[];
  /**
   * Targets about directive drugs or procedures, left unscored when the run had no way to do a
   * Directive check (solo practice, until it has the Directive check screen).
   */
  notScored: TargetResult[];
}
