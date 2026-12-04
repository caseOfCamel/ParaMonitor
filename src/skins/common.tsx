import type { ReactNode } from 'react';
import type { DeviceView } from '../device/useDevice';
import { WaveformStrip } from '../waveform/WaveformStrip';
import { APP_VERSION } from '../shared/appVersion';

export const dash = (v: number | null | undefined, digits = 0) => (v == null ? '---' : digits ? v.toFixed(digits) : String(v));

/** LP15-style SpO2 readout: anything under 50 % shows as "<50", like the real monitor. */
export const lpSpo2 = (v: number | null) => (v == null ? '---' : v < 50 ? '<50' : String(v));

/**
 * LP15-style message area text. The device's AED prompt always wins; alarms never replace it
 * (on the real monitor an alarm is the tone plus the flashing vital sign). With no prompt, the
 * area shows ALARMS SILENCED while alarms are silenced, as the real one does.
 */
export const lpMessage = (deviceMessage: string, alarmsSilenced: boolean) => deviceMessage || (alarmsSilenced ? 'ALARMS SILENCED' : '');

export function clock(now: number) {
  const d = new Date(now);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export function elapsed(now: number, since: number) {
  const s = Math.max(0, Math.floor((now - since) / 1000));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export interface Palette {
  ecg: string;
  spo2: string;
  nibp: string;
  co2: string;
  temp: string;
  text: string;
}

/** A hardware or soft key. Non-functional keys show the "not available" toast. */
export function Key({
  label,
  onPress,
  className = '',
  view,
  functional = true,
  children,
  title,
}: {
  label: string;
  onPress?: () => void;
  className?: string;
  view: DeviceView;
  functional?: boolean;
  children?: ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      className={`key ${className} ${functional ? '' : 'key-nf'}`}
      title={title ?? label}
      aria-label={title ?? label}
      onPointerDown={() => view.actions.unlockAudio()}
      onClick={() => (functional && onPress ? onPress() : view.actions.notAvailable(label))}
    >
      {children ?? label}
    </button>
  );
}

/** One waveform channel with its label, or the "no signal" message a real monitor shows. */
export function Channel({
  view,
  kind,
  color,
  label,
  offText,
  widthMm,
}: {
  view: DeviceView;
  kind: 'ecg' | 'pleth' | 'capno';
  color: string;
  label: string;
  offText: string;
  widthMm?: number;
}) {
  const d = view.display;
  const on = kind === 'ecg' ? !!d.ecgLead : kind === 'pleth' ? d.pleth : d.capno;
  const range: [number, number] =
    kind === 'ecg' ? [-1.4, 1.9] : kind === 'pleth' ? [-0.1, 1.35] : [-2, Math.max(50, (view.effective?.vitals.etco2 ?? 40) * 1.25)];
  return (
    <div className="channel">
      <div className="channel-label" style={{ color }}>
        {label}
      </div>
      {!on && <div className="channel-off" style={{ color }}>{offText}</div>}
      {kind === 'capno' && on && <div className="channel-scale" style={{ color }}>{Math.round(range[1])}</div>}
      <WaveformStrip engine={view.engine} channel={kind} color={color} enabled={on} range={range} widthMm={widthMm} />
    </div>
  );
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="toast" role="status">
      {text}
    </div>
  );
}

export function alarmText(view: DeviceView): string | null {
  const parts: string[] = [];
  if (view.rhythmAlarm) parts.push(view.rhythmAlarm);
  const names: Record<string, string> = { hr: 'HR', spo2: 'SpO2', sys: 'NIBP SYS', rr: 'RR', etco2: 'EtCO2' };
  for (const [k, v] of Object.entries(view.alarms)) parts.push(`${names[k]} ${v === 'low' ? 'LOW' : 'HIGH'}`);
  return parts.length ? parts.join('  •  ') : null;
}

export function nibpText(view: DeviceView) {
  const n = view.nibp;
  if (!view.display.nibpShown) return { main: '---/---', sub: '' };
  if (n.status === 'measuring') return { main: `${n.cuff}`, sub: 'CUFF mmHg' };
  if (n.status === 'failed') return { main: '---/---', sub: 'NO READING' };
  if (!n.reading) return { main: '---/---', sub: '' };
  const ageMin = Math.floor((view.now - n.reading.at) / 60000);
  return { main: `${n.reading.sys}/${n.reading.dia}`, sub: `(${n.reading.map})  ${ageMin < 1 ? 'now' : `${ageMin} min`}` };
}

/** Shown while the monitor runs its power-on self-test. */
export function BootScreen({ className = '' }: { className?: string }) {
  return (
    <div className={`boot ${className}`}>
      <div className="boot-title">TRAINING SIMULATOR</div>
      <div className="boot-sub">Self-test in progress…</div>
      <div className="boot-bar">
        <i />
      </div>
      <div className="boot-foot">Not for clinical use · Software {APP_VERSION}</div>
    </div>
  );
}

export function dateTime(now: number) {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()}`;
}

export const TRAINING_LABEL = 'TRAINING SIMULATOR — NOT FOR CLINICAL USE';
