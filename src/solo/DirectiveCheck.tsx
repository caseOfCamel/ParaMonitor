import { useEffect, useRef, useState } from 'react';
import { FACTS } from '../cases/catalog';
import { DIRECTIVES, ITEMS, type DoseUnit, type ItemId, type Route } from '../cases/directives';
import type { DirectiveAttempt, Patient } from '../cases/types';
import { conditionVital, emptyForm, indicationChoices, missingForSubmit, routesFor, toAttempt, unanswered, unitsFor, type DirectiveForm, type How } from './directiveForm';

/** Two or three buttons that act as one choice. Clicking the picked one again clears it. */
export function Choice<T extends string | boolean>({ value, options, onChange, label }: { value: T | null; options: [T, string][]; onChange: (v: T | null) => void; label: string }) {
  return (
    <span className="dc-choice" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(value === v ? null : v)}>
          {text}
        </button>
      ))}
    </span>
  );
}

const HOW: [How, string][] = [
  ['asked', 'Asked'],
  ['medlist', 'Med list'],
  ['exam', 'Exam'],
];

/**
 * The Directive check a solo student fills in before giving (or withholding) a directive drug or
 * procedure. It never says whether an answer is right: that's for the debrief.
 */
export function DirectiveCheck({
  item,
  patient,
  onSubmit,
  onCancel,
  afterRun,
}: {
  item: ItemId;
  patient: Patient;
  onSubmit: (a: DirectiveAttempt) => void;
  onCancel: () => void;
  /** Filled in from the debrief, as an "I meant…" fix. */
  afterRun?: boolean;
}) {
  const it = ITEMS[item];
  const [f, setF] = useState<DirectiveForm>(() => emptyForm(item));
  const set = (patch: Partial<DirectiveForm>) => setF((x) => ({ ...x, ...patch }));
  const missing = missingForSubmit(item, f);
  const left = unanswered(f);
  const units = unitsFor(item);
  const forms = it.formulations;
  const ref = useRef<HTMLFormElement>(null);
  // the form replaces the action list, so bring its top into view
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'start' });
  }, []);

  return (
    <form
      ref={ref}
      className="dc"
      onSubmit={(e) => {
        e.preventDefault();
        if (!missing.length) onSubmit(toAttempt(item, f));
      }}
    >
      <div className="dc-head">
        <div>
          <h3>Directive check: {it.label}</h3>
          <p className="dc-sub">
            {DIRECTIVES[it.directive].label} directive · Patient {patient.age} y, {patient.weightKg} kg
          </p>
        </div>
        <button type="button" className="ghost small" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <p className="sr-note">
        {afterRun
          ? 'Fill this in as you would have at the time. A contraindication only counts as ruled out if you checked for it before that line.'
          : 'The clock keeps running. Ask and examine first: a contraindication only counts as ruled out if you checked for it.'}
      </p>

      <fieldset>
        <legend>1. Indication</legend>
        {indicationChoices(item).map((c) => (
          <label key={c.id} className="dc-radio">
            <input type="radio" name="indication" checked={f.indication === c.id} onChange={() => set({ indication: c.id })} />
            {c.label}
          </label>
        ))}
      </fieldset>

      {it.conditions.length > 0 && (
        <fieldset>
          <legend>2. Conditions</legend>
          {it.conditions.map((c) => {
            const a = f.conditions[c.id];
            const setC = (p: Partial<typeof a>) => set({ conditions: { ...f.conditions, [c.id]: { ...a, ...p } } });
            return (
              <div key={c.id} className="dc-row">
                <span className="dc-label">{c.label}</span>
                <span className="dc-controls">
                  {conditionVital(c) && (
                    <input
                      className="dc-num"
                      type="number"
                      inputMode="decimal"
                      placeholder="Value"
                      aria-label={`${c.label}: value read`}
                      value={a.value}
                      onChange={(e) => setC({ value: e.target.value })}
                    />
                  )}
                  <Choice
                    label={c.label}
                    value={a.met}
                    options={[
                      [true, 'Met'],
                      [false, 'Not met'],
                    ]}
                    onChange={(met) => setC({ met })}
                  />
                </span>
              </div>
            );
          })}
        </fieldset>
      )}

      <fieldset>
        <legend>{it.conditions.length ? 3 : 2}. Contraindications</legend>
        {it.contraindications.map((fact) => {
          const a = f.contraindications[fact]!;
          const setK = (p: Partial<typeof a>) =>
            set({
              contraindications: {
                ...f.contraindications,
                [fact]: { ...a, ...p },
              },
            });
          return (
            <div key={fact} className="dc-row">
              <span className="dc-label">{FACTS[fact]}</span>
              <span className="dc-controls">
                <select aria-label={`${FACTS[fact]}: how you know`} value={a.how} onChange={(e) => setK({ how: e.target.value as How | '' })}>
                  <option value="">How?</option>
                  {HOW.map(([v, text]) => (
                    <option key={v} value={v}>
                      {text}
                    </option>
                  ))}
                </select>
                <Choice
                  label={FACTS[fact]}
                  value={a.present}
                  options={[
                    [true, 'Present'],
                    [false, 'Ruled out'],
                  ]}
                  onChange={(present) => setK({ present })}
                />
              </span>
            </div>
          );
        })}
      </fieldset>

      <fieldset>
        <legend>{it.conditions.length ? 4 : 3}. Decision</legend>
        <Choice
          label="Decision"
          value={f.give}
          options={[
            [true, it.type === 'drug' ? 'Give' : item === 'sga' ? 'Insert' : 'Apply'],
            [false, 'Withhold'],
          ]}
          onChange={(give) => set({ give })}
        />
      </fieldset>

      {f.give && (
        <fieldset>
          <legend>{it.conditions.length ? 5 : 4}. The 5 rights</legend>
          <label className="dc-check">
            <input type="checkbox" checked={f.patient} onChange={(e) => set({ patient: e.target.checked })} /> Right patient: identity confirmed
          </label>
          <label className="dc-field">
            <span>Right {it.type === 'drug' ? 'drug' : 'equipment'}</span>
            <select value={f.formulation} onChange={(e) => set({ formulation: e.target.value })}>
              <option value="">Choose…</option>
              {forms.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <label className="dc-field">
            <span>Right route</span>
            <select value={f.route} onChange={(e) => set({ route: e.target.value as Route | '' })}>
              <option value="">Choose…</option>
              {routesFor(item).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          {units.length > 0 && (
            <label className="dc-field">
              <span>{item === 'cpap' ? 'Starting pressure' : 'Right dose'}</span>
              <span className="dc-controls">
                <input className="dc-num" type="number" inputMode="decimal" min="0" step="any" value={f.dose} onChange={(e) => set({ dose: e.target.value })} aria-label="Dose" />
                {units.length > 1 ? (
                  <select value={f.unit} onChange={(e) => set({ unit: e.target.value as DoseUnit })} aria-label="Unit">
                    {units.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span>{units[0]}</span>
                )}
              </span>
            </label>
          )}
          <p className="sr-note">Right time is taken from the clock when you submit.</p>
        </fieldset>
      )}

      <div className="dc-foot">
        <button type="submit" className="primary" disabled={missing.length > 0}>
          {f.give === false ? 'Withhold' : f.give ? (it.type === 'drug' ? `Give ${it.label}` : item === 'sga' ? 'Insert the airway' : 'Apply CPAP') : 'Submit'}
        </button>
        <span className="sr-note">{missing.length > 0 ? `Still needed: ${missing.join(', ')}.` : left > 0 ? `${left} left unanswered. They'll show in the debrief.` : 'Ready.'}</span>
      </div>
    </form>
  );
}
