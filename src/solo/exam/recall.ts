/**
 * Exam mode phase 4: the recall-style Directive check. The student types the indication, the
 * conditions they checked and the contraindications they ruled out, in their own words. Each is
 * matched on the device against every directive's indications and every condition and
 * contraindication in the catalog, so what gets recognised never hints at what this drug needs.
 * Pure logic, no React.
 */
import { FACTS, type FactId } from '../../cases/catalog';
import { DIRECTIVES, ITEMS, type Condition, type ItemId } from '../../cases/directives';
import type { DirectiveAttempt } from '../../cases/types';
import { SOLO_ITEMS, unitsFor, type DirectiveForm } from '../directiveForm';
import { Bank, decideRanked, rankIn } from './match';
import { clean, splitLine, toClause, type Value } from './normalize';

// ---------- indications ----------

/** Ways to say each indication (and the decoys), keyed by indication id. 'none' = not indicated. */
const INDICATIONS: Record<string, string[]> = {
  bronchoconstriction: [
    'respiratory distress and suspected bronchoconstriction',
    'bronchoconstriction',
    'bronchospasm',
    'wheezing',
    'wheezes',
    'wheeze',
    'respiratory distress with wheezing',
    'short of breath with wheezes',
    'asthma attack',
    'asthma exacerbation',
    'tight chest and wheezing',
    'reactive airway disease',
    'constricted airways',
    'narrowed airways',
  ],
  decoy_pneumonia: ['respiratory distress with crackles and fever', 'pneumonia', 'chest infection', 'crackles and fever', 'fever and productive cough'],
  decoy_anaphylaxis: ['anaphylaxis', 'allergic reaction', 'anaphylactic reaction', 'hives and swelling'],
  cpap: [
    'severe respiratory distress with signs of acute pulmonary edema or copd exacerbation',
    'pulmonary edema',
    'acute pulmonary edema',
    'chf',
    'congestive heart failure',
    'heart failure',
    'fluid in the lungs',
    'crackles',
    'rales',
    'copd exacerbation',
    'severe copd exacerbation',
    'severe respiratory distress from copd',
    'severe sob with crackles',
    'cardiogenic pulmonary edema',
    'flash pulmonary edema',
    'ape',
    'acute pulmonary oedema',
  ],
  decoy_asthma: ['severe respiratory distress from an asthma exacerbation', 'severe asthma', 'severe asthma attack'],
  decoy_hypoxia: ['any patient with spo2 below 90', 'low sats', 'hypoxia', 'hypoxic', 'low oxygen'],
  sga: [
    'needs ventilation or airway control and other airway management is ineffective',
    'airway control',
    'cant maintain airway',
    'secure the airway',
    'secure airway',
    'bvm ineffective',
    'opa not working',
    'ineffective ventilation',
    'needs a secured airway',
    'airway management ineffective',
    'unable to ventilate',
    'needs ventilation',
    'difficult to ventilate',
    'cardiac arrest airway',
    'cant ventilate with the bvm',
    'cant ventilate',
    'bvm not working',
    'cant get good chest rise',
  ],
  decoy_unconscious: ['any unconscious patient', 'unconscious', 'unresponsive patient', 'decreased loa'],
  decoy_vomit: ['vomiting with an intact gag reflex', 'vomiting'],
  pain: ['pain', 'painful', 'pain relief', 'pain control', 'analgesia', 'hurts', 'in pain', 'pain 8 out of 10', 'musculoskeletal pain', 'injury pain', 'headache', 'fracture pain'],
  decoy_fever: ['fever', 'febrile', 'high temperature'],
  decoy_anxiety: ['anxiety', 'anxious', 'panic attack', 'calm them down'],
  none: ['not indicated', 'no indication', 'not needed', 'doesnt meet the indication', 'none'],
};

