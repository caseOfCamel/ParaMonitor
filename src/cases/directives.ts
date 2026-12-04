/**
 * The four Ontario PCP medical directives solo practice checks (ALS PCS v5.4, values confirmed
 * by Charles on 4 Dec 2026). This is public reference material, so it can live in the app.
 *
 * Every rule here is plain data, read by checkDirectives.ts. Doses are worked out in doseFor().
 */
import type { FactId } from './catalog';

export type DirectiveId = 'bronchoconstriction' | 'cpap' | 'sga' | 'analgesia';
export type ItemId = 'salbutamol' | 'epinephrine' | 'dexamethasone' | 'cpap' | 'sga' | 'acetaminophen' | 'ibuprofen' | 'ketorolac';
export type Route = 'MDI' | 'NEB' | 'IM' | 'IV' | 'PO' | 'mask' | 'airway';
export type DoseUnit = 'mg' | 'mcg' | 'puffs' | 'cmH2O';
/** Vitals a condition can depend on. Measured from the monitor. */
export type ConditionVital = 'rr' | 'sys' | 'spo2' | 'hr';

/**
 * Where a fact comes from: a question ("ask:"), an exam step ("assess:") or something the student
 * did ("do:"). A contraindication counts as checked only if one of these happened first.
 */
export type RevealRef = `ask:${string}` | `assess:${string}` | `do:${string}`;

export const FACT_REVEALED_BY: Partial<Record<FactId, RevealRef[]>> = {
  asthma_history: ['ask:pmhx', 'ask:medications'],
  copd_history: ['ask:pmhx', 'ask:medications'],
  pack_years_20: ['ask:pmhx'],
  bvm_required: ['do:bvm', 'assess:breathing'],
  altered_loa: ['assess:loa', 'assess:gcs'],
  gag_reflex: ['assess:gag', 'do:opa'],
  accessory_muscles: ['assess:breathing'],
  allergy_salbutamol: ['ask:allergies'],
  allergy_epinephrine: ['ask:allergies'],
  allergy_steroids: ['ask:allergies'],
  on_steroids: ['ask:medications', 'ask:steroids'],
  fever: ['ask:fever', 'do:temp_probe', 'assess:skin'],
  cant_sit_upright: ['assess:loa', 'do:position'],
  cant_cooperate: ['assess:loa', 'assess:gcs'],
  asthma_exacerbation: ['ask:pmhx', 'assess:auscultate'],
  pneumothorax: ['assess:auscultate'],
  unprotected_airway: ['assess:airway', 'assess:loa'],
  major_trauma_head_torso: ['assess:head_to_toe', 'assess:scene'],
  tracheostomy: ['assess:airway'],
  fbao: ['assess:airway', 'ask:events'],
  esophageal_disease: ['ask:pmhx'],
  oropharyngeal_trauma: ['assess:airway'],
  caustic_ingestion: ['ask:events', 'assess:scene'],
  acetaminophen_4h: ['ask:last_dose'],
  allergy_acetaminophen: ['ask:allergies'],
  liver_disease: ['ask:pmhx'],
  vomiting: ['ask:vomiting', 'assess:airway'],
  cant_take_oral: ['ask:swallow', 'assess:loa'],
  ischemic_chest_pain: ['ask:chief_complaint', 'ask:symptoms'],
  nsaid_6h: ['ask:last_dose'],
  allergy_nsaid: ['ask:allergies'],
  anticoagulants: ['ask:medications', 'ask:blood_thinners'],
  active_bleeding: ['assess:wound', 'assess:head_to_toe', 'assess:scene'],
  peptic_ulcer: ['ask:pmhx'],
  pregnant: ['ask:pregnancy'],
  asthma_no_prior_nsaid: ['ask:prior_nsaid'],
  cva_tbi_24h: ['ask:events', 'ask:pmhx', 'assess:gcs'],
  renal_impairment: ['ask:pmhx'],
};

export type Condition =
  | { id: string; label: string; kind: 'age'; min: number }
  | { id: string; label: string; kind: 'vital'; vital: ConditionVital; op: '>=' | '<'; value: number }
  /** Met when the fact has the given value (e.g. altered LOA must be false). */
  | { id: string; label: string; kind: 'fact'; fact: FactId; value: boolean }
  /** Met when any part is met. */
  | { id: string; label: string; kind: 'either'; of: Condition[] };

