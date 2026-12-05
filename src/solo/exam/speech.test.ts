import { describe, expect, it } from 'vitest';
import { matchLine } from './match';
import { CHECK_KEY, errorMessage, guardedLocalStatus, installLocal, localStatus, makeRecognizer, recognizerClass, SPEECH_WORDS, splitHeard, transcriptOf } from './speech';

class FakeRecognizer {
  lang = '';
  continuous = false;
  interimResults = false;
  maxAlternatives = 0;
  processLocally?: boolean;
  phrases: unknown[] = [];
  onresult = null;
  onerror = null;
  onend = null;
  start() {}
  stop() {}
  abort() {}
}
class FakePhrase {
  constructor(
    public phrase: string,
    public boost: number,
  ) {}
}

describe('Exam mode speech', () => {
  it('finds the recognizer, prefixed or not, and none when the browser has none', () => {
    expect(recognizerClass({ webkitSpeechRecognition: FakeRecognizer })).toBe(FakeRecognizer);
    expect(recognizerClass({ SpeechRecognition: FakeRecognizer })).toBe(FakeRecognizer);
    expect(recognizerClass({})).toBeNull();
  });

  it('listens on the device when it can, with the word list as hints', () => {
    const r = makeRecognizer(FakeRecognizer, true, { SpeechRecognitionPhrase: FakePhrase }) as unknown as FakeRecognizer;
    expect(r.processLocally).toBe(true);
    expect(r.continuous && r.interimResults).toBe(true);
    expect(r.lang).toBe('en-US');
    expect((r.phrases as FakePhrase[]).map((p) => p.phrase)).toEqual(SPEECH_WORDS);
    // no word hints where the browser has none; the browser's service when not on the device
    const plain = makeRecognizer(FakeRecognizer, false, {}) as unknown as FakeRecognizer;
    expect(plain.processLocally).toBeUndefined();
    expect(plain.phrases).toEqual([]);
  });

  it('asks the browser whether English works on the device', async () => {
    const C = Object.assign(class extends FakeRecognizer {}, {
      available: async (o: { langs: string[]; processLocally: boolean }) => (o.processLocally && o.langs[0] === 'en-US' ? ('downloadable' as const) : ('unavailable' as const)),
    });
    expect(await localStatus(C)).toBe('downloadable');
    expect(await localStatus(FakeRecognizer)).toBe('none');
    const broken = Object.assign(class extends FakeRecognizer {}, { available: async () => Promise.reject(new Error('x')) });
    expect(await localStatus(broken)).toBe('none');
  });

  it('asks about on-device speech once per device, and never again if the page died asking', async () => {
    const store = new Map<string, string>();
    const st = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const ok = Object.assign(class extends FakeRecognizer {}, { available: async () => 'available' as const });
    expect(await guardedLocalStatus(ok, st)).toBe('available');
    expect(store.get(CHECK_KEY)).toBe('ok');
    // the page crashed mid-question last time: the marker is still pending
    store.set(CHECK_KEY, 'pending');
    expect(await guardedLocalStatus(ok, st)).toBe('none');
    expect(await guardedLocalStatus(ok, st)).toBe('none');
    expect(store.get(CHECK_KEY)).toBe('crashed');
  });

  it('does not wait on a browser that never answers or never finishes downloading', async () => {
    const store = new Map<string, string>();
    const st = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const silent = Object.assign(class extends FakeRecognizer {}, { available: () => new Promise<never>(() => {}), install: () => new Promise<never>(() => {}) });
    expect(await localStatus(silent, 20)).toBe('none');
    expect(await installLocal(silent, 20)).toBe(false);
    const stuck = Object.assign(class extends FakeRecognizer {}, { available: async () => 'downloading' as const });
    expect(await guardedLocalStatus(stuck, st)).toBe('none');
  });

  it('joins what was heard', () => {
    const res = (t: string) => Object.assign([{ transcript: t }], { isFinal: true });
    expect(transcriptOf([res('put the pulse ox on'), res(' and check her  lungs ')])).toBe('put the pulse ox on and check her lungs');
  });

  it('with the mic left on, each finished phrase is one line', () => {
    const r = (t: string, isFinal: boolean) => Object.assign([{ transcript: t }], { isFinal });
    expect(splitHeard([r('any allergies', true), r(' what hap', false)], 0)).toEqual({ lines: ['any allergies'], interim: 'what hap', next: 1 });
    // later results only: a phrase is never sent twice
    expect(splitHeard([r('any allergies', true), r(' what happened', true)], 1)).toEqual({ lines: ['what happened'], interim: '', next: 2 });
    expect(splitHeard([r('any allergies', true)], 1)).toEqual({ lines: [], interim: '', next: 1 });
  });

  it('explains errors in plain words, and stays quiet about silence', () => {
    expect(errorMessage('not-allowed')).toMatch(/blocked/);
    expect(errorMessage('aborted')).toBeNull();
    expect(errorMessage('no-speech')).toBeNull();
    expect(errorMessage('something-new')).toMatch(/type/);
  });

  it('a spoken line goes through the same matcher as a typed one', () => {
    expect(matchLine('Put the pulse ox on and listen to her lungs').map((s) => s.intents[0])).toEqual(['do:spo2_probe', 'assess:auscultate']);
    expect(matchLine('give eight puffs of Ventolin').map((s) => [s.intents[0], s.value])).toEqual([['give:salbutamol', { value: 8, unit: 'puffs' }]]);
  });
});