/** Every indication's plain label, for the chip once it's recognised. */
export function indicationLabel(id: string): string {
  if (id === 'none') return 'Not indicated for this patient';
  for (const d of Object.values(DIRECTIVES)) {
    const c = d.indicationChoices.find((x) => x.id === id);
    if (c) return c.label;
  }
  return id;
}

/**
 * The indications a typed answer is compared with: this directive's choices and decoys, every
 * other directive's real indication, and "not indicated".
 */
function indicationKeys(item: ItemId): string[] {
  const own = DIRECTIVES[ITEMS[item].directive].indicationChoices.map((c) => c.id);
  const others = Object.entries(DIRECTIVES)
    .filter(([id]) => id !== ITEMS[item].directive)
    .map(([, d]) => d.indicationChoices[0].id);
  return [...own, ...others, 'none'];
}

const indicationBanks = new Map<ItemId, Bank<string>>();
function indicationBank(item: ItemId): Bank<string> {
  let b = indicationBanks.get(item);
  if (!b) indicationBanks.set(item, (b = new Bank<string>(Object.fromEntries(indicationKeys(item).map((k) => [k, INDICATIONS[k]])))));
  return b;
}

export interface Recognised<K> {
  outcome: 'sure' | 'close' | 'none';
  keys: K[];
}

export function matchIndication(item: ItemId, text: string): Recognised<string> {
  const c = toClause(text);
  return decideRanked(rankIn(indicationBank(item), c.tokens).slice(0, 3));
}

// ---------- conditions ----------

export type ConditionConcept = 'age' | 'rr' | 'sys' | 'spo2' | 'hr' | 'accessory' | 'bvm' | 'asthma' | 'copd' | 'packyears' | 'nogag' | 'loa';

export const CONDITION_LABELS: Record<ConditionConcept, string> = {
  age: 'Age',
  rr: 'Resp rate',
  sys: 'Systolic BP',
  spo2: 'SpO2',
  hr: 'Heart rate',
  accessory: 'Accessory muscle use',
  bvm: 'BVM ventilation required',
  asthma: 'History of asthma',
  copd: 'History of COPD',
  packyears: '20 pack-year smoking history',
  nogag: 'No gag reflex',
  loa: 'Unaltered LOA',
};

const CONDITIONS: Record<ConditionConcept, string[]> = {
  age: ['age', 'adult', 'over 18', '18 or older', 'years old', 'older than 12', 'yo', 'aged'],
  rr: ['resp rate', 'rr', 'respirations', 'breathing rate', 'rate of breathing', 'tachypneic', 'tachypnea', 'breaths per minute'],
  sys: ['bp', 'blood pressure', 'systolic', 'sbp', 'systolic pressure', 'pressure'],
  spo2: ['spo2', 'sats', 'oxygen saturation', 'hypoxic', 'hypoxia', 'sat'],
  hr: ['heart rate', 'hr', 'pulse rate', 'tachycardic', 'tachycardia'],
  accessory: ['accessory muscle use', 'using accessory muscles', 'accessory muscles', 'tripod', 'tripoding', 'retractions', 'intercostal retractions', 'increased work of breathing'],
  bvm: ['bvm ventilation required', 'needs bvm', 'requires bvm', 'bagging', 'needs to be bagged', 'assisted ventilation', 'needs ventilation'],
  asthma: ['history of asthma', 'asthma', 'asthmatic', 'known asthmatic'],
  copd: ['history of copd', 'copd', 'emphysema', 'chronic bronchitis'],
  packyears: ['20 pack years', 'pack years', 'smoker', 'smoking history', 'heavy smoker'],
  nogag: ['no gag reflex', 'gag reflex', 'absent gag', 'gag'],
  loa: ['unaltered loa', 'loa', 'alert', 'alert and oriented', 'gcs 15', 'normal loa', 'conscious and alert', 'aox4'],
};
const CONDITION_BANK = new Bank<ConditionConcept>(CONDITIONS);

