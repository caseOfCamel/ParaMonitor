/**
 * Fixes what speech recognition gets wrong with paramedic words, before the text shows in the
 * box: "awful taste" → "auscultate", "see pap" → "CPAP", "b v m" → "BVM".
 *
 * Three steps, all on the device:
 * 1. Known mishearings (MISHEARD): phrases the browser tends to write for our terms.
 * 2. Spelled-out letters: "e t c o 2" → "EtCO2", when the letters make a known abbreviation.
 * 3. Near misses: an unknown long word one or two letters off a term ("ventalin" → "Ventolin").
 *
 * Only the shared vocabulary is used (the same for every case), so a correction never hints at
 * what the current case needs.
 */
import { editDistance } from './normalize';
import { isKnownWord } from './match';

/** Mishearing → what was meant. Checked in order, whole words only, any case. */
export const MISHEARD: [RegExp, string][] = [
  // exam
  [/\b(awful|offal|also) ?taste\b|\b(oscillate|ask (a|you) late|a ?skull ?tate|us ?cultate|aus ?cult ?eight|oscar late)\b/gi, 'auscultate'],
  [/\b(us|oscar) ?cultation\b/gi, 'auscultation'],
  [/\b(cap|cab|cat|cad) ?re-? ?fill\b/gi, 'cap refill'],
  [/\bhead[- ]?(to|2|too|two)[- ]?(tow|toe|toad)\b/gi, 'head-to-toe'],
  [/\b(die|dia|dye) ?(a )?(for|four) ?(etic|ethic|a tick|attic)\b/gi, 'diaphoretic'],
  [/\b(sigh|sign) ?(a )?(not|knot) ?(ic|ick)\b/gi, 'cyanotic'],
  [/\b(glue|blue) ?(com|commie) ?(eater|meter|metre)\b/gi, 'glucometer'],
  // kit and procedures
  [/\b(see|sea|c|si)[- ]?(pap|pab|pat)\b/gi, 'CPAP'],
  [/\b(eye|i)[- ]?(gel|jell|jel|jail)s?\b/gi, 'i-gel'],
  [/\bsuper[- ]?(glottic|glottal|glotic)\b|\bsupra (glottic|glottal)\b/gi, 'supraglottic'],
  [/\b(turn|torn|tour) ?(a|i|e|uh)? ?(kit|kat|kay|kit's)\b|\btourniquette\b/gi, 'tourniquet'],
  [/\bnasal ?(can you la|can you lah|canola|cannoli|canula|cannola|can ula)\b/gi, 'nasal cannula'],
  [/\bnon[- ]?(re|we|ree)[- ]?(breather|breeder|brother|breathe her|bread her|breed her)\b/gi, 'non-rebreather'],
  [/\b(see|sea)[- ](spine|collar)\b/gi, 'C-$2'],
  [/\b(oprah|okra|opah)\b/gi, 'OPA'],
  [/\b(yank|yankee) ?(hour|our|power|or)\b|\byankower\b/gi, 'Yankauer'],
  [/\b(mag ill|magil|magic hill|maggie l)\b/gi, 'Magill'],
  [/\b(hemo|he mo|heemo) ?static\b|\bhe most attic\b/gi, 'hemostatic'],
  [/\bcap ?(nog|no|know) ?(graphy|griffey|graffiti)\b/gi, 'capnography'],
  [/\b(d|dee|the) fib pads\b/gi, 'defib pads'],
  [/\b(dee|d) fib\b/gi, 'defib'],
  // monitoring
  [/\b(s ?p ?o ?(2|two|to|too)|sp ?02|spo ?two)\b/gi, 'SpO2'],
  [/\b(etc|et cetera|e t c) ?(o ?2|o ?two|02|oh two)\b|\bet ?co ?(2|two)\b/gi, 'EtCO2'],
  // drugs
  [/\b(sal|sell|sow|sol|sound|salt) ?(beautiful|beauty ?mall|butter ?mall|butter ?ball|but a mall|bute a mol|buta ?mall|beta ?mol|b?u?tamal|you tamil|tamil)\b/gi, 'salbutamol'],
  [/\bvent ?(a|o|e|i)? ?lin\b|\bventilin\b|\bvent olin\b/gi, 'Ventolin'],
  [/\bdexa ?meth(a|o)? ?(done|zone|sone|son)\b|\bdex a meth a (zone|sone|done)\b/gi, 'dexamethasone'],
  [/\b(a )?seat a ?(mino|meno|mean o) ?(fen|fin|phen|fun)\b|\bacetaminophin\b|\ba set of mino fen\b/gi, 'acetaminophen'],
  [/\b(eye|i) ?(be|bu|view|b) ?pro ?(fen|fin|phen|fan)\b|\bibuprofin\b/gi, 'ibuprofen'],
  [/\b(epi|eppy|epic|happy) ?(nef|neph|nefer) ?(rin|rine|ron|reen|fun)\b|\bepinephrin\b/gi, 'epinephrine'],
];

/** Abbreviations that are said letter by letter, as the box should show them. */
const SPELLED: Record<string, string> = Object.fromEntries(
  ['BVM', 'NRB', 'OPA', 'NPA', 'SGA', 'CPR', 'AED', 'ECG', 'EKG', 'GCS', 'AVPU', 'LOA', 'LOC', 'CSM', 'CMS', 'BGL', 'CBG', 'BP', 'NIBP', 'MDI', 'OPQRST', 'NKDA', 'ALS', 'EMS', 'IV', 'IM', 'PO', 'SAED', 'LMP', 'DOB', 'TQ', 'PERRL', 'PEARL', 'PMHX', 'SPO2', 'ETCO2', 'BSI', 'PPE', 'MOI', 'SMR', 'DCAPBTLS']
    .map((a) => [a, a]),
);
Object.assign(SPELLED, { SPO2: 'SpO2', ETCO2: 'EtCO2', PMHX: 'PMHx' });

/** Words worth correcting towards: drug names and kit, from the shared vocabulary. */
const TERMS = [
  'salbutamol', 'Ventolin', 'epinephrine', 'adrenaline', 'dexamethasone', 'acetaminophen', 'Tylenol', 'ibuprofen', 'Advil', 'Motrin',
  'auscultate', 'auscultation', 'stethoscope', 'tourniquet', 'hemostatic', 'supraglottic', 'nasopharyngeal', 'oropharyngeal', 'cannula',
  'rebreather', 'capnography', 'defibrillator', 'glucometer', 'diaphoretic', 'cyanotic', 'Yankauer', 'evisceration', 'nebulizer',
];

/** Joins runs of single letters ("b v m", "s.p.o.2") when they spell a known abbreviation. */
function joinLetters(text: string): string {
  return text.replace(/\b[a-z0-9](?:[ .-]+[a-z0-9]\b)+\.?/gi, (run) => {
    const joined = run.replace(/[ .-]/g, '').toUpperCase();
    return SPELLED[joined] ?? run;
  });
}

/** A long word the app doesn't know that's one letter (6-7 letters) or two (8+) from a term. */
function nearTerm(word: string): string | null {
  const w = word.toLowerCase();
  if (w.length < 6 || isKnownWord(w)) return null;
  const max = w.length >= 8 ? 2 : 1;
  let best: string | null = null;
  let bestD = max + 1;
  for (const t of TERMS) {
    if (t[0].toLowerCase() !== w[0] || Math.abs(t.length - w.length) > max) continue;
    const d = editDistance(w, t.toLowerCase());
    if (d < bestD) [best, bestD] = [t, d];
    else if (d === bestD && best !== t) best = null;
  }
  return best && best.toLowerCase() !== w ? best : null;
}

/** What the student most likely said. Leaves everything else as heard. */
export function fixHeard(text: string): string {
  let s = text;
  for (const [re, to] of MISHEARD) s = s.replace(re, to);
  s = joinLetters(s);
  s = s.replace(/[A-Za-z]{6,}/g, (w) => nearTerm(w) ?? w);
  return s.replace(/\s+/g, ' ').trim();
}