export interface Indication {
  id: string;
  label: string;
  /** All of these facts must be true... */
  all: FactId[];
  /** ...and, when given, at least one of these. */
  any?: FactId[];
}

export interface Formulation {
  id: string;
  label: string;
  routes: Route[];
  /** A look-alike in the kit that is the wrong drug or concentration. */
  wrong?: true;
}

export interface Item {
  id: ItemId;
  label: string;
  directive: DirectiveId;
  /** 'drug' doses are checked; 'procedure' (CPAP, SGA) has its own rules. */
  type: 'drug' | 'procedure';
  indication: Indication;
  conditions: Condition[];
  /** How the conditions combine. */
  conditionsRule: 'all' | 'any';
  contraindications: FactId[];
  formulations: Formulation[];
  /** A route that is not allowed while a fact is true (no nebulizer with a fever). */
  routeLimits?: { route: Route; whenFact: FactId }[];
  maxDoses: number;
  /** Shortest time between doses, in minutes (repeatable drugs only). */
  repeatMin?: number;
}

export const DIRECTIVES: Record<DirectiveId, { label: string; indicationChoices: { id: string; label: string }[] }> = {
  bronchoconstriction: {
    label: 'Bronchoconstriction',
    indicationChoices: [
      { id: 'bronchoconstriction', label: 'Respiratory distress and suspected bronchoconstriction' },
      { id: 'decoy_pneumonia', label: 'Respiratory distress with crackles and fever' },
      { id: 'decoy_anaphylaxis', label: 'Anaphylaxis' },
    ],
  },
  cpap: {
    label: 'Continuous Positive Airway Pressure (CPAP)',
    indicationChoices: [
      { id: 'cpap', label: 'Severe respiratory distress with signs of acute pulmonary edema or COPD exacerbation' },
      { id: 'decoy_asthma', label: 'Severe respiratory distress from an asthma exacerbation' },
      { id: 'decoy_hypoxia', label: 'Any patient with SpO2 below 90%' },
    ],
  },
  sga: {
    label: 'Supraglottic Airway',
    indicationChoices: [
      { id: 'sga', label: 'Needs ventilation or airway control, and other airway management is ineffective' },
      { id: 'decoy_unconscious', label: 'Any unconscious patient' },
      { id: 'decoy_vomit', label: 'Vomiting with an intact gag reflex' },
    ],
  },
  analgesia: {
    label: 'Analgesia',
    indicationChoices: [
      { id: 'pain', label: 'Pain' },
      { id: 'decoy_fever', label: 'Fever' },
      { id: 'decoy_anxiety', label: 'Anxiety' },
    ],
  },
};

const ADULT_ANALGESIA: Condition[] = [
  { id: 'age12', label: 'Age ≥ 12', kind: 'age', min: 12 },
  { id: 'loa', label: 'Unaltered LOA', kind: 'fact', fact: 'altered_loa', value: false },
];

const NSAID_CONTRA: FactId[] = [
  'nsaid_6h', 'allergy_nsaid', 'anticoagulants', 'active_bleeding', 'peptic_ulcer', 'pregnant',
  'asthma_no_prior_nsaid', 'cva_tbi_24h', 'renal_impairment', 'ischemic_chest_pain',
];