/** The concepts that answer an item's condition. */
export function conceptsFor(c: Condition): ConditionConcept[] {
  switch (c.kind) {
    case 'age':
      return ['age'];
    case 'vital':
      return [c.vital];
    case 'fact':
      return c.fact === 'bvm_required'
        ? ['bvm']
        : c.fact === 'asthma_history'
          ? ['asthma']
          : c.fact === 'copd_history'
            ? ['copd']
            : c.fact === 'pack_years_20'
              ? ['packyears']
              : c.fact === 'gag_reflex'
                ? ['nogag']
                : c.fact === 'altered_loa'
                  ? ['loa']
                  : c.fact === 'accessory_muscles'
                    ? ['accessory']
                    : [];
    case 'either':
      return c.of.flatMap(conceptsFor);
  }
}

// ---------- contraindications ----------

/** 'allergies' stands for every allergy fact at once ("no allergies" rules them all out). */
export type ContraConcept = FactId | 'allergies';

const ALLERGY_FACTS: FactId[] = ['allergy_salbutamol', 'allergy_epinephrine', 'allergy_steroids', 'allergy_acetaminophen', 'allergy_nsaid'];

const CONTRAS: Partial<Record<ContraConcept, string[]>> = {
  allergies: ['allergies', 'nkda', 'allergic', 'drug allergies', 'any allergies'],
  allergy_salbutamol: ['allergic to salbutamol', 'salbutamol allergy', 'sensitivity to salbutamol'],
  allergy_epinephrine: ['allergic to epinephrine', 'epinephrine allergy', 'sensitivity to epinephrine'],
  allergy_steroids: ['allergic to steroids', 'steroid allergy', 'sensitivity to steroids', 'allergic to dexamethasone'],
  allergy_acetaminophen: ['allergic to acetaminophen', 'acetaminophen allergy'],
  allergy_nsaid: ['nsaid allergy', 'allergic to nsaids', 'asa allergy', 'allergic to aspirin', 'allergic to ibuprofen', 'aspirin allergy'],
  on_steroids: ['on steroids', 'taking steroids', 'currently on steroids', 'oral steroids', 'already had steroids', 'on oral or parenteral steroids'],
  fever: ['fever', 'febrile', 'high temperature', 'temp'],
  cant_sit_upright: ['unable to sit upright', 'cant sit up', 'able to sit upright', 'sit upright', 'sitting up'],
  cant_cooperate: ['unable to cooperate', 'cooperative', 'can cooperate', 'uncooperative', 'cant follow commands', 'follows commands'],
  asthma_exacerbation: ['asthma exacerbation', 'asthma attack', 'acute asthma'],
  pneumothorax: ['pneumothorax', 'suspected pneumothorax', 'collapsed lung', 'ptx', 'tension pneumothorax', 'pneumo'],
  unprotected_airway: ['unstable or unprotected airway', 'unprotected airway', 'unstable airway', 'airway protected', 'patent airway', 'can protect airway'],
  major_trauma_head_torso: ['major trauma or burns to the head or torso', 'major trauma', 'head or torso trauma', 'burns', 'head trauma', 'chest trauma', 'torso trauma'],
  tracheostomy: ['tracheostomy', 'trach', 'stoma'],
  fbao: ['foreign body airway obstruction', 'fbao', 'choking', 'airway obstruction', 'obstructed airway', 'foreign body'],
  esophageal_disease: ['known esophageal disease', 'esophageal disease', 'esophageal varices', 'esophagus problems'],
  oropharyngeal_trauma: ['oropharyngeal trauma', 'mouth trauma', 'facial trauma', 'trauma to the mouth or throat', 'oral trauma'],
  caustic_ingestion: ['caustic ingestion', 'swallowed something caustic', 'ingested chemicals', 'drank bleach', 'corrosive ingestion'],
  acetaminophen_4h: ['acetaminophen in the last 4 hours', 'took acetaminophen', 'had acetaminophen', 'recent acetaminophen', 'acetaminophen 4 hours'],
  liver_disease: ['liver disease', 'liver failure', 'cirrhosis', 'hepatic disease', 'liver problems'],
  vomiting: ['active vomiting', 'vomiting', 'throwing up', 'nausea and vomiting'],
  cant_take_oral: ['cant take oral medications', 'unable to swallow', 'can swallow', 'able to swallow', 'can take pills', 'npo', 'swallowing'],
  ischemic_chest_pain: ['suspected ischemic chest pain', 'ischemic chest pain', 'cardiac chest pain', 'chest pain', 'acs', 'suspected mi', 'heart attack'],
  nsaid_6h: ['nsaid in the last 6 hours', 'took ibuprofen', 'recent nsaid', 'nsaid 6 hours', 'had an nsaid'],
  anticoagulants: ['taking anticoagulants', 'anticoagulants', 'blood thinners', 'on warfarin', 'on blood thinners'],
  active_bleeding: ['active bleeding', 'bleeding', 'hemorrhage', 'uncontrolled bleeding'],
  peptic_ulcer: ['peptic ulcer or gi bleed', 'peptic ulcer', 'gi bleed', 'stomach ulcer', 'ulcer', 'gi bleeding'],
  pregnant: ['pregnancy', 'pregnant', 'could be pregnant'],
  asthma_no_prior_nsaid: ['asthma with no prior nsaid use', 'asthmatic never had nsaids', 'taken nsaids before', 'prior nsaid use', 'tolerated nsaids before'],
  cva_tbi_24h: ['cva or tbi in the last 24 hours', 'stroke', 'recent stroke', 'head injury', 'tbi', 'cva', 'traumatic brain injury'],
  renal_impairment: ['renal impairment', 'kidney disease', 'kidney failure', 'renal failure', 'dialysis', 'kidney problems'],
};
const CONTRA_BANK = new Bank<ContraConcept>(CONTRAS);

