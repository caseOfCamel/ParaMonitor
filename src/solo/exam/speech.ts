/**
 * Exam mode phase 5: push-to-talk with the browser's own speech recognition (Web Speech API).
 * The text it returns goes through the same matcher as a typed line.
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

/** On-device status: 'none' when the browser can't say (it then transcribes on its maker's service). */
export async function localStatus(C: RecognizerClass): Promise<Availability | 'none'> {
  if (!C.available) return 'none';
  try {
    return await C.available({ langs: [LANG], processLocally: true });
  } catch {
    return 'none';
  }
}

/** Downloads the English pack for on-device use. Resolves false if it can't. */
export async function installLocal(C: RecognizerClass): Promise<boolean> {
  if (!C.install) return false;
  try {
    return await C.install({ langs: [LANG], processLocally: true });
  } catch {
    return false;
  }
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
];

/** Makes a push-to-talk recognizer. Word hints are added where the browser takes them. */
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
      return "Didn't catch that. Hold the mic while you speak.";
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
