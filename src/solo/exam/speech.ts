/**
 * Exam mode phase 5: a mic the student turns on and off, using the browser's own speech
 * recognition (Web Speech API). Each finished phrase goes through the same matcher as a typed line.
 *
 * Where the browser can transcribe on the device (Chrome and Edge on a computer, after a one-time
 * English pack download), it does. Elsewhere the browser sends the spoken words to its maker's
 * service, so the student is told once before the mic is used. Case content is never sent.
 */

/** The parts of the Web Speech API this uses (TypeScript's DOM types don't include it yet). */
export interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  phrases?: unknown[];
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

interface RecognizerClass {
  new (): Recognizer;
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<Availability>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
}

export const LANG = 'en-US';

export function recognizerClass(w: object = globalThis): RecognizerClass | null {
  const g = w as { SpeechRecognition?: RecognizerClass; webkitSpeechRecognition?: RecognizerClass };
  return g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null;
}

const within = <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> => Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);

/** On-device status: 'none' when the browser can't say (it then transcribes on its maker's service). */
export async function localStatus(C: RecognizerClass, timeoutMs = 3000): Promise<Availability | 'none'> {
  if (!C.available) return 'none';
  try {
    return await within(C.available({ langs: [LANG], processLocally: true }), timeoutMs, 'none' as const);
  } catch {
    return 'none';
  }
}

/** Downloads the English pack for on-device use. Resolves false if it can't (or takes over 2 minutes). */
export async function installLocal(C: RecognizerClass, timeoutMs = 120_000): Promise<boolean> {
  if (!C.install) return false;
  try {
    return await within(C.install({ langs: [LANG], processLocally: true }), timeoutMs, false);
  } catch {
    return false;
  }
}

/**
 * Some Chromium-based browsers without Chrome's speech service (Electron apps, test browsers)
 * crash the page when asked about on-device speech; Brave says "downloading" forever. So the
 * question is asked once per device behind a marker: if the page died while asking, the marker is
 * still "pending" next time, and on-device speech is never tried again there.
 */
export const CHECK_KEY = 'paramonitor:solo:speechCheck';

export async function guardedLocalStatus(C: RecognizerClass, store: Pick<Storage, 'getItem' | 'setItem'>, timeoutMs = 3000): Promise<Availability | 'none'> {
  const prev = store.getItem(CHECK_KEY);
  if (prev === 'pending' || prev === 'crashed') {
    store.setItem(CHECK_KEY, 'crashed');
    return 'none';
  }
  store.setItem(CHECK_KEY, 'pending');
  const s = await localStatus(C, timeoutMs);
  store.setItem(CHECK_KEY, 'ok');
  // a pack stuck downloading is no use now; the browser's service works meanwhile
  return s === 'downloading' ? 'none' : s;
}

let cached: Promise<Availability | 'none'> | null = null;

/**
 * The device's on-device speech status, asked once per page load. The picker asks as soon as
 * Exam mode is chosen, so a browser that can't cope fails there and not in the middle of a run.
 */
export function speechLocal(): Promise<Availability | 'none'> {
  const C = recognizerClass();
  if (!C) return Promise.resolve('none');
  cached ??= guardedLocalStatus(C, localStorage);
  return cached;
}

/**
 * Words to listen out for: drug names, kit and shorthand from the catalog every case shares, so
 * the list gives nothing away about a case.
 */
export const SPEECH_WORDS = [
  'salbutamol',
  'Ventolin',
  'epinephrine',
  'dexamethasone',
  'acetaminophen',
  'Tylenol',
  'ibuprofen',
  'Advil',
  'CPAP',
  'i-gel',
  'supraglottic airway',
  'OPA',
  'NPA',
  'BVM',
  'bag valve mask',
  'NRB',
  'non-rebreather',
  'nasal cannula',
  'pocket mask',
  'tourniquet',
  'hemostatic gauze',
  'SpO2',
  'sats',
  'EtCO2',
  'capnography',
  '3-lead',
  '12-lead',
  'defib pads',
  'BP cuff',
  'GCS',
  'AVPU',
  'LOA',
  'auscultate',
  'lung sounds',
  'head-to-toe',
  'C-spine',
  'cervical collar',
  'CSM',
  'OPQRST',
  'SAMPLE',
  'PMHx',
  'NKDA',
  'blood glucose',
  'MDI',
  'nebulizer',
  'puffs',
  'milligrams',
  'micrograms',
  'cmH2O',
  'litres per minute',
  'shock assessment',
  'cap refill',
  'rapid body survey',
  'life threats',
  'Yankauer',
  'non-rebreather',
  'diaphoretic',
];

/** Makes a recognizer that keeps listening while the mic is on. Word hints are added where the browser takes them. */
export function makeRecognizer(C: RecognizerClass, local: boolean, w: object = globalThis): Recognizer {
  const r = new C();
  r.lang = LANG;
  r.continuous = true;
  r.interimResults = true;
  r.maxAlternatives = 1;
  if (local) r.processLocally = true;
  const Phrase = (w as { SpeechRecognitionPhrase?: new (p: string, boost: number) => unknown }).SpeechRecognitionPhrase;
  if (Phrase && 'phrases' in r) {
    try {
      r.phrases = SPEECH_WORDS.map((p) => new Phrase(p, 3));
    } catch {
      // word hints are a bonus; recognition works without them
    }
  }
  return r;
}

/**
 * With the mic left on, each finished phrase is one line. Results from `from` on: the phrases the
 * browser has finished, what it's still hearing, and where the next call should start.
 */
export function splitHeard(results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>, from: number): { lines: string[]; interim: string; next: number } {
  const lines: string[] = [];
  let next = from;
  let interim = '';
  for (let i = from; i < results.length; i++) {
    const t = (results[i][0]?.transcript ?? '').replace(/\s+/g, ' ').trim();
    if (results[i].isFinal && next === i) {
      if (t) lines.push(t);
      next = i + 1;
    } else interim += ` ${t}`;
  }
  return { lines, interim: interim.replace(/\s+/g, ' ').trim(), next };
}

/** Everything heard so far, in order. */
export function transcriptOf(results: ArrayLike<ArrayLike<{ transcript: string }>>): string {
  let s = '';
  for (let i = 0; i < results.length; i++) s += results[i][0]?.transcript ?? '';
  return s.replace(/\s+/g, ' ').trim();
}

/** What to tell the student when recognition stops with an error, or null to say nothing. */
export function errorMessage(code: string): string | null {
  switch (code) {
    case 'no-speech':
      return null;
    case 'aborted':
      return null;
    case 'audio-capture':
      return 'No microphone found. You can type instead.';
    case 'not-allowed':
      return 'The microphone is blocked for this site. Allow it in the browser, or type instead.';
    case 'network':
      return 'Speech needs an internet connection in this browser. You can type instead.';
    case 'service-not-allowed':
    case 'language-not-supported':
      return "Speech isn't available in this browser right now. You can type instead.";
    default:
      return "The mic didn't work that time. Try again, or type.";
  }
}

/** The one-time notice about speech leaving the device, accepted on this device. */
export const NOTICE_KEY = 'paramonitor:solo:micNotice';
