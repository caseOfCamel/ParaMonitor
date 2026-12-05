import { describe, expect, it } from 'vitest';
import { matchLine } from './match';
import { errorMessage, localStatus, makeRecognizer, recognizerClass, SPEECH_WORDS, transcriptOf } from './speech';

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

  it('joins what was heard', () => {
    const res = (t: string) => Object.assign([{ transcript: t }], { isFinal: true });
    expect(transcriptOf([res('put the pulse ox on'), res(' and check her  lungs ')])).toBe('put the pulse ox on and check her lungs');
  });

  it('explains errors in plain words, and stays quiet when the student let go early', () => {
    expect(errorMessage('not-allowed')).toMatch(/blocked/);
    expect(errorMessage('aborted')).toBeNull();
    expect(errorMessage('something-new')).toMatch(/type/);
  });

  it('a spoken line goes through the same matcher as a typed one', () => {
    expect(matchLine('Put the pulse ox on and listen to her lungs').map((s) => s.intents[0])).toEqual(['do:spo2_probe', 'assess:auscultate']);
    expect(matchLine('give eight puffs of Ventolin').map((s) => [s.intents[0], s.value])).toEqual([['give:salbutamol', { value: 8, unit: 'puffs' }]]);
  });
});