export const ITEMS: Record<ItemId, Item> = {
  salbutamol: {
    id: 'salbutamol', label: 'Salbutamol', directive: 'bronchoconstriction', type: 'drug',
    indication: { id: 'bronchoconstriction', label: 'Respiratory distress and suspected bronchoconstriction', all: ['resp_distress', 'bronchoconstriction'] },
    conditions: [], conditionsRule: 'all',
    contraindications: ['allergy_salbutamol'],
    formulations: [
      { id: 'salbutamol_mdi', label: 'Salbutamol MDI 100 mcg/puff', routes: ['MDI'] },
      { id: 'salbutamol_neb', label: 'Salbutamol nebule 2.5 mg/2.5 mL', routes: ['NEB'] },
      { id: 'ipratropium_neb', label: 'Ipratropium nebule 0.5 mg/2 mL', routes: ['NEB'], wrong: true },
    ],
    routeLimits: [{ route: 'NEB', whenFact: 'fever' }],
    maxDoses: 3, repeatMin: 5,
  },
  epinephrine: {
    id: 'epinephrine', label: 'Epinephrine IM', directive: 'bronchoconstriction', type: 'drug',
    indication: { id: 'bronchoconstriction', label: 'Respiratory distress and suspected bronchoconstriction', all: ['resp_distress', 'bronchoconstriction'] },
    conditions: [
      { id: 'bvm', label: 'BVM ventilation required', kind: 'fact', fact: 'bvm_required', value: true },
      { id: 'asthma', label: 'History of asthma', kind: 'fact', fact: 'asthma_history', value: true },
    ],
    conditionsRule: 'all',
    contraindications: ['allergy_epinephrine'],
    formulations: [
      { id: 'epi_1mg_ml', label: 'Epinephrine 1 mg/mL (1:1,000)', routes: ['IM'] },
      { id: 'epi_0_1mg_ml', label: 'Epinephrine 0.1 mg/mL (1:10,000)', routes: ['IV'], wrong: true },
    ],
    maxDoses: 1,
  },
  dexamethasone: {
    id: 'dexamethasone', label: 'Dexamethasone', directive: 'bronchoconstriction', type: 'drug',
    indication: { id: 'bronchoconstriction', label: 'Respiratory distress and suspected bronchoconstriction', all: ['resp_distress', 'bronchoconstriction'] },
    conditions: [
      {
        id: 'history', label: 'History of asthma, COPD, or 20 pack-years', kind: 'either',
        of: [
          { id: 'asthma', label: 'History of asthma', kind: 'fact', fact: 'asthma_history', value: true },
          { id: 'copd', label: 'History of COPD', kind: 'fact', fact: 'copd_history', value: true },
          { id: 'packyears', label: '20 pack-years', kind: 'fact', fact: 'pack_years_20', value: true },
        ],
      },
    ],
    conditionsRule: 'all',
    contraindications: ['allergy_steroids', 'on_steroids'],
    formulations: [{ id: 'dex_4mg_ml', label: 'Dexamethasone 4 mg/mL', routes: ['PO', 'IM', 'IV'] }],
    maxDoses: 1,
  },
  cpap: {
    id: 'cpap', label: 'CPAP', directive: 'cpap', type: 'procedure',
    indication: { id: 'cpap', label: 'Severe respiratory distress with signs of acute pulmonary edema or COPD exacerbation', all: ['severe_resp_distress'], any: ['pulmonary_edema', 'copd_exacerbation'] },
    conditions: [
      { id: 'age18', label: 'Age ≥ 18', kind: 'age', min: 18 },
      { id: 'rr28', label: 'RR ≥ 28', kind: 'vital', vital: 'rr', op: '>=', value: 28 },
      { id: 'sbp100', label: 'SBP ≥ 100', kind: 'vital', vital: 'sys', op: '>=', value: 100 },
      {
        id: 'spo2', label: 'SpO2 < 90% or accessory muscle use', kind: 'either',
        of: [
          { id: 'spo2_90', label: 'SpO2 < 90%', kind: 'vital', vital: 'spo2', op: '<', value: 90 },
          { id: 'accessory', label: 'Accessory muscle use', kind: 'fact', fact: 'accessory_muscles', value: true },
        ],
      },
    ],
    conditionsRule: 'all',
    contraindications: ['cant_sit_upright', 'cant_cooperate', 'asthma_exacerbation', 'pneumothorax', 'unprotected_airway', 'major_trauma_head_torso', 'tracheostomy'],
    formulations: [{ id: 'cpap_mask', label: 'CPAP circuit and mask', routes: ['mask'] }],
    maxDoses: 1,
  },
  sga: {
    id: 'sga', label: 'Supraglottic airway', directive: 'sga', type: 'procedure',
    indication: { id: 'sga', label: 'Needs ventilation or airway control, and other airway management is ineffective', all: ['needs_ventilation', 'airway_mgmt_ineffective'] },
    conditions: [{ id: 'nogag', label: 'No gag reflex', kind: 'fact', fact: 'gag_reflex', value: false }],
    conditionsRule: 'all',
    contraindications: ['fbao', 'esophageal_disease', 'oropharyngeal_trauma', 'caustic_ingestion'],
    formulations: [{ id: 'sga_device', label: 'Supraglottic airway, sized for the patient', routes: ['airway'] }],
    // an attempt is insertion into the mouth
    maxDoses: 2,
  },
  acetaminophen: {
    id: 'acetaminophen', label: 'Acetaminophen', directive: 'analgesia', type: 'drug',
    indication: { id: 'pain', label: 'Pain', all: ['pain'] },
    conditions: ADULT_ANALGESIA, conditionsRule: 'all',
    contraindications: ['acetaminophen_4h', 'allergy_acetaminophen', 'liver_disease', 'vomiting', 'cant_take_oral', 'ischemic_chest_pain'],
    formulations: [
      { id: 'acetaminophen_325', label: 'Acetaminophen 325 mg tablet', routes: ['PO'] },
      { id: 'acetaminophen_500', label: 'Acetaminophen 500 mg tablet', routes: ['PO'] },
    ],
    maxDoses: 1,
  },
  ibuprofen: {
    id: 'ibuprofen', label: 'Ibuprofen', directive: 'analgesia', type: 'drug',
    indication: { id: 'pain', label: 'Pain', all: ['pain'] },
    conditions: ADULT_ANALGESIA, conditionsRule: 'all',
    contraindications: [...NSAID_CONTRA, 'vomiting', 'cant_take_oral'],
    formulations: [{ id: 'ibuprofen_200', label: 'Ibuprofen 200 mg tablet', routes: ['PO'] }],
    maxDoses: 1,
  },
  ketorolac: {
    id: 'ketorolac', label: 'Ketorolac', directive: 'analgesia', type: 'drug',
    indication: { id: 'pain', label: 'Pain', all: ['pain'] },
    conditions: ADULT_ANALGESIA, conditionsRule: 'all',
    contraindications: NSAID_CONTRA,
    formulations: [{ id: 'ketorolac_30', label: 'Ketorolac 30 mg/mL', routes: ['IM'] }],
    maxDoses: 1,
  },
};

