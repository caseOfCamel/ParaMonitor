/**
 * The fixed vocabulary that case files and solo runs share: what a student can do, ask and
 * check, the evaluation domains, and the patient facts the directive checks read.
 * Case files can only refer to ids listed here, so a typo in a case is caught by the validator.
 */

/** The evaluation domains used by the course's scenario template. Every target belongs to one. */
export const DOMAINS = {
  situation: 'Situation Awareness',
  history: 'History Gathering',
  assessment: 'Patient Assessment',
  decision: 'Decision Making',
  resources: 'Resource Utilization',
  communication: 'Communication',
  procedural: 'Procedural Skills',
} as const;
export type DomainId = keyof typeof DOMAINS;

export const CATEGORIES = {
  cardiac: 'Cardiac arrest',
  trauma: 'Trauma',
  respiratory: 'Respiratory',
} as const;
export type CategoryId = keyof typeof CATEGORIES;

/** Things the student does. Directive drugs and procedures are not here: they go through a Directive check. */
export const ACTIONS = {
  // monitor and arrest
  pads: 'Defib pads applied',
  leads: '3-lead ECG attached',
  spo2_probe: 'SpO2 probe on',
  bp_cuff: 'BP cuff on',
  etco2_line: 'EtCO2 line connected',
  temp_probe: 'Temp probe on',
  analyze: 'Analyze',
  shock: 'Shock delivered',
  cpr_start: 'CPR started',
  cpr_stop: 'CPR stopped',
  switch_compressor: 'Compressors switched',
  // airway and breathing
  position: 'Patient positioned',
  suction: 'Suction',
  clear_fbao: 'Foreign body cleared from the airway',
  opa: 'OPA inserted',
  npa: 'NPA inserted',
  pocket_mask: 'Pocket mask ventilation',
  bvm: 'BVM ventilation',
  /** Oxygen mentioned without a device (or a flow said on its own). See O2_FLOW. */
  o2: 'Oxygen applied',
  o2_nc: 'O2 by nasal cannula',
  o2_sfm: 'O2 by simple face mask',
  o2_nrb: 'O2 by non-rebreather',
  o2_stop: 'O2 stopped',
  coach_breathing: 'Coached breathing',
  cpap_pressure: 'CPAP pressure changed',
  cpap_off: 'CPAP removed',
  // bleeding and trauma
  direct_pressure: 'Direct pressure',
  hemostatic: 'Hemostatic dressing',
  tourniquet: 'Tourniquet applied',
  stabilize_object: 'Impaled object stabilized',
  moist_dressing: 'Moist sterile dressing',
  eye_shield: 'Eye shield',
  splint: 'Splint applied',
  smr: 'Spinal motion restriction',
  // communication
  introduce: 'Introduced self to the patient',
  // decisions
  backup: 'Called for backup',
  transport: 'Load and go / transport',
  notify: 'Receiving hospital notified',
} as const;
export type ActionId = keyof typeof ACTIONS;

/** Exam steps. Each reveals the case's finding for that area. */
export const ASSESSMENTS = {
  scene: 'Scene size-up',
  /** Who else is on scene. Says who they are, never what they know: that comes from asking. */
  bystanders: 'Bystanders on scene',
  loa: 'LOA / AVPU',
  gcs: 'GCS',
  airway: 'Airway',
  breathing: 'Breathing',
  auscultate: 'Auscultate chest',
  pulse: 'Pulse',
  skin: 'Skin',
  /** Cap refill plus skin colour and temperature. Not CSM, and nothing to do with the AED's Shock. */
  shock: 'Shock assessment (cap refill, skin)',
  /** The primary survey's quick sweep for life threats (major bleeds and the like). Not a head-to-toe exam. */
  life_threats: 'Rapid body survey (life threats)',
  pupils: 'Pupils',
  csm: 'CSM (circulation, sensation, motor)',
  bgl: 'Blood glucose',
  gag: 'Gag reflex',
  head_to_toe: 'Head-to-toe exam',
  wound: 'Inspect wound',
} as const;
export type AssessmentId = keyof typeof ASSESSMENTS;

/**
 * Exam steps that also count as another one: a shock assessment checks the skin, so a target or
 * rule that wants the skin checked is met by it too.
 */
export const ASSESS_ALSO: Partial<Record<AssessmentId, AssessmentId[]>> = {
  shock: ['skin'],
};

/**
 * Actions that also count as others when the patient responds: any oxygen meets a rule that
 * wants oxygen by nasal cannula or non-rebreather. The debrief is stricter: see O2_FLOW.
 */
export const ACTION_ALSO: Partial<Record<ActionId, ActionId[]>> = {
  o2: ['o2_nrb', 'o2_nc'],
  o2_sfm: ['o2_nrb', 'o2_nc'],
};

