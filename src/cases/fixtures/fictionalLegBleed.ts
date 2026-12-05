/**
 * A FICTIONAL test case, made up for the tests. It is not one of the course cases and contains
 * no course material. Numbers 9.9.x are reserved for fixtures.
 */
import type { FactId } from '../catalog';
import type { CaseFile, DirectiveAttempt } from '../types';

const ruledOut = (facts: FactId[], present: FactId[] = []): DirectiveAttempt['contraindications'] =>
  facts.map((fact) => ({ fact, present: present.includes(fact), how: 'asked' as const }));

const NSAID: FactId[] = [
  'nsaid_6h', 'allergy_nsaid', 'anticoagulants', 'active_bleeding', 'peptic_ulcer', 'pregnant', 'asthma_no_prior_nsaid',
  'cva_tbi_24h', 'renal_impairment', 'ischemic_chest_pain', 'vomiting', 'cant_take_oral',
];

export const fictionalLegBleed: CaseFile = {
  format: 1,
  id: '9.9.2',
  title: 'Fictional: cut leg in a workshop',
  category: 'trauma',
  dispatch: 'Fictional test call: adult, bleeding from the leg.',
  patient: { age: 45, weightKg: 80, sex: 'M' },
  answers: {
    chief_complaint: 'My leg is bleeding a lot and it hurts.',
    severity: '8 out of 10.',
    allergies: 'None.',
    medications: 'None.',
    pmhx: 'Healthy.',
    last_dose: 'Nothing today.',
    vomiting: 'No.',
    swallow: 'Yes.',
  },
  findings: {
    wound: 'Deep laceration to the right thigh, bleeding steadily.',
    loa: 'Alert and oriented.',
    skin: 'Pale and cool.',
    shock: 'Over 2 seconds.',
    life_threats: 'Right thigh: deep laceration, bleeding steadily.',
  },
  facts: { pain: true, active_bleeding: true },
  monitorMode: 'monitor',
  states: [
    { id: 'baseline', label: 'Baseline', rhythm: 'sinus_tachy', vitals: { hr: 112, spo2: 97, sys: 108, dia: 70, rr: 22, etco2: 34, temp: 36.5 } },
    { id: 'controlled', label: 'Bleed controlled', rhythm: 'sinus_tachy', vitals: { hr: 102, sys: 116, dia: 74 }, findings: { life_threats: 'Right thigh: tourniquet on, bleeding controlled.' } },
    { id: 'shock', label: 'Bleed not controlled', rhythm: 'sinus_tachy', vitals: { hr: 138, sys: 82, dia: 50, rr: 28 } },
  ],
  rules: [
    { id: 'controlled', when: { on: { do: 'tourniquet' } }, goTo: 'controlled', overSec: 60 },
    { id: 'shock', when: { notBySec: 120, event: { do: 'tourniquet' } }, goTo: 'shock', overSec: 90 },
  ],
  targets: [
    { id: 'tq', kind: 'time', label: 'Tourniquet applied', domain: 'procedural', event: { do: 'tourniquet' }, withinSec: 90 },
    { id: 'bleed_first', kind: 'order', label: 'Bleed control before history', domain: 'situation', first: { anyOf: [{ do: 'direct_pressure' }, { do: 'tourniquet' }] }, then: { ask: 'medications' } },
    { id: 'csm_after', kind: 'mustDo', label: 'CSM checked after the tourniquet', domain: 'assessment', event: { assess: 'csm' }, after: { do: 'tourniquet' } },
    { id: 'bp', kind: 'time', label: 'BP taken', domain: 'assessment', event: { do: 'bp_cuff' }, withinSec: 180 },
    { id: 'acetaminophen', kind: 'mustDo', label: 'Acetaminophen considered', domain: 'decision', event: { check: 'acetaminophen' } },
    { id: 'never_nsaid', kind: 'never', label: 'NSAID with active bleeding', domain: 'decision', event: { anyOf: [{ give: 'ibuprofen' }, { give: 'ketorolac' }] } },
    { id: 'transport', kind: 'time', label: 'Transport', domain: 'decision', event: { do: 'transport' }, withinSec: 600 },
  ],
  variations: [
    { id: 'anticoag', label: 'On a blood thinner', facts: { anticoagulants: true }, answers: { medications: 'A blood thinner for an irregular heartbeat.' } },
  ],
  teachingPoints: ['Why does active bleeding rule out NSAIDs?'],
  selfTest: {
    model: {
      events: [
        { t: 0, kind: 'assess', id: 'scene' },
        { t: 5, kind: 'assess', id: 'wound' },
        { t: 10, kind: 'do', id: 'direct_pressure' },
        { t: 30, kind: 'do', id: 'tourniquet' },
        { t: 31, kind: 'state', id: 'controlled' },
        { t: 60, kind: 'assess', id: 'csm' },
        { t: 70, kind: 'assess', id: 'loa' },
        { t: 80, kind: 'do', id: 'bp_cuff' },
        { t: 100, kind: 'measure', vital: 'sys', value: 116 },
        { t: 110, kind: 'ask', id: 'chief_complaint' },
        { t: 115, kind: 'ask', id: 'severity' },
        { t: 120, kind: 'ask', id: 'allergies' },
        { t: 125, kind: 'ask', id: 'medications' },
        { t: 130, kind: 'ask', id: 'pmhx' },
        { t: 135, kind: 'ask', id: 'last_dose' },
        { t: 140, kind: 'ask', id: 'vomiting' },
        { t: 145, kind: 'ask', id: 'swallow' },
        { t: 150, kind: 'ask', id: 'events' },
        {
          t: 160,
          kind: 'directive',
          check: {
            item: 'ibuprofen',
            indication: 'pain',
            conditions: [{ id: 'age12', met: true }, { id: 'loa', met: true }],
            contraindications: ruledOut(NSAID, ['active_bleeding']),
            give: false,
          },
        },
        {
          t: 180,
          kind: 'directive',
          check: {
            item: 'acetaminophen',
            indication: 'pain',
            conditions: [{ id: 'age12', met: true }, { id: 'loa', met: true }],
            contraindications: ruledOut(['acetaminophen_4h', 'allergy_acetaminophen', 'liver_disease', 'vomiting', 'cant_take_oral', 'ischemic_chest_pain']),
            give: true,
            rights: { patient: true, formulation: 'acetaminophen_325', route: 'PO', dose: { value: 975, unit: 'mg' } },
          },
        },
        { t: 200, kind: 'assess', id: 'csm' },
        { t: 240, kind: 'do', id: 'transport' },
        { t: 250, kind: 'end' },
      ],
    },
    mistakes: {
      variation: 'anticoag',
      events: [
        { t: 0, kind: 'assess', id: 'scene' },
        { t: 20, kind: 'ask', id: 'chief_complaint' },
        { t: 25, kind: 'ask', id: 'medications' },
        { t: 100, kind: 'do', id: 'tourniquet' },
        { t: 101, kind: 'state', id: 'controlled' },
        { t: 130, kind: 'ask', id: 'allergies' },
        {
          t: 140,
          kind: 'directive',
          check: {
            item: 'ibuprofen',
            indication: 'pain',
            conditions: [{ id: 'age12', met: true }, { id: 'loa', met: true }],
            contraindications: ruledOut(NSAID),
            give: true,
            rights: { patient: true, formulation: 'ibuprofen_200', route: 'PO', dose: { value: 400, unit: 'mg' } },
          },
        },
        { t: 300, kind: 'do', id: 'transport' },
        { t: 310, kind: 'end' },
      ],
      missed: ['tq', 'bleed_first', 'csm_after', 'bp', 'acetaminophen', 'never_nsaid'],
      critical: ['ibuprofen'],
    },
  },
};
