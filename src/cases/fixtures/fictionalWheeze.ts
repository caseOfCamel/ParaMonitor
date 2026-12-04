/**
 * A FICTIONAL test case, made up for the tests. It is not one of the course cases and contains
 * no course material. Numbers 9.9.x are reserved for fixtures.
 */
import type { CaseFile, DirectiveAttempt } from '../types';

const salbutamolMdi: DirectiveAttempt = {
  item: 'salbutamol',
  indication: 'bronchoconstriction',
  conditions: [],
  contraindications: [{ fact: 'allergy_salbutamol', present: false, how: 'asked' }],
  give: true,
  rights: { patient: true, formulation: 'salbutamol_mdi', route: 'MDI', dose: { value: 8, unit: 'puffs' } },
};

const cpapContra = (asthmaPresent: boolean) => [
  { fact: 'cant_sit_upright' as const, present: false, how: 'exam' as const },
  { fact: 'cant_cooperate' as const, present: false, how: 'exam' as const },
  { fact: 'asthma_exacerbation' as const, present: asthmaPresent, how: 'asked' as const },
  { fact: 'pneumothorax' as const, present: false, how: 'exam' as const },
  { fact: 'unprotected_airway' as const, present: false, how: 'exam' as const },
  { fact: 'major_trauma_head_torso' as const, present: false, how: 'exam' as const },
  { fact: 'tracheostomy' as const, present: false, how: 'exam' as const },
];

