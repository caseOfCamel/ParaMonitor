/**
 * Exam mode matching, steps 3 and the decision: compare a student's line with the phrase bank and
 * say what to do with it. Runs entirely on the device.
 *
 * - sure: act on it.
 * - close: ask "Did you mean", with the one or two steps it could be.
 * - none: not understood (the partner asks again; the debrief lists it).
 *
 * A wrong match is worse than no match (it moves the patient and scores a step the student
 * didn't ask for), so "sure" needs a high score AND a clear gap to the runner-up.
 */
import { ALIASES, editDistance, splitLine, toClause, type Clause, type Value } from './normalize';
import { PHRASES, type IntentKey } from './phrases';

export interface Candidate {
  intent: IntentKey;
  score: number;
}

export interface StepMatch {
  /** The student's words for this step. */
  text: string;
  outcome: 'sure' | 'close' | 'none';
  /** sure: the one step. close: one or two steps to offer. none: empty. */
  intents: IntentKey[];
  value?: Value;
  /** Why it wasn't acted on, when it's for a reason other than the score. */
  reason?: 'negated';
  /** Best scores, for tuning and tests. */
  top: Candidate[];
}

/** Cut-offs, tuned on the test set (exam.test.ts). */
export const TUNING = { sure: 0.7, gap: 0.15, close: 0.45, /** a lower score is still sure when nothing else comes near */ lone: 0.55, loneGap: 0.25 };

interface Phrase<K extends string> {
  intent: K;
  tokens: string[];
}

/** A phrase bank prepared for matching: tokens, word weights and spelling targets. */
export class Bank<K extends string = IntentKey> {
  readonly phrases: Phrase<K>[] = [];
  readonly vocab = new Set<string>();
  /** Spellings to correct towards: bank words, and alias words with the token they become. */
  private readonly targets = new Map<string, string>();
  private readonly idf = new Map<string, number>();

  constructor(bank: Partial<Record<K, string[]>>) {
    const df = new Map<string, Set<K>>();
    for (const [intent, lines] of Object.entries(bank) as [K, string[]][]) {
      for (const line of lines) {
        const tokens = [...new Set(toClause(line).tokens)];
        if (!tokens.length) continue;
        this.phrases.push({ intent, tokens });
        for (const t of tokens) {
          this.vocab.add(t);
          if (!df.has(t)) df.set(t, new Set());
          df.get(t)!.add(intent);
        }
      }
    }
    for (const v of this.vocab) this.targets.set(v, v);
    for (const a of ALIASES) {
      const [token] = toClause(a).tokens;
      if (token && !this.targets.has(a)) this.targets.set(a, token);
    }
    const n = Object.keys(bank).length;
    for (const [t, set] of df) this.idf.set(t, Math.log(1 + n / set.size));
  }

  weight(t: string): number {
    return this.idf.get(t) ?? 1.5;
  }

  /** Spelling: an unknown word becomes the one bank word within 1 edit (5+ letters) or 2 (8+ letters). */
  correct(t: string): string {
    if (this.vocab.has(t) || t.length < 5) return t;
    const max = t.length >= 8 ? 2 : 1;
    let best: string | null = null;
    let bestD = max + 1;
    let tie = false;
    for (const [word, token] of this.targets) {
      if (Math.abs(word.length - t.length) > max) continue;
      const d = editDistance(t, word);
      if (d < bestD) [best, bestD, tie] = [token, d, false];
      else if (d === bestD && token !== best) tie = true;
    }
    return best && !tie ? best : t;
  }
}

const BANK = new Bank<IntentKey>(PHRASES);

/**
 * How well a line's tokens fit one phrase: weighted coverage of the phrase (did they say the
 * phrase's key words?) and of the line (is most of what they said explained by it?).
 */
function fit(bank: Bank<string>, line: string[], phrase: string[]): number {
  const have = new Set(line);
  let hitW = 0, phraseW = 0, lineW = 0, lineHitW = 0;
  for (const t of phrase) {
    const w = bank.weight(t);
    phraseW += w;
    if (have.has(t)) hitW += w;
  }
  const inPhrase = new Set(phrase);
  for (const t of have) {
    const w = bank.weight(t);
    lineW += w;
    if (inPhrase.has(t)) lineHitW += w;
  }
  if (!phraseW || !lineW || !hitW) return 0;
  const coverage = hitW / phraseW;
  const precision = lineHitW / lineW;
  return (2 * coverage * precision) / (coverage + precision);
}

