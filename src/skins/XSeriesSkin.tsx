import type { DeviceView } from '../device/useDevice';
import { WaveformStrip } from '../waveform/WaveformStrip';
import { analyzePrompted } from '../engine/deviceMachine';
import { clockElapsed } from '../shared/scenario';
import { BootScreen, Key, Toast, alarmText, clock, dash, dateTime, elapsed, nibpText } from './common';

export const XS_W = 1000;
/** Height of the drawing in design pixels (everything is laid out on a 1000-wide grid). */
export const XS_H = 846;
/** The case starts 40 px down the drawing; the learner view crops that empty band away. */
export const XS_TOP = 40;

/** Colour conventions of the reference layout. */
const C = {
  ecg: '#6fe05a',
  hr: '#8be04e',
  nibp: '#2fb0f5',
  co2: '#ff22b0',
  spo2: '#f4e81c',
  temp: '#ffffff',
};

/**
 * X-series-style skin, laid out from the reference photo: blue case, light grey bezel,
 * seven soft keys down the left of the screen, navigation keys on the right, and the
 * 1-2-3 therapy row (Analyze, Energy Select, Charge, Shock) underneath.
 * Generic: no manufacturer names or logos.
 */
export function XSeriesSkin({ view }: { view: DeviceView }) {
  const { device, display: d, power } = view;
  const s = view.scenario!;
  const on = power === 'on';
  const nibp = nibpText(view);
  const alarm = on && view.now > view.alarmsSilencedUntil ? alarmText(view) : null;
  const charged = device.phase === 'charged';
  const etco2Max = Math.max(60, Math.ceil(((view.effective?.vitals.etco2 ?? 40) * 1.2) / 10) * 10);

  return (
    <div className="zx" style={{ width: XS_W, height: XS_H }}>
      <div className="zx-tab" aria-hidden />
      <Key view={view} label="Power" onPress={view.actions.power} className={`zx-power ${on ? 'on' : ''}`} title="Power on / off">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
          <path d="M12 3v8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <path d="M6.3 6.8a8 8 0 1 0 11.4 0" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        </svg>
      </Key>

      <div className="zx-bezel" />
      <div className="zx-brand">TRAINING SIMULATOR</div>

      {/* soft keys left of the screen */}
      <div className="zx-softkeys">
        <Key view={view} label="Lead" onPress={view.actions.cycleLead} className="zx-soft" />
        <Key view={view} label="12-Lead" functional={false} className="zx-soft" />
        <Key view={view} label="CO2" onPress={view.actions.toggleCo2} className={`zx-soft ${view.co2On ? 'latched' : ''}`} title="CO2 monitoring on / off" />
        <Key view={view} label="Drugs" functional={false} className="zx-soft" />
        <Key view={view} label="Sync" functional={false} className="zx-soft" />
        <Key view={view} label="NIBP" onPress={view.actions.startNibp} className="zx-soft" />
        <Key view={view} label="Back" functional={false} className="zx-soft" />
      </div>

      {/* screen */}
      <div className="zx-screen screen">
        {power === 'booting' && <BootScreen className="zx-boot" />}
        {on && (
          <>
            <div className="zx-top">
              <span className="zx-date">
                {dateTime(view.now)} &nbsp;{clock(view.now)}
              </span>
              {alarm ? (
                <span className="zx-alarm blink">{alarm}</span>
              ) : (
                <span className="zx-mode">{device.mode === 'aed' ? 'AED' : 'Adult'}</span>
              )}
              <span className="zx-batt">100%</span>
              <span className="zx-elapsed">{elapsed(clockElapsed(s, view.now), 0)}</span>
            </div>
            <div className={`zx-msg ${charged ? 'charged' : ''} ${device.message ? 'active' : ''}`}>
              {device.message || (view.now <= view.alarmsSilencedUntil ? 'ALARMS SILENCED' : '')}
            </div>

            <div className="zx-icons">
              <div className="zx-icon">I, II,<br />III…</div>
              <div className="zx-icon big">12</div>
              <div className={`zx-icon ${view.co2On ? 'active' : ''}`}>CO<sub>2</sub></div>
              <div className="zx-icon big">✚</div>
              <div className="zx-icon">SYNC</div>
              <div className="zx-icon">NIBP</div>
              <div className="zx-icon big">↩</div>
            </div>

            <div className="zx-waves">
              <CprOverlay view={view} className="cpr-overlay zx-cpr" />
              <div className="zx-ch ecg">
                <div className="zx-ch-label" style={{ color: C.ecg }}>
                  {d.ecgLead === 'PADS' ? 'PADS' : 'II'} <span>1.0 cm/mV</span>
                </div>
                {!d.ecgLead && <div className="zx-off" style={{ color: C.ecg }}>{device.padsAttached ? '' : 'LEAD FAULT'}</div>}
                <WaveformStrip engine={view.engine} channel="ecg" color={C.ecg} enabled={!!d.ecgLead} range={[-1.5, 2]} lineWidth={1.6} widthMm={100} />
              </div>
              <div className="zx-ch co2">
                <div className="zx-ch-label" style={{ color: C.co2 }}>
                  CO2 <span>0 to {etco2Max} mmHg</span>
                </div>
                <div className="zx-scale" style={{ color: C.co2 }}>
                  <span>{etco2Max}</span>
                  <span>{etco2Max / 2}</span>
                  <span>0</span>
                </div>
                {!d.capno && <div className="zx-off" style={{ color: C.co2 }}>{view.co2On ? 'CO2 NOT CONNECTED' : 'CO2 OFF'}</div>}
                <WaveformStrip engine={view.engine} channel="capno" color={C.co2} enabled={d.capno} range={[-3, etco2Max]} lineWidth={1.4} fill widthMm={100} />
              </div>
              <div className="zx-ch spo2">
                <div className="zx-ch-label" style={{ color: C.spo2 }}>
                  SpO2 <span>1 X</span>
                </div>
                {!d.pleth && <div className="zx-off" style={{ color: C.spo2 }}>SpO2 NO SENSOR</div>}
                <WaveformStrip engine={view.engine} channel="pleth" color={C.spo2} enabled={d.pleth} range={[-0.15, 1.4]} lineWidth={1.6} widthMm={100} />
              </div>
            </div>

            <div className="zx-nums">
              <div className={`zx-num hr ${view.alarms.hr ? 'alarm' : ''}`}>
                <div className="zx-hdr" style={{ background: C.hr }}>
                  {d.hrFromSpo2 ? 'PR' : 'HR'} {d.hr != null && <span key={view.beat} className="heart">♥</span>}
                  <small>bpm</small>
                </div>
                <div className="zx-val xl" style={{ color: C.hr }}>{d.hrShown ? dash(d.hr) : '---'}</div>
              </div>
              <div className={`zx-num nibp ${view.alarms.sys ? 'alarm' : ''}`}>
                <div className="zx-hdr" style={{ background: C.nibp }}>
                  NIBP <small>mmHg</small>
                </div>
                <div className="zx-nibp" style={{ color: C.nibp }}>
                  {view.nibp.status === 'measuring' && d.nibpShown ? (
                    <>
                      <div className="zx-val lg">{view.nibp.cuff}</div>
                      <div className="zx-map">cuff</div>
                    </>
                  ) : (
                    <>
                      <div className="zx-val lg">{nibp.main.split('/')[0]}</div>
                      <div className="zx-val lg">{nibp.main.split('/')[1]}</div>
                      <div className="zx-map">{view.nibp.reading && d.nibpShown && view.nibp.status === 'idle' ? `(${view.nibp.reading.map})` : nibp.sub}</div>
                    </>
                  )}
                </div>
              </div>
              <div className={`zx-num co2 ${view.alarms.etco2 || view.alarms.rr ? 'alarm' : ''}`}>
                <div className="zx-hdr" style={{ background: C.co2 }}>
                  EtCO2 <small>mmHg</small>
                </div>
                <div className="zx-val lg" style={{ color: C.co2 }}>{d.etco2Shown ? dash(d.etco2) : '---'}</div>
                <div className="zx-br" style={{ color: C.co2 }}>
                  BR <b>{d.rrShown ? dash(d.rr) : '---'}</b>
                </div>
              </div>
              <div className={`zx-num spo2 ${view.alarms.spo2 ? 'alarm' : ''}`}>
                <div className="zx-hdr dark" style={{ background: C.spo2 }}>
                  SpO2 <small>%</small>
                </div>
                <div className="zx-spo2">
                  <div className="zx-val lg" style={{ color: C.spo2 }}>{d.spo2Shown ? dash(d.spo2) : '---'}</div>
                  <div className="zx-bargraph" style={{ borderColor: C.spo2 }}>
                    <i style={{ height: d.spo2 != null && d.pleth ? `${30 + (view.beat % 2) * 50}%` : 0, background: C.spo2 }} />
                  </div>
                </div>
              </div>
            </div>

            <div className="zx-bottom">
              <div className={`zx-defib ${charged ? 'charged' : ''} ${device.phase === 'charging' ? 'charging' : ''}`}>
                <span>{device.mode === 'aed' ? 'AED' : 'DEFIB'}</span>
                <b>{device.chargedEnergy ?? device.energy} J</b>
              </div>
              <div className="zx-status">
                <div className={`zx-phase ${device.phase}`}>{phaseLabel(view)}</div>
                <div className={device.padsAttached ? 'ok' : 'warn'}>{device.padsAttached ? 'Pads connected' : 'CHECK PADS'}</div>
              </div>
              <div className="zx-pbox">
                <span>Shocks</span>
                <b>{device.shockCount}</b>
              </div>
              <div className="zx-temp">
                <div className="zx-hdr dark" style={{ background: C.temp }}>
                  Temp <small>°C</small>
                </div>
                <div className="zx-val md">{d.tempShown ? dash(d.temp, 1) : '---'}</div>
              </div>
            </div>
          </>
        )}
        <Toast text={on ? view.toast : null} />
      </div>

      {/* right of screen */}
      <div className="zx-sensor" aria-hidden />
      <div className="zx-navpanel" />
      <Key view={view} label="Alarm Silence" onPress={view.actions.silenceAlarms} className="zx-nav nav-alarm" title="Silence alarms 2 min">
        <span className="zx-glyph">🔕</span>
      </Key>
      <Key view={view} label="Home / Display" functional={false} className="zx-nav nav-home" title="Home / Display">
        <span className="zx-glyph">⌂</span>
      </Key>
      <Key view={view} label="Up" functional={false} className="zx-nav nav-up arrow" title="Up">
        <span className="zx-glyph">↱</span>
      </Key>
      <Key view={view} label="Select" functional={false} className="zx-nav nav-sel" title="Select">
        <span className="zx-glyph">●</span>
      </Key>
      <Key view={view} label="Down" functional={false} className="zx-nav nav-down arrow" title="Down">
        <span className="zx-glyph">↳</span>
      </Key>
      <Key view={view} label="Snapshot" functional={false} className="zx-nav nav-snap" title="Snapshot">
        <span className="zx-glyph">📷</span>
      </Key>
      <Key view={view} label="Volume" onPress={view.actions.toggleMute} className="zx-nav nav-vol" title={view.muted ? 'Unmute' : 'Mute'}>
        <span className="zx-glyph">{view.muted ? '🔇' : '🔊'}</span>
      </Key>

      {/* lower panel */}
      <div className="zx-leds" aria-hidden>
        <span className={`led ${on ? 'on' : ''}`} />
        <span className="led on" />
        <span className="zx-led-icons">⏚ &nbsp;⚡</span>
      </div>
      <Key view={view} label="Pacer" functional={false} className="zx-pacer">PACER</Key>
      <div className="zx-tray" />
      <span className="zx-n n1">1</span>
      <span className="zx-n n2">2</span>
      <span className="zx-n n3">3</span>
      <Key view={view} label="Analyze" onPress={view.actions.analyze} className={`zx-analyze ${analyzePrompted(device) ? 'prompt' : ''}`}>ANALYZE</Key>
      <div className="zx-energy">
        <Key view={view} label="Energy up" onPress={() => view.actions.stepEnergy(1)} className="zx-eup">▲</Key>
        <span>ENERGY<br />SELECT</span>
        <Key view={view} label="Energy down" onPress={() => view.actions.stepEnergy(-1)} className="zx-edn">▼</Key>
      </div>
      <Key view={view} label="Charge" onPress={view.actions.charge} className={`zx-charge ${device.phase === 'charging' ? 'busy' : ''}`}>CHARGE</Key>
      <span className="zx-shock-label">SHOCK</span>
      <div className="zx-shock-well" />
      <Key view={view} label="Shock" onPress={view.actions.shock} className={`zx-shock ${charged ? 'ready' : ''}`}>
        <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden>
          <path d="M13 2 5 14h6l-2 8 9-13h-6l1-7z" fill="#fff" />
        </svg>
      </Key>
      <Key view={view} label="Disarm" onPress={view.actions.disarm} className="zx-disarm" title="Disarm">DISARM</Key>

      <div className="zx-grille" aria-hidden>
        <i />
        <i />
      </div>
    </div>
  );
}

