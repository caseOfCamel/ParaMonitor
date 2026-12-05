/**
 * Tips for solo practice: shown once before a student's first case, and any time from the
 * Tips button. Says how to get the most out of it given what the app can and can't understand.
 */
export const TIPS_KEY = 'paramonitor:solo:tipsSeen';

export const tipsSeen = () => {
  try {
    return localStorage.getItem(TIPS_KEY) === '1';
  } catch {
    return true;
  }
};
export const markTipsSeen = () => {
  try {
    localStorage.setItem(TIPS_KEY, '1');
  } catch {
    // nothing to do
  }
};

/** Ways of saying things the app knows, grouped like a call. Examples, not a script. */
export const PHRASE_GROUPS: [string, string[]][] = [
  ['Arriving and the primary', ['Scene safe, BSI', 'Any bystanders?', 'Introduce myself', 'Check LOA / AVPU', 'Check the airway', 'Check breathing', 'Check a radial pulse', 'Skin colour, temp and condition', 'Shock assessment (cap refill and skin)', 'Rapid body survey / check for life threats']],
  ['Secondary', ['Head-to-toe', 'Auscultate the chest', 'Check pupils', 'GCS', 'CSM', 'Blood glucose', 'Look at the wound', 'Gag reflex']],
  ['History', ['What’s the problem today?', 'When did it start?', 'What makes it better or worse?', 'Any pain?', 'Pain out of 10?', 'Any allergies?', 'What medications do you take?', 'Past medical history?', 'When did you last eat?', 'What happened before this?']],
  ['Monitor', ['Pads on', '3-lead', 'SpO2', 'BP', 'EtCO2', 'Temp']],
  ['Treatment', ['NRB at 15 L', 'Nasal cannula at 2 L', 'Simple face mask at 8 L', 'Position of comfort', 'Suction', 'OPA / NPA', 'BVM', 'Direct pressure', 'Tourniquet', 'Splint', 'C-spine / SMR', 'Coach their breathing']],
  ['Medications (each opens a Directive check)', ['Salbutamol', 'Epinephrine', 'Dexamethasone', 'Acetaminophen', 'Ibuprofen', 'CPAP', 'i-gel / SGA']],
  ['Calls', ['Call for backup', 'Load and go', 'Patch to the hospital']],
];

export function SoloTips({ onClose, closeLabel = 'Got it' }: { onClose: () => void; closeLabel?: string }) {
  return (
    <div className="wn-backdrop" onClick={onClose}>
      <div className="wn-panel st-panel" role="dialog" aria-modal="true" aria-labelledby="st-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="st-title">Tips for solo practice</h2>
        <ul className="st-list">
          <li>
            <b>Start CEMCAP, then arrive.</b> Press <i>Start CEMCAP</i> as you begin it (that starts the total clock), then <i>Arrive at the patient</i>. Anything timed in the case counts from arrival.
          </li>
          <li>
            <b>One thing at a time.</b> Say or type one step per line, like “check a radial pulse”, then “NRB at 15 L”. Short lists joined with “and” work too.
          </li>
          <li>
            <b>Use the standard terms</b> you’d use on a call: “auscultate”, “SpO2”, “rapid body survey”. Plain words work too, but slang and long stories may not.
          </li>
          <li>
            <b>Oxygen:</b> name the device and the flow, like “NRB at 15 L”. You can say them on separate lines (“O2”, then “15 litres”, then “non-rebreather”); they count from the first one.
          </li>
          <li>
            <b>If something didn’t register, keep going.</b> In the debrief you can pick what you meant, or tap “Not what I meant” on a wrong match. It counts at the time you said it.
          </li>
          <li>
            <b>Buttons:</b> monitor leads, pads and CPR are buttons. Analyze and Shock are on the monitor.
          </li>
        </ul>
        <details className="st-phrases">
          <summary>Phrases the app knows</summary>
          {PHRASE_GROUPS.map(([group, phrases]) => (
            <div key={group} className="st-group">
              <h4>{group}</h4>
              <p>{phrases.map((p) => `“${p}”`).join(' · ')}</p>
            </div>
          ))}
          <p className="st-more">These are examples. Most other ways of saying the same thing work too.</p>
        </details>
        <button type="button" className="primary" autoFocus onClick={onClose}>
          {closeLabel}
        </button>
      </div>
    </div>
  );
}