/**
 * Accepted oxygen flows (L/min) by device (Charles, 5 Dec 2026). In the debrief an oxygen target
 * is met only once a device is named AND a flow in its range is set; lines can come separately
 * ("O2", "15 L", "non-rebreather") and count from the first. BVM counts as oxygen only when a
 * flow is given with it. CPAP isn't flow-scored.
 */
export const O2_FLOW: Partial<Record<ActionId, [number, number]>> = {
  o2_nc: [1, 6],
  o2_sfm: [6, 10],
  o2_nrb: [10, 15],
  bvm: [15, 15],
};
/** Oxygen events: plain oxygen, a device, or a flow on its own (recorded as 'o2' with a value). */
export const O2_IDS: ActionId[] = ['o2', 'o2_nc', 'o2_sfm', 'o2_nrb'];

/** Questions the student can ask the patient or bystanders. Each reveals the case's answer. */
export const QUESTIONS = {
  chief_complaint: 'Chief complaint',
  onset: 'Onset',
  provocation: 'Provocation / palliation',
  quality: 'Quality',
  region: 'Region / radiation',
  severity: 'Severity (0 to 10)',
  time: 'Time / duration',
  symptoms: 'Signs and symptoms',
  pain: 'Any pain?',
  allergies: 'Allergies',
  medications: 'Medications',
  pmhx: 'Past medical history',
  last_oral: 'Last oral intake',
  events: 'Events leading up',
  last_dose: 'When was the last dose taken?',
  prior_nsaid: 'Ever taken ibuprofen or another NSAID?',
  pregnancy: 'Could you be pregnant?',
  blood_thinners: 'Taking blood thinners?',
  steroids: 'Taking steroids?',
  vomiting: 'Any vomiting?',
  swallow: 'Able to swallow pills?',
  fever: 'Any fever?',
  identity: 'Name and date of birth',
} as const;
export type QuestionId = keyof typeof QUESTIONS;

/**
 * Patient facts that decide indications, conditions and contraindications. A case sets the ones
 * that are true; anything unset is false. States and variations can change them.
 */
export const FACTS = {
  // indications
  resp_distress: 'Respiratory distress',
  severe_resp_distress: 'Severe respiratory distress',
  bronchoconstriction: 'Suspected bronchoconstriction',
  pulmonary_edema: 'Signs of acute pulmonary edema',
  copd_exacerbation: 'COPD exacerbation',
  needs_ventilation: 'Needs ventilation or airway control',
  airway_mgmt_ineffective: 'Other airway management ineffective',
  pain: 'Pain',
  // history
  asthma_history: 'History of asthma',
  copd_history: 'History of COPD',
  pack_years_20: '20 pack-year smoking history',
  // conditions
  bvm_required: 'BVM ventilation required',
  altered_loa: 'Altered LOA',
  gag_reflex: 'Gag reflex present',
  accessory_muscles: 'Accessory muscle use',
  apneic: 'Apneic',
  // contraindications and cautions
  allergy_salbutamol: 'Allergy / sensitivity to salbutamol',
  allergy_epinephrine: 'Allergy / sensitivity to epinephrine',
  allergy_steroids: 'Allergy / sensitivity to steroids',
  on_steroids: 'Currently on PO or parenteral steroids',
  fever: 'Known or suspected fever',
  cant_sit_upright: 'Unable to sit upright',
  cant_cooperate: 'Unable to cooperate',
  asthma_exacerbation: 'Asthma exacerbation',
  pneumothorax: 'Suspected pneumothorax',
  unprotected_airway: 'Unstable or unprotected airway',
  major_trauma_head_torso: 'Major trauma or burns to the head or torso',
  tracheostomy: 'Tracheostomy',
  fbao: 'Airway obstructed by a foreign body',
  esophageal_disease: 'Known esophageal disease',
  oropharyngeal_trauma: 'Oropharyngeal trauma',
  caustic_ingestion: 'Caustic ingestion',
  acetaminophen_4h: 'Acetaminophen in the last 4 h',
  allergy_acetaminophen: 'Allergy to acetaminophen',
  liver_disease: 'Liver disease',
  vomiting: 'Active vomiting',
  cant_take_oral: "Can't take oral medications",
  ischemic_chest_pain: 'Suspected ischemic chest pain',
  nsaid_6h: 'NSAID in the last 6 h',
  allergy_nsaid: 'ASA or NSAID allergy',
  anticoagulants: 'Taking anticoagulants',
  active_bleeding: 'Active bleeding',
  peptic_ulcer: 'Peptic ulcer or GI bleed',
  pregnant: 'Pregnancy',
  asthma_no_prior_nsaid: 'Asthma with no prior NSAID use',
  cva_tbi_24h: 'CVA or TBI in the last 24 h',
  renal_impairment: 'Renal impairment',
} as const;
export type FactId = keyof typeof FACTS;

export const isKey = <T extends object>(obj: T, k: unknown): k is keyof T => typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k);
