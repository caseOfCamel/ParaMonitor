import { useEffect, useRef, useState } from 'react';
import { DIRECTIVES, ITEMS, type DoseUnit, type ItemId, type Route } from '../cases/directives';
import type { DirectiveAttempt, Patient } from '../cases/types';
import { Choice } from './DirectiveCheck';
import { routesFor, unitsFor } from './directiveForm';
import {
  CONDITION_LABELS,
  conditionChip,
  contraChip,
  contraLabel,
  drugBox,
  emptyRecall,
  indicationLabel,
  matchIndication,
  mergeChips,
  readConditions,
  readContras,
  recallMissing,
  recallToAttempt,
  recallUnset,
  type ConditionConcept,
  type ContraConcept,
  type RecallForm,
  type Unclear,
} from './exam/recall';

/** A text box that adds what was typed on Enter or "Add", then clears. */
function Entry({ label, placeholder, onAdd }: { label: string; placeholder: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    const t = text.trim();
    if (!t) return;
    onAdd(t);
    setText('');
  };
  return (
    <div className="ex-form">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={300}
      />
      <button type="button" disabled={!text.trim()} onClick={add}>
        Add
      </button>
    </div>
  );
}

/** Parts of an answer the app couldn't place: "Did you mean" buttons, or a note to try other words. */
function UnclearList<K extends string>({ items, label, onPick, onDrop }: { items: Unclear<K>[]; label: (k: K) => string; onPick: (u: Unclear<K>, k: K) => void; onDrop: (u: Unclear<K>) => void }) {
  return (
    <>
      {items.map((u, i) => (
        <div key={`${u.text}-${i}`} className="ex-dym">
          <span>
            “{u.text}”: kept as you wrote it{u.options.length ? '. Or did you mean' : ''}
          </span>
          {u.options.map((k) => (
            <button key={k} type="button" className="small" onClick={() => onPick(u, k)}>
              {label(k)}
            </button>
          ))}
          <button type="button" className="small ghost" onClick={() => onDrop(u)} aria-label={`Remove “${u.text}”`}>
            ×
          </button>
        </div>
      ))}
    </>
  );
}

/**
 * Exam mode's Directive check: the same questions as the Practice form, but answered from memory.
 * The student types the indication, the conditions they checked and the contraindications they
 * ruled out; nothing lists what this drug needs. It never says whether an answer is right.
 */