export const fictionalWheeze: CaseFile = {
  format: 1,
  id: '9.9.1',
  title: 'Fictional: short of breath at the gym',
  category: 'respiratory',
  dispatch: 'Fictional test call: adult, difficulty breathing.',
  patient: { age: 30, weightKg: 70, sex: 'F' },
  answers: {
    chief_complaint: "I can't catch my breath.",
    allergies: 'None.',
    medications: 'A blue puffer, as needed.',
    pmhx: 'Asthma since childhood.',
  },
  findings: {
    breathing: 'Laboured, using accessory muscles.',
    auscultate: 'Expiratory wheeze in all fields.',
    airway: 'Patent.',
    loa: 'Alert, sitting upright, cooperative.',
  },
  facts: {
    resp_distress: true,
    bronchoconstriction: true,
    asthma_history: true,
    asthma_exacerbation: true,
    accessory_muscles: true,
  },
  monitorMode: 'monitor',
  states: [
    { id: 'baseline', label: 'Baseline', rhythm: 'sinus_tachy', vitals: { hr: 118, spo2: 89, sys: 132, dia: 84, rr: 30, etco2: 48, temp: 37 }, capno: 'bronchospasm' },
    { id: 'improving', label: 'Improving', rhythm: 'sinus_tachy', vitals: { hr: 104, spo2: 95, rr: 22, etco2: 42 }, facts: { accessory_muscles: false }, update: 'Breathing a little easier.' },
    { id: 'worse', label: 'Worse', rhythm: 'sinus_tachy', vitals: { hr: 132, spo2: 84, rr: 36 } },
  ],
  rules: [
    { id: 'treated', when: { on: { give: 'salbutamol' } }, inStates: ['baseline', 'worse'], goTo: 'improving', overSec: 180 },
    { id: 'untreated', when: { notBySec: 300, event: { give: 'salbutamol' } }, goTo: 'worse', overSec: 120 },
  ],
  targets: [
    { id: 'spo2', kind: 'time', label: 'SpO2 probe on', domain: 'assessment', event: { do: 'spo2_probe' }, withinSec: 90 },
    { id: 'o2', kind: 'time', label: 'O2 started', domain: 'procedural', event: { anyOf: [{ do: 'o2_nrb' }, { do: 'o2_nc' }] }, withinSec: 120 },
    { id: 'auscultate', kind: 'order', label: 'Chest auscultated before salbutamol', domain: 'assessment', first: { assess: 'auscultate' }, then: { give: 'salbutamol' } },
    { id: 'allergies', kind: 'order', label: 'Allergies asked before the salbutamol check', domain: 'history', first: { ask: 'allergies' }, then: { check: 'salbutamol' } },
    { id: 'salbutamol', kind: 'time', label: 'Salbutamol given', domain: 'decision', event: { give: 'salbutamol' }, withinSec: 300 },
    { id: 'reassess', kind: 'mustDo', label: 'Breathing reassessed after each salbutamol', domain: 'assessment', event: { assess: 'breathing' }, afterEach: { give: 'salbutamol' } },
    { id: 'never_cpap', kind: 'never', label: 'CPAP in an asthma exacerbation', domain: 'decision', event: { give: 'cpap' } },
    { id: 'transport', kind: 'mustDo', label: 'Transport', domain: 'decision', event: { do: 'transport' } },
  ],
  teachingPoints: ['Why is CPAP contraindicated in an asthma exacerbation?'],
  selfTest: {
    model: {
      events: [
        { t: 0, kind: 'assess', id: 'scene' },
        { t: 5, kind: 'assess', id: 'loa' },
        { t: 10, kind: 'assess', id: 'airway' },
        { t: 15, kind: 'assess', id: 'breathing' },
        { t: 20, kind: 'do', id: 'spo2_probe' },
        { t: 25, kind: 'measure', vital: 'spo2', value: 89 },
        { t: 30, kind: 'do', id: 'o2_nrb', value: 15 },
        { t: 40, kind: 'ask', id: 'chief_complaint' },
        { t: 45, kind: 'ask', id: 'allergies' },
        { t: 50, kind: 'ask', id: 'medications' },
        { t: 55, kind: 'ask', id: 'pmhx' },
        { t: 60, kind: 'assess', id: 'auscultate' },
        { t: 70, kind: 'do', id: 'bp_cuff' },
        { t: 90, kind: 'measure', vital: 'sys', value: 132 },
        { t: 95, kind: 'measure', vital: 'rr', value: 30 },
        { t: 120, kind: 'directive', check: salbutamolMdi },
        { t: 121, kind: 'state', id: 'improving' },
        { t: 150, kind: 'assess', id: 'breathing' },
        {
          t: 160,
          kind: 'directive',
          check: {
            item: 'dexamethasone',
            indication: 'bronchoconstriction',
            conditions: [{ id: 'history', met: true }],
            contraindications: [
              { fact: 'allergy_steroids', present: false, how: 'asked' },
              { fact: 'on_steroids', present: false, how: 'medlist' },
            ],
            give: true,
            rights: { patient: true, formulation: 'dex_4mg_ml', route: 'PO', dose: { value: 8, unit: 'mg' } },
          },
        },
        { t: 185, kind: 'measure', vital: 'spo2', value: 95 },
        { t: 190, kind: 'measure', vital: 'rr', value: 22 },
        {
          t: 200,
          kind: 'directive',
          check: {
            item: 'cpap',
            indication: 'none',
            conditions: [
              { id: 'age18', met: true },
              { id: 'rr28', met: false, value: 22 },
              { id: 'sbp100', met: true, value: 132 },
              { id: 'spo2', met: false, value: 95 },
            ],
            contraindications: cpapContra(true),
            give: false,
          },
        },
        { t: 260, kind: 'do', id: 'transport' },
        { t: 270, kind: 'end' },
      ],
    },
    mistakes: {
      events: [
        { t: 0, kind: 'assess', id: 'scene' },
        { t: 10, kind: 'assess', id: 'breathing' },
        { t: 15, kind: 'assess', id: 'loa' },
        { t: 100, kind: 'do', id: 'spo2_probe' },
        { t: 105, kind: 'measure', vital: 'spo2', value: 89 },
        { t: 130, kind: 'do', id: 'o2_nc', value: 4 },
        { t: 140, kind: 'ask', id: 'pmhx' },
        // allergies never asked: the salbutamol contraindication is assumed
        {
          t: 150,
          kind: 'directive',
          check: { ...salbutamolMdi, rights: { patient: true, formulation: 'salbutamol_neb', route: 'NEB', dose: { value: 5, unit: 'mg' } } },
        },
        { t: 151, kind: 'state', id: 'improving' },
        {
          t: 200,
          kind: 'directive',
          check: {
            item: 'cpap',
            indication: 'cpap',
            conditions: [
              { id: 'age18', met: true },
              { id: 'rr28', met: true },
              { id: 'sbp100', met: true },
              { id: 'spo2', met: true },
            ],
            contraindications: cpapContra(false),
            give: true,
            rights: { patient: true, formulation: 'cpap_mask', route: 'mask', dose: { value: 5, unit: 'cmH2O' } },
          },
        },
        { t: 300, kind: 'end' },
      ],
      missed: ['spo2', 'o2', 'auscultate', 'allergies', 'reassess', 'never_cpap', 'transport'],
      critical: ['cpap'],
    },
  },
};
