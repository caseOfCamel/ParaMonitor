import { describe, expect, it } from 'vitest';
import { fixHeard } from './heard';
import { matchLine } from './match';

const cases: [string, string][] = [
  ['awful taste the chest', 'auscultate the chest'],
  ["I'm going to oscillate the lungs", "I'm going to auscultate the lungs"],
  ['give sal beautiful 8 puffs', 'give salbutamol 8 puffs'],
  ['put her on see pap at 5', 'put her on CPAP at 5'],
  ['insert an eye gel', 'insert an i-gel'],
  ['start bagging with the b v m', 'start bagging with the BVM'],
  ['check her s p o 2', 'check her SpO2'],
  ['connect etc o2', 'connect EtCO2'],
  ['apply a turn a kit high and tight', 'apply a tourniquet high and tight'],
  ['nasal canola at 2 litres', 'nasal cannula at 2 litres'],
  ['non re breather at 15', 'non-rebreather at 15'],
  ['give dexa methadone 8 mg', 'give dexamethasone 8 mg'],
  ['give ventalin', 'give Ventolin'],
  ['check cab refill', 'check cap refill'],
  ['hold see spine', 'hold C-spine'],
  ['do a head to tow', 'do a head-to-toe'],
];

describe('speech clean-up', () => {
  it.each(cases)('"%s" → "%s"', (heard, meant) => expect(fixHeard(heard)).toBe(meant));

  it('leaves ordinary speech alone', () => {
    for (const s of ['how are you feeling today', 'can you squeeze my hands', 'I want to see the patient', 'tell me what happened', 'are you on any medications', 'I need a stretcher', 'take slow deep breaths', 'what is your name', 'is he talking in full sentences', 'shock assessment', 'introduce myself', 'a big cut on her arm'])
      expect(fixHeard(s)).toBe(s);
  });

  it('turns misheard lines into the right step', () => {
    const step = (s: string) => matchLine(fixHeard(s)).map((m) => m.intents[0]);
    expect(step('awful taste the lungs')).toEqual(['assess:auscultate']);
    expect(step('put her on see pap')).toEqual(['give:cpap']);
    expect(step('give sal beautiful')).toEqual(['give:salbutamol']);
  });
});