export function DirectiveRecall({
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
  afterRun?: boolean;
}) {
  const it = ITEMS[item];
  const [f, setF] = useState<RecallForm>(() => emptyRecall(item));
  const set = (patch: Partial<RecallForm>) => setF((x) => ({ ...x, ...patch }));
  const [indOptions, setIndOptions] = useState<{ text: string; keys: string[] } | null>(null);
  const [condUnclear, setCondUnclear] = useState<Unclear<ConditionConcept>[]>([]);
  const [contraUnclear, setContraUnclear] = useState<Unclear<ContraConcept>[]>([]);
  const missing = recallMissing(item, f);
  const unset = recallUnset(f);
  const units = unitsFor(item);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'start' });
  }, []);

  // anything typed is accepted: what the app can't place is kept as written for the debrief
  const words = (patch: Partial<RecallForm['words']>) => setF((x) => ({ ...x, words: { ...x.words, ...patch } }));
  const addIndication = (text: string) => {
    const r = matchIndication(item, text);
    if (r.outcome === 'sure') {
      set({ indication: r.keys[0] });
      words({ indication: '' });
      setIndOptions(null);
    } else {
      words({ indication: text });
      setIndOptions({ text, keys: r.keys });
    }
  };
  const addConditions = (text: string) => {
    const r = readConditions(text);
    setF((x) => ({ ...x, conditions: mergeChips(x.conditions, r.chips), words: { ...x.words, conditions: [...x.words.conditions, ...r.unclear.map((u) => u.text)] } }));
    setCondUnclear((u) => [...u, ...r.unclear]);
  };
  const addContras = (text: string) => {
    const r = readContras(text);
    setF((x) => ({ ...x, contras: mergeChips(x.contras, r.chips), words: { ...x.words, contras: [...x.words.contras, ...r.unclear.map((u) => u.text)] } }));
    setContraUnclear((u) => [...u, ...r.unclear]);
  };
  const without = (list: string[], text: string) => {
    const i = list.indexOf(text);
    return i < 0 ? list : [...list.slice(0, i), ...list.slice(i + 1)];
  };

  return (
    <form
      ref={ref}
      className="dc dc-recall"
      onSubmit={(e) => {
        e.preventDefault();
        if (!missing.length) onSubmit(recallToAttempt(item, f));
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
          ? 'Fill this in as you would have at the time, from memory. A contraindication only counts as ruled out if you checked for it before that line.'
          : 'From memory, in your own words. Anything goes: what the app can’t place is kept as you wrote it, and you can compare it with the directive in the debrief. The clock keeps running.'}
      </p>

      <fieldset>
        <legend>1. Indication</legend>
        {f.indication || f.words.indication ? (
          <div className="dc-chips">
            <span className="dc-chip">
              {f.indication ? indicationLabel(f.indication) : <>“{f.words.indication}” <em className="dc-own">your words</em></>}
              <button
                type="button"
                className="dc-x"
                aria-label="Change the indication"
                onClick={() => {
                  setF((x) => ({ ...x, indication: null, words: { ...x.words, indication: '' } }));
                  setIndOptions(null);
                }}
              >
                ×
              </button>
            </span>
          </div>
        ) : (
          <Entry label="Indication" placeholder="Why, or “not indicated”" onAdd={addIndication} />
        )}
        {indOptions && indOptions.keys.length > 0 && !f.indication && (
          <div className="ex-dym">
            <span>Kept as you wrote it. Or did you mean</span>
            {indOptions.keys.map((k) => (
              <button
                key={k}
                type="button"
                className="small"
                onClick={() => {
                  setF((x) => ({ ...x, indication: k, words: { ...x.words, indication: '' } }));
                  setIndOptions(null);
                }}
              >
                {indicationLabel(k)}
              </button>
            ))}
            <button type="button" className="small ghost" onClick={() => setIndOptions(null)}>
              Keep my words
            </button>
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend>2. Conditions</legend>
        <Entry label="Conditions" placeholder="What you checked, with values" onAdd={addConditions} />
        <UnclearList
          items={condUnclear}
          label={(k) => CONDITION_LABELS[k]}
          onPick={(u, k) => {
            setF((x) => ({ ...x, conditions: mergeChips(x.conditions, [conditionChip(k, u.text)]), words: { ...x.words, conditions: without(x.words.conditions, u.text) } }));
            setCondUnclear((l) => l.filter((y) => y !== u));
          }}
          onDrop={(u) => {
            words({ conditions: without(f.words.conditions, u.text) });
            setCondUnclear((l) => l.filter((y) => y !== u));
          }}
        />
        {f.conditions.map((c) => (
          <div key={c.concept} className="dc-row">
            <span className="dc-label">
              {CONDITION_LABELS[c.concept]}
              {c.value != null && <b> {c.value}</b>}
            </span>
            <span className="dc-controls">
              <Choice
                label={CONDITION_LABELS[c.concept]}
                value={c.met}
                options={[
                  [true, 'Met'],
                  [false, 'Not met'],
                ]}
                onChange={(met) => set({ conditions: f.conditions.map((x) => (x === c ? { ...x, met } : x)) })}
              />
              <button type="button" className="dc-x" aria-label={`Remove ${CONDITION_LABELS[c.concept]}`} onClick={() => set({ conditions: f.conditions.filter((x) => x !== c) })}>
                ×
              </button>
            </span>
          </div>
        ))}
      </fieldset>

      <fieldset>
        <legend>3. Contraindications</legend>
        <Entry label="Contraindications" placeholder="What you ruled out or found" onAdd={addContras} />
        <UnclearList
          items={contraUnclear}
          label={contraLabel}
          onPick={(u, k) => {
            setF((x) => ({ ...x, contras: mergeChips(x.contras, [contraChip(k, u.text)]), words: { ...x.words, contras: without(x.words.contras, u.text) } }));
            setContraUnclear((l) => l.filter((y) => y !== u));
          }}
          onDrop={(u) => {
            words({ contras: without(f.words.contras, u.text) });
            setContraUnclear((l) => l.filter((y) => y !== u));
          }}
        />
        {f.contras.map((c) => (
          <div key={c.concept} className="dc-row">
            <span className="dc-label">{contraLabel(c.concept)}</span>
            <span className="dc-controls">
              <Choice
                label={contraLabel(c.concept)}
                value={c.present}
                options={[
                  [true, 'Present'],
                  [false, 'Ruled out'],
                ]}
                onChange={(present) => set({ contras: f.contras.map((x) => (x === c ? { ...x, present } : x)) })}
              />
              <button type="button" className="dc-x" aria-label={`Remove ${contraLabel(c.concept)}`} onClick={() => set({ contras: f.contras.filter((x) => x !== c) })}>
                ×
              </button>
            </span>
          </div>
        ))}
      </fieldset>

      <fieldset>
        <legend>4. Decision</legend>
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
          <legend>5. The 5 rights</legend>
          <label className="dc-check">
            <input type="checkbox" checked={f.patient} onChange={(e) => set({ patient: e.target.checked })} /> Right patient: identity confirmed
          </label>
          <label className="dc-field">
            <span>Right {it.type === 'drug' ? 'drug, from the drug box' : 'equipment'}</span>
            <select value={f.formulation} onChange={(e) => set({ formulation: e.target.value })}>
              <option value="">Choose…</option>
              {drugBox(item).map((x) => (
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
        <span className="sr-note">
          {missing.length > 0
            ? `Still needed: ${missing.join(', ')}.`
            : unset > 0
              ? `${unset} answer${unset === 1 ? ' needs' : 's need'} Met / Not met or Present / Ruled out, or they count as not stated.`
              : 'Ready.'}
        </span>
      </div>
    </form>
  );
}
