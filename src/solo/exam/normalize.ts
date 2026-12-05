/**
 * Exam mode, matching step 1 and 2: clean a student's line into tokens, and split it into steps.
 *
 * Shorthand, brand names and multi-word terms become one canonical token ("pulse ox" → spo2,
 * "Ventolin" → salbutamol), so later steps compare like with like. Pure functions, no state.
 */

/** Multi-word terms and shorthand → one token. Order matters: longer phrases first. */
const TERMS: [RegExp, string][] = [
  // safety call-outs are not actions
  [/\b(i'?m|you'?re|we'?re|everybody'?s|everyone'?s|all|everyone|everybody|stand) clear\b/g, ' '],
  [/\b(bystanders?|witness(es)?|onlookers?|any ?one (else )?(here|around|on scene|with (him|her|them|the patient))|any ?body (else )?(here|around|with (him|her|them))|who('s| is| else is) (here|around|on scene|with (him|her|them|the patient)))\b/g, ' bystander '],
  // a shock assessment (cap refill and skin) is an exam step, never the AED's Shock or a CSM
  [/\b(cap(illary)? refill,? (and|&) skin( colou?r| temp(erature)?| condition)*|skin( colou?r| temp(erature)?| condition)*,? (and|&) cap(illary)? refill)\b/g, ' shockassess '],
  [/\b(shock (assessment|assess|check|exam|signs|survey)|(assess|assessing|check|checking|look|looking) for (signs of )?shock|signs (and symptoms )?of shock|(in|into) shock|perfusion (check|assessment|status)|(assess|assessing|check|checking) (the )?perfusion)\b/g, ' shockassess '],
  // the primary survey's sweep for life threats, not a head-to-toe exam
  [/\b(rapid (body|primary)( (survey|check|sweep|scan|assessment|exam))?|(quick )?body (survey|sweep)|rapid survey|quick body (survey|check|sweep|scan)|(look|looking|check|checking|sweep|sweeping|scan|scanning) for (any )?(major|massive|severe|life[- ]?threatening|catastrophic) (bleed|bleeds|bleeding|hemorrhage|haemorrhage)|blood sweep|life[- ]?threat(s|ening)?( (assessment|check|sweep|survey|scan|exam))?)\b/g, ' lifethreat '],
  [/\b(introduc(e|es|ed|ing|tions?)( (myself|ourselves|my ?self|us|me))?|my name('?s| is)( [a-z]+)?|we'?re (the |your )?paramedics|i'?m (a |the |your )?paramedic|i'?m ([a-z]+ )?(with|from) (the )?(ems|paramedics?|paramedic service|ambulance)|this is my partner)\b/g, ' introduce '],
  [/\b(turn|bump|crank|titrate|bring|go)\b([a-z0-9 .]{0,14}?)\bup\b|\bincrease\b/g, ' increase $2 '],
  [/\b(turn|bring|titrate|drop|go)\b([a-z0-9 .]{0,14}?)\bdown\b|\b(decrease|lower|reduce)\b/g, ' decrease $2 '],
  [/\b(swap|switch|change|trade|rotate|take over)( out| off)?\b/g, ' switch '],
  [/\b(short(ness)? of breath|sob|dyspn(o)?ea|trouble breathing|difficulty breathing|hard to breathe)\b/g, ' sob '],
  [/\b(lights and sirens|code 4|emergent(ly)?|priority 4|urgent(ly)?|rapid(ly)?|asap)\b/g, ' urgent '],
  [/\b(last (menstrual )?period|lmp|menstrual|pregnant|pregnancy|expecting)\b/g, ' pregnancy '],
  [/\b(every ?day|daily|regularly|on a regular basis)\b/g, ' daily '],
  // "last" with anything about eating or drinking is the last oral intake, not a last dose
  [/\blast\b[a-z' ]{0,30}?\b(eat|ate|eaten|eating|drink|drank|drunk|drinking|food|meal|consume|consumed|consuming|oral|intake|snack)\b|\b(ate|eaten|drank|consumed) last\b/g, ' lastoral '],
  [/\b(last time you took|last took|last dose|last used)\b/g, ' lastdose '],
  [/\b(sweaty|diaphoretic|clammy|pale|pallor|cyanotic|cyanosis|mottled|flushed|grey|gray|ashen)\b/g, ' skinsign '],
  [/\b(radial|carotid|brachial|femoral|pedal)( pulse)?\b/g, ' pulse '],
  [/\b(wiggle (your )?(fingers|toes)|squeeze my (hand|fingers)|feel me touch(ing)?)\b/g, ' csm '],
  [/\b(wet|moist|saline[- ]soaked|damp)\b/g, ' moist '],
  [/\bimmobili[sz]e (the |his |her |their )?neck\b/g, ' spine '],
  [/\b(electrodes?|stickers)\b/g, ' ecg '],
  [/\banaly[sz](e|es|ed|ing|is)\b/g, ' analyze '],
  [/\b(full|whole|entire)\b/g, ' '],
  [/\bre-?(check|assess|evaluate|eval)(ed|ing)?\b|\b(once more|1 more time|again)\b/g, ' check '],
  // monitoring
  [/\b(pulse ?ox(imetry|imeter)?|o2 sat(uration)?s?|oxygen sat(uration)?s?|sp ?o2|sats?|saturations?|oximeter|oximetry)\b/g, ' spo2 '],
  [/\b(end[- ]?tidal( co2)?|et ?co2|capnograph(y|er)|capno(meter)?|nasal capno)\b/g, ' etco2 '],
  [/\b(blood pressures?|bps?|nibp|b\/p)\b/g, ' bp '],
  [/\b(3|three|4|four|12|twelve)[- ]?leads?\b|\b(ecg|ekg|cardiac monitor(ing)?|heart monitor|leads)\b/g, ' ecg '],
  [/\b(defib(rillator|rillation)?|aed|defib pads|pads)\b/g, ' defib '],
  [/\b(temp(erature)?|thermometer)\b/g, ' temp '],
  [/\b(blood (sugar|glucose)|glucometer|glucose|bgl|cbg|sugars?|dextro|d stick|dextrostix)\b/g, ' bgl '],
  // airway and breathing
  [/\b(o2|oxygen|02)\b/g, ' oxygen '],
  [/\b(non[- ]?re[- ]?breath(er|ing)?s?( mask)?|nrbs?|nrbm|rebreather mask|high flow mask)\b/g, ' nrb '],
  [/\b(nasal cannula[es]?|nasal prongs?|nc|n\/c|prongs)\b/g, ' cannula '],
  [/\b(bag[- ]valve[- ]mask|bag[- ]?mask|bvm|ambu( bag)?|bagging|bag (him|her|them|the patient)|bag)\b/g, ' bvm '],
  [/\b(oro ?pharyngeal( airway)?|oral airway|opas?|guedel)\b/g, ' opa '],
  [/\b(naso ?pharyngeal( airway)?|nasal airway|npas?|nasal trumpet|trumpet)\b/g, ' npa '],
  [/\b(supra ?glottic( airway)?( device)?|sgas?|i[- ]?gels?|king( airway| lt| tube)?|lmas?|laryngeal mask( airway)?)\b/g, ' sga '],
  [/\b(pocket mask|pocket face mask|face shield|mouth to mask)\b/g, ' pocketmask '],
  [/\bc[- ]?pap\b/g, ' cpap '],
  [/\b(heimlich|abdominal thrusts?|back blows?|back slaps?|chest thrusts?|magills?( forceps)?)\b/g, ' thrusts '],
  [/\b(head[- ]tilt[- ]chin[- ]lift|chin lift|jaw thrust|head tilt)\b/g, ' airwaymanoeuvre '],
  [/\b(lung sounds?|breath sounds?|air entry|auscultat(e|ion|ing)|stethoscope|steth)\b/g, ' lungsounds '],
  [/\b(resp(iratory)? rate|resps?|respirations?|rr)\b/g, ' resprate '],
  // circulation and trauma
  [/\b(cat|c[- ]a[- ]t|tq|tourniquets?|tournequet|tourniqet|torniquet|turniquet)\b/g, ' tourniquet '],
  [/\b(hemostatic|haemostatic|quick ?clot|quikclot|combat gauze|celox|hemo ?gauze)\b/g, ' hemostatic '],
  [/\b(c[- ]?spine|spinal motion restriction|smr|spinal precautions|spinal immobili[sz]ation|cervical collar|c[- ]?collar|collar|spine board|backboard|long board|scoop|vacuum mattress|manual (in[- ]line|inline) (stabili[sz]ation|stab))\b/g, ' spine '],
  [/\b(csms?|cms|circulation sensation (and )?motor|distal pulses?|cap(illary)? refill|sensation and movement|pms)\b/g, ' csm '],
  [/\b(gcs|glasgow( coma scale)?)\b/g, ' gcs '],
  [/\b(locs?|loas?|level of (consciousness|awareness|alertness)|avpu|mental status|alert and oriented|a ?(&|and) ?o( ?x ?[1-4])?|aox[1-4]|orient(ed|ation))\b/g, ' loa '],
  [/\b(head[- ]to[- ]toe|secondary (survey|assessment)|full body (exam|check|sweep|assessment)|rapid trauma (scan|assessment|exam)|dcap ?btls|dcapbtls|rapid trauma)\b/g, ' headtotoe '],
  [/\b(scene (size[- ]?up|survey|safe(ty)?|assessment)|bsi|ppe|gloves?|is (the )?scene safe|scene)\b/g, ' scene '],
  [/\b(cpr|chest compressions?|compressions?)\b/g, ' cpr '],
  // history
  [/\b(past medical history|medical history|pmhx?|pmh|hx|medical conditions?|health (problems?|conditions?|issues?)|medical problems?|history)\b/g, ' pmhx '],
  [/\b(medications?|meds|medicines?|prescriptions?|pills|tablets)\b/g, ' meds '],
  [/\b(blood thinners?|anticoagulants?|warfarin|coumadin|eliquis|apixaban|xarelto|rivaroxaban|pradaxa|plavix|clopidogrel|thinners)\b/g, ' thinners '],
  [/\b(steroids?|prednisone|prednisolone|cortisone|corticosteroids?)\b/g, ' steroids '],
  [/\b(nsaids?|anti[- ]inflammator(y|ies))\b/g, ' nsaid '],
  [/\b(nkda|allerg(y|ies|ic))\b/g, ' allergies '],
  [/\b(opqrst|sample)\b/g, ' '],
  [/\b(date of birth|dob|birthday|birth date)\b/g, ' dob '],
  [/\b(last oral intake|last (meal|ate|drink|food)|eat(en)? (anything|today|last))\b/g, ' lastoral '],
  [/\b(scale of (0|zero|1|one) to (10|ten)|out of (10|ten)|pain scale|pain score|rate (the|your) pain|how bad)\b/g, ' severity '],
  [/\b(radiat(e|es|ing|ion)|spread|go anywhere|travel|move anywhere)\b/g, ' radiate '],
  // drugs: brand names and misspellings → the directive item
  [/\b(salbutamol|salbutomol|salbuterol|salbutemol|salbutamal|sulbutamol|albuterol|ventolin|ventalin|puffer|inhaler|mdi|neb(ulizer|ulised|ulized|ule)?s?)\b/g, ' salbutamol '],
  [/\b(epinephrine|epinepherine|epinephrin|epi|adrenaline|adrenalin|epi ?pen)\b/g, ' epinephrine '],
  [/\b(dexamethasone|dexamethazone|dexamethasome|dex|decadron)\b/g, ' dexamethasone '],
  [/\b(acetaminophen|acetaminophin|acetominophen|acetamenophen|tylenol|paracetamol|apap)\b/g, ' acetaminophen '],
  [/\b(ibuprofen|ibuprophen|ibuprofin|ibuprofein|advil|motrin)\b/g, ' ibuprofen '],
  [/\b(ems|911|9-1-1|als|paramedics?|medics?|another (unit|crew|truck)|second (unit|crew)|fire( department)?|supervisor)\b/g, ' backup '],
  [/\b(hospital|er|ed|emerg(ency)?( department)?|trauma (centre|center|team)|receiving|base hospital)\b/g, ' hospital '],
];

/** Words that carry no meaning for matching. */
const STOP = new Set(
  (
    "a an the i i'm im i'll ill we we're we'll lets let's let us you you're your yours he she her him his hers they them their it its this that these those " +
    'is are am was were be been being do does did doing done have has had having will would shall should can could may might must ' +
    'to of in on at for with from by about into onto over up down out as so then just now okay ok alright right um uh uhm er hmm ' +
    'please quickly quick going gonna wanna want need needs needed like go get got gotta grab why some any anything something all also too very really ' +
    'me my mine our ours ma am sir maam miss mister mr mrs ms buddy friend partner patient pt there here what whats which who ' +
    'tell know think see make sure take taking put putting place placing keep and or but if us today hi hello hey'
  ).split(' '),
);

/** Lowest-meaning words some steps still need ("stop", "off", "again") are handled by the matcher. */
export const KEEP_FOR_NEGATION = /\b(don'?t|do not|dont|never|not|won'?t|wont|shouldn'?t|no need|hold off|withhold|instead of|cancel)\b/;

/** Light stemming: plurals and -ing / -ed. Keeps short words and canonical tokens as they are. */
export function stem(w: string): string {
  if (w.length <= 4 || /\d/.test(w)) return w;
  if (w.endsWith('ies') && w.length > 5) return `${w.slice(0, -3)}y`;
  if (w.endsWith('ing') && w.length > 6) return w.slice(0, -3);
  if (w.endsWith('ed') && w.length > 5) return w.slice(0, -2);
  if (w.endsWith('es') && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) return w.slice(0, -1);
  return w;
}

/** A number the student gave, with its unit when they said one. */
export interface Value {
  value: number;
  unit?: 'L/min' | 'cmH2O' | 'puffs' | 'mg' | 'mcg';
}

const UNIT: [RegExp, Value['unit']][] = [
  [/^(l|lpm|litres?|liters?|l\/min|lpms)$/, 'L/min'],
  [/^(cm|cmh2o|cmsh2o|centimet(er|re)s?)$/, 'cmH2O'],
  [/^puffs?$/, 'puffs'],
  [/^(mg|milligrams?|migs)$/, 'mg'],
  [/^(mcg|micrograms?|mics)$/, 'mcg'],
];

const WORD_NUMBERS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12', fifteen: '15' };

/** Lower case, numbers as digits, punctuation out (keeping decimal points and slashes). */
export function clean(line: string): string {
  return line
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen)\b/g, (w) => WORD_NUMBERS[w])
    .replace(/(\d) point (\d)/g, '$1.$2')
    .replace(/[^a-z0-9.'/\- ]+/g, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Clause {
  /** The student's words for this step. */
  text: string;
  tokens: string[];
  value?: Value;
  negated: boolean;
}

/** One step's words → canonical, stemmed tokens without stop words, plus any number and unit. */
export function toClause(text: string): Clause {
  let s = ` ${clean(text)} `;
  const negated = KEEP_FOR_NEGATION.test(s) && !/\b(not breathing|no pulse|not responding|not moving)\b/.test(s);
  let value: Value | undefined;
  // a number that isn't part of a word (spo2, o2, etco2)
  const num = /(?<![a-z\d.])(\d+(?:\.\d+)?)\s*([a-z/0-9]+)?/.exec(s.replace(/\b(3|three|4|four|12|twelve)[- ]?leads?\b/g, ' '));
  if (num) {
    const unit = UNIT.find(([re]) => re.test(num[2] ?? ''))?.[1];
    value = { value: Number(num[1]), ...(unit ? { unit } : {}) };
  }
  for (const [re, token] of TERMS) s = s.replace(re, token);
  const tokens = s
    .split(' ')
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter((w) => w && !STOP.has(w) && !/^\d+(\.\d+)?$/.test(w) && !UNIT.some(([re]) => re.test(w)))
    .map((w) => w.replace(/'/g, ''))
    .map(stem);
  return { text: text.trim(), tokens, value, negated };
}

/**
 * Splits a line into the steps in it: "check airway and breathing, then NRB at 15" →
 * ["check airway", "breathing", "NRB at 15"]. The matcher decides whether to use the split.
 */
/** Phrases with "and" in them that are one step, not two. */
const JOINED = /\b(lights and sirens|sling and swath(e)?|load and go|look,? listen,? and feel|signs and symptoms|alert and oriented|circulation,? sensation,? and (motor|movement)|sensation and (motor|movement)|colou?r,? temp(erature)?,? and condition|colou?r and temp(erature)?|name and (date of birth|dob|birthday)|region and radiation|equal and reactive|eyes,? verbal,? and motor|rate and (depth|quality|rhythm)|fevers? (and|or) chills|nauseous (and|or) dizzy|heart (and|or) lung|asthma (and|or) copd|(back|front) and (back|front)|in and out|sharp,? dull,? or crushing|better or worse)\b/gi;

export function splitLine(line: string): string[] {
  return line
    .replace(JOINED, (m) => m.replace(/,/g, '').replace(/ (and|or) /gi, ' $1_ '))
    .split(/\s*(?:[,;]|(?<=[?!])|\.(?!\d)|\band then\b|\bthen\b|\band also\b|\balso\b|\band\b|\b&\b|\+)\s*/i)
    .map((p) => p.replace(/ (and|or)_ /gi, ' $1 ').trim())
    .filter((p) => p.length > 0);
}

/** Words that the clean-up turns into a canonical token, for spelling correction ("medicatoins" → meds). */
export const ALIASES = [
  'albuterol', 'salbutamol', 'ventolin', 'nebulizer', 'inhaler', 'epinephrine', 'adrenaline', 'dexamethasone', 'acetaminophen', 'tylenol', 'ibuprofen', 'paracetamol',
  'medications', 'medication', 'medicines', 'prescriptions', 'allergies', 'allergic', 'auscultate', 'auscultation', 'stethoscope', 'respirations', 'glucometer', 'glucose',
  'tourniquet', 'oxygen', 'saturation', 'oximeter', 'cannula', 'rebreather', 'temperature', 'thermometer', 'hemostatic', 'defibrillator', 'compressions', 'capnography',
  'nasopharyngeal', 'oropharyngeal', 'supraglottic', 'anticoagulants', 'warfarin', 'steroids', 'prednisone', 'diaphoretic', 'cyanotic', 'evisceration', 'electrodes',
];

/** Edit distance with adjacent swaps (Damerau-Levenshtein, restricted). */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