/** Time left in the current CPR period, m:ss. */
export function cprLeft(view: DeviceView): string {
  const ms = Math.max(0, (view.device.cprUntil ?? view.now) - view.now);
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Large CPR countdown shown over the waveforms during the 2-minute CPR period. */
export function CprOverlay({ view, className }: { view: DeviceView; className: string }) {
  if (view.device.phase !== 'cpr') return null;
  return (
    <div className={className} role="timer" aria-label="CPR time remaining">
      <span>CPR</span>
      <b>{cprLeft(view)}</b>
    </div>
  );
}

export function phaseLabel(view: DeviceView): string {
  const d = view.device;
  switch (d.phase) {
    case 'analyzing':
      return 'ANALYZING';
    case 'shockAdvised':
      return 'SHOCK ADVISED';
    case 'noShockAdvised':
      return 'NO SHOCK ADVISED';
    case 'charging':
      return `CHARGING ${d.chargedEnergy ?? d.energy} J`;
    case 'charged':
      return `CHARGED ${d.chargedEnergy ?? d.energy} J`;
    case 'shocked':
      return 'SHOCK DELIVERED';
    case 'disarmed':
      return 'DISARMED';
    case 'cpr':
      return `CPR ${cprLeft(view)}`;
    default:
      return d.mode === 'aed' ? 'AED READY' : 'MANUAL DEFIB';
  }
}