/** The acceptable dose range for an item, or null for SGA (no dose). Ranges are inclusive. */
export interface DoseRange {
  min: number;
  max: number;
  unit: DoseUnit;
  text: string;
}

const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

/**
 * Weight-based doses accept 10% either side of the exact figure, for rounding, but never more
 * than the directive's maximum.
 */
function weightBased(mgPerKg: number, weightKg: number, maxMg: number): DoseRange {
  const exact = Math.min(mgPerKg * weightKg, maxMg);
  return {
    min: round(exact * 0.9),
    max: round(Math.min(exact * 1.1, maxMg)),
    unit: 'mg',
    text: exact === maxMg ? `${maxMg} mg (max)` : `${round(exact)} mg (${mgPerKg} mg/kg)`,
  };
}

export function doseFor(item: ItemId, route: Route, patient: { age: number; weightKg: number }): DoseRange | null {
  const { age, weightKg } = patient;
  switch (item) {
    case 'salbutamol':
      if (route === 'NEB') return weightKg < 25 ? { min: 2.5, max: 2.5, unit: 'mg', text: '2.5 mg NEB' } : { min: 5, max: 5, unit: 'mg', text: '5 mg NEB' };
      return weightKg < 25 ? { min: 600, max: 600, unit: 'mcg', text: '600 mcg MDI (6 puffs)' } : { min: 800, max: 800, unit: 'mcg', text: '800 mcg MDI (8 puffs)' };
    case 'epinephrine':
      return weightBased(0.01, weightKg, 0.5);
    case 'dexamethasone':
      return weightBased(0.5, weightKg, 8);
    case 'cpap':
      return { min: 5, max: 5, unit: 'cmH2O', text: 'Start at 5 cmH2O' };
    case 'sga':
      return null;
    case 'acetaminophen':
      return age < 18 ? { min: 500, max: 650, unit: 'mg', text: '500 to 650 mg' } : { min: 960, max: 1000, unit: 'mg', text: '960 to 1,000 mg' };
    case 'ibuprofen':
      return { min: 400, max: 400, unit: 'mg', text: '400 mg' };
    case 'ketorolac':
      return { min: 10, max: 15, unit: 'mg', text: '10 to 15 mg' };
  }
}

/** Puffs are 100 mcg each; mcg and mg convert. Returns the dose in the range's unit, or null if the units don't mix. */
export function convertDose(value: number, from: DoseUnit, to: DoseUnit): number | null {
  if (from === to) return value;
  const mcg = from === 'mg' ? value * 1000 : from === 'mcg' ? value : from === 'puffs' ? value * 100 : null;
  if (mcg == null) return null;
  if (to === 'mcg') return mcg;
  if (to === 'mg') return mcg / 1000;
  if (to === 'puffs') return mcg / 100;
  return null;
}

/** CPAP titration: start 5, up by 2.5 at most every 5 minutes, max 15. */
export const CPAP_TITRATION = { start: 5, step: 2.5, everyMin: 5, max: 15 } as const;