export const contraLabel = (k: ContraConcept) => (k === 'allergies' ? 'Allergies' : FACTS[k]);

/** The facts a concept speaks for. */
export const factsOf = (k: ContraConcept): FactId[] => (k === 'allergies' ? ALLERGY_FACTS : [k]);

/**
 * Facts whose name is the bad case ("unable to sit upright"), with the words that mean it's fine
 * ("sitting upright", "cooperative"), so those lines read as ruled out.
 */
const FINE: Partial<Record<FactId, RegExp>> = {
  cant_sit_upright: /\b(able to sit|can sit|sitting|sits)\b/,
  cant_cooperate: /\b(cooperative|cooperating|can cooperate|follows commands|following commands)\b/,
  unprotected_airway: /\b(patent|protected|protecting|maintaining)\b/,
  cant_take_oral: /\b(can swallow|able to swallow|can take|swallowing (ok|fine))\b/,
  asthma_no_prior_nsaid: /\b(before|prior|previously|tolerated)\b/,
};
const BAD = /\b(unable|cant|can't|cannot|uncooperative|unprotected|unstable|never)\b/;
const NEGATIVE = /\b(no|not|denies|denied|none|negative|nkda|without|nil|neg)\b/;

/** Present (true), ruled out (false), or not clear from the words (null). */
export function presentFromText(k: ContraConcept, text: string): boolean | null {
  const s = clean(text);
  const fine = k !== 'allergies' ? FINE[k] : undefined;
  if (fine) {
    if (fine.test(s) && !BAD.test(s)) return false;
    return null;
  }
  if (NEGATIVE.test(s)) return false;
  return null;
}

// ---------- reading a typed answer ----------

export interface ConditionChip {
  concept: ConditionConcept;
  text: string;
  value?: number;
  met: boolean | null;
}

export interface ContraChip {
  concept: ContraConcept;
  text: string;
  present: boolean | null;
}

export interface Unclear<K> {
  text: string;
  /** One or two concepts to offer as "Did you mean"; empty when nothing came close. */
  options: K[];
}

/** "no", "not"... say whether something is there, not what it is, so they don't count in matching. */
const NEG_TOKEN = /^(no|not|non|denie|denied|deny|none|negative|neg|nil|without|never)$/;

function read<K extends string>(bank: Bank<K>, text: string, dropNegation: boolean): { sure: { key: K; text: string; value?: Value }[]; unclear: Unclear<K>[] } {
  const sure: { key: K; text: string; value?: Value }[] = [];
  const unclear: Unclear<K>[] = [];
  for (const part of splitLine(text)) {
    const c = toClause(part);
    const tokens = dropNegation ? c.tokens.filter((t) => !NEG_TOKEN.test(t)) : c.tokens;
    if (!tokens.length) continue;
    const r = decideRanked(rankIn(bank, tokens).slice(0, 3));
    if (r.outcome === 'sure') sure.push({ key: r.keys[0], text: c.text, ...(c.value ? { value: c.value } : {}) });
    else unclear.push({ text: c.text, options: r.keys });
  }
  return { sure, unclear };
}

/** Concepts that come with a number: the vitals and age. */
export const WITH_VALUE = new Set<ConditionConcept>(['age', 'rr', 'sys', 'spo2', 'hr']);

/** A chip for a concept the student picked from "Did you mean". */
export const conditionChip = (concept: ConditionConcept, text: string): ConditionChip => {
  const v = toClause(text).value;
  return { concept, text, ...(v && WITH_VALUE.has(concept) ? { value: v.value } : {}), met: null };
};
export const contraChip = (concept: ContraConcept, text: string): ContraChip => ({ concept, text, present: presentFromText(concept, text) });

export function readConditions(text: string): { chips: ConditionChip[]; unclear: Unclear<ConditionConcept>[] } {
  const { sure, unclear } = read(CONDITION_BANK, text, false);
  return { chips: sure.map((x) => ({ concept: x.key, text: x.text, ...(x.value && WITH_VALUE.has(x.key) ? { value: x.value.value } : {}), met: null })), unclear };
}

export function readContras(text: string): { chips: ContraChip[]; unclear: Unclear<ContraConcept>[] } {
  const { sure, unclear } = read(CONTRA_BANK, text, true);
  return { chips: sure.map((x) => contraChip(x.key, x.text)), unclear };
}

/** Adds chips, replacing an earlier chip for the same concept. */
export function mergeChips<T extends { concept: string }>(list: T[], add: T[]): T[] {
  const out = [...list];
  for (const c of add) {
    const i = out.findIndex((x) => x.concept === c.concept);
    if (i >= 0) out[i] = c;
    else out.push(c);
  }
  return out;
}

// ---------- the whole form ----------

export interface RecallForm {
  /** Recognised indications, in the order typed. */
  indications: string[];
  conditions: ConditionChip[];
  contras: ContraChip[];
  give: boolean | null;
  patient: boolean;
  formulation: string;
  route: DirectiveForm['route'];
  dose: string;
  unit: DirectiveForm['unit'];
  /** Typed answers the app couldn't place: kept as written, never refused. */
  words: { indication: string[]; conditions: string[]; contras: string[] };
}

export function emptyRecall(item: ItemId): RecallForm {
  const it = ITEMS[item];
  const single = it.type === 'procedure' && it.formulations.length === 1 ? it.formulations[0] : null;
  return {
    indications: [],
    conditions: [],
    contras: [],
    give: null,
    patient: false,
    formulation: single?.id ?? '',
    route: single && single.routes.length === 1 ? single.routes[0] : '',
    dose: '',
    unit: unitsFor(item)[0] ?? 'mg',
    words: { indication: [], conditions: [], contras: [] },
  };
}

/**
 * The drug box for "Right drug": every formulation of every directive drug in solo, look-alikes
 * included, so the list doesn't point at the answer. Procedures keep their own equipment.
 */
export function drugBox(item: ItemId): { id: string; label: string }[] {
  if (ITEMS[item].type !== 'drug') return ITEMS[item].formulations.map((f) => ({ id: f.id, label: f.label }));
  return SOLO_ITEMS.flatMap((id) => (ITEMS[id].type === 'drug' ? ITEMS[id].formulations : []))
    .map((f) => ({ id: f.id, label: f.label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** What still blocks submitting: the indication, the decision, and for a give the drug, route and dose. */
export function recallMissing(item: ItemId, f: RecallForm): string[] {
  const out: string[] = [];
  if (!f.indications.length && !f.words.indication.length) out.push('indication');
  if (f.give == null) out.push('decision');
  if (f.give) {
    if (!f.formulation) out.push(ITEMS[item].type === 'drug' ? 'drug' : 'equipment');
    if (!f.route) out.push('route');
    if (unitsFor(item).length && !(Number(f.dose) > 0)) out.push('dose');
  }
  return out;
}

/** Chips still waiting for Met / Not met or Present / Ruled out. */
export const recallUnset = (f: RecallForm) => f.conditions.filter((c) => c.met == null).length + f.contras.filter((c) => c.present == null).length;

/**
 * The one indication the checker scores, from all the student listed: the directive's own if it's
 * there, else the first real one, else "not indicated". Words the app couldn't place aren't "not
 * indicated": they're 'unplaced' and checked in the debrief.
 */
export function scoredIndication(item: ItemId, f: Pick<RecallForm, 'indications' | 'words'>): string {
  const own = ITEMS[item].indication.id;
  if (f.indications.includes(own)) return own;
  const real = f.indications.find((k) => k !== 'none');
  if (real) return real;
  if (f.words.indication.length) return 'unplaced';
  return 'none';
}

/**
 * The attempt the checker scores. A condition or contraindication the student didn't mention is
 * left out, so it shows as "not stated" / "not checked" in the debrief.
 */
export function recallToAttempt(item: ItemId, f: RecallForm): DirectiveAttempt {
  const it = ITEMS[item];
  const conditions = it.conditions.flatMap((c) => {
    const concepts = conceptsFor(c);
    const chips = f.conditions.filter((x) => concepts.includes(x.concept) && x.met != null);
    if (!chips.length) return [];
    const met = chips.some((x) => x.met);
    const value = chips.find((x) => x.value != null)?.value;
    return [{ id: c.id, met, ...(value != null ? { value } : {}) }];
  });
  const contraindications = it.contraindications.flatMap((fact) => {
    // a specific chip beats the general "allergies" one
    const chip = f.contras.find((x) => x.concept === fact && x.present != null) ?? f.contras.find((x) => x.present != null && factsOf(x.concept).includes(fact));
    return chip ? [{ fact, present: !!chip.present }] : [];
  });
  const give = !!f.give;
  const dose = Number(f.dose);
  const words = {
    ...(f.words.indication.length ? { indication: f.words.indication } : {}),
    ...(f.words.conditions.length ? { conditions: f.words.conditions } : {}),
    ...(f.words.contras.length ? { contraindications: f.words.contras } : {}),
  };
  return {
    item,
    indication: scoredIndication(item, f),
    ...(f.indications.length > 1 ? { indications: f.indications } : {}),
    ...(Object.keys(words).length ? { words } : {}),
    conditions,
    contraindications,
    give,
    ...(give
      ? {
          rights: {
            patient: f.patient,
            formulation: f.formulation,
            route: f.route as NonNullable<DirectiveAttempt['rights']>['route'],
            ...(unitsFor(item).length && dose > 0 ? { dose: { value: dose, unit: f.unit } } : {}),
          },
        }
      : {}),
  };
}