/** A question to the patient or about them ("is his airway open?") is less likely to be an action. */
const QUESTION = /^\s*(is|are|was|were|does|do|did|has|have|any|what|how|when|where)\b|\?\s*$/i;
const REQUEST = /^\s*(can|could|would|will) (you|we|i)\b|^\s*let'?s\b/i;

/** Every key's best score for these tokens in any bank, best first. */
export function rankIn<K extends string>(bank: Bank<K>, tokens: string[], adjust?: (key: K, score: number) => number): { intent: K; score: number }[] {
  const fixed = tokens.map((t) => bank.correct(t));
  const best = new Map<K, number>();
  for (const p of bank.phrases) {
    let s = fit(bank as Bank<string>, fixed, p.tokens);
    if (adjust) s = adjust(p.intent, s);
    if (s > (best.get(p.intent) ?? 0)) best.set(p.intent, s);
  }
  return [...best].map(([intent, score]) => ({ intent, score })).sort((a, b) => b.score - a.score);
}

/** Every step's best score for these tokens, best first. */
export const rank = (tokens: string[], question = false): Candidate[] =>
  rankIn(BANK, tokens, question ? (k, s) => (k.startsWith('do:') || k.startsWith('give:') ? s * 0.85 : s) : undefined);

/** sure / close / none for a ranked list, with the same cut-offs as typed commands. */
export function decideRanked<K extends string>(top: { intent: K; score: number }[]): { outcome: 'sure' | 'close' | 'none'; keys: K[] } {
  const [a, b] = top;
  const T = TUNING;
  if (!a || a.score < T.close) return { outcome: 'none', keys: [] };
  const gap = a.score - (b?.score ?? 0);
  if ((a.score >= T.sure && gap >= T.gap) || (a.score >= T.lone && gap >= T.loneGap)) return { outcome: 'sure', keys: [a.intent] };
  return { outcome: 'close', keys: b && b.score >= T.close && gap < T.gap ? [a.intent, b.intent] : [a.intent] };
}

function decide(c: Clause): StepMatch {
  const top = rank(c.tokens, QUESTION.test(c.text) && !REQUEST.test(c.text)).slice(0, 3);
  const base = { text: c.text, top, ...(c.value ? { value: c.value } : {}) };
  if (c.negated) return { ...base, outcome: 'none', intents: [], reason: 'negated' };
  const [a, b] = top;
  const T = TUNING;
  if (!a || a.score < T.close) return { ...base, outcome: 'none', intents: [] };
  const gap = a.score - (b?.score ?? 0);
  if ((a.score >= T.sure && gap >= T.gap) || (a.score >= T.lone && gap >= T.loneGap)) return { ...base, outcome: 'sure', intents: [a.intent] };
  return { ...base, outcome: 'close', intents: b && b.score >= T.close && gap < T.gap ? [a.intent, b.intent] : [a.intent] };
}

/** Matches one step's words. */
export const matchStep = (text: string): StepMatch => decide(toClause(text));

/**
 * Matches a whole line. If splitting it on "and", "then" and commas gives parts that are each
 * sure, those steps run in order; otherwise the line is taken whole.
 */
export function matchLine(line: string): StepMatch[] {
  const whole = matchStep(line);
  const parts = splitLine(line).filter((p) => toClause(p).tokens.length > 0);
  if (parts.length < 2) return [whole];
  // a strong match for the whole line wins ("skin colour and temp" is one exam step)
  if (whole.outcome === 'sure' && whole.top[0].score >= 0.85) return [whole];
  const each = collapse(parts.map(matchStep));
  if (each.every((m) => m.outcome === 'sure')) return each.length === 1 && whole.outcome === 'sure' ? [whole] : each;
  if (whole.outcome === 'sure') return [whole];
  // some parts are sure: they act, and the rest are asked about or not understood one by one
  if (each.some((m) => m.outcome === 'sure')) return each;
  return [whole];
}

/** Next-door parts that are the same step ("is she alert, oriented?") become one. */
function collapse(steps: StepMatch[]): StepMatch[] {
  const out: StepMatch[] = [];
  for (const m of steps) {
    const prev = out.at(-1);
    if (prev && prev.outcome === 'sure' && m.outcome === 'sure' && prev.intents[0] === m.intents[0]) {
      out[out.length - 1] = { ...prev, text: `${prev.text}, ${m.text}`, value: prev.value ?? m.value };
    } else out.push(m);
  }
  return out;
}

/** Whether the matcher already knows this word (or it's a filler word), so spelling fixes leave it alone. */
export function isKnownWord(word: string): boolean {
  const tokens = toClause(word).tokens;
  return tokens.every((t) => BANK.vocab.has(t));
}
