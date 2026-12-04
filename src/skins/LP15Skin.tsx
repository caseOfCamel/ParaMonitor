import type { DeviceView } from '../device/useDevice';
import { WaveformStrip } from '../waveform/WaveformStrip';
import { analyzePrompted } from '../engine/deviceMachine';
import { clockElapsed } from '../shared/scenario';
import { BootScreen, Key, Toast, clock, dash, elapsed, lpMessage, lpSpo2 } from './common';
import { CprOverlay, phaseLabel } from './XSeriesSkin';

export const LP_W = 1200;
export const LP_H = 900;

const C = {
  hr: '#5fd16f',
  ecg: '#5fd16f',
  spo2: '#4b8dff',
  co2: '#f5a25a',
  temp: '#ffffff',
  nibp: '#bfe3ff',
};

/**
 * LP15-style skin, laid out from the reference photo: light grey case, screen on the left
 * with numerics down its left edge, the numbered 1-2-3 therapy keys and monitoring keys on a
 * dark panel to the right, speed dial bottom right, printer and function keys below.
 * Generic: no manufacturer names or logos.
 */
export function LP15Skin({ view }: { view: DeviceView }) {
  const { device, display: d, power } = view;
  const s = view.scenario!;
  const on = power === 'on';
  const charged = device.phase === 'charged';
  const silenced = on && view.now <= view.alarmsSilencedUntil;
  const n = view.nibp;
  const co2Max = Math.max(50, Math.ceil(((view.effective?.vitals.etco2 ?? 40) * 1.2) / 10) * 10);
  const bell = <span className={`lp-bell ${silenced ? 'off' : ''}`}>{silenced ? '🔕' : '🔔'}</span>;

  return (
    <div className="lp" style={{ width: LP_W, height: LP_H }}>
      {/* screen bezel */}
      <div className="lp-bezel" />
      <div className="lp-brand">
        <svg viewBox="0 0 40 24" width="40" height="24" aria-hidden>
          <polyline points="1,14 9,14 12,9 15,14 18,14 21,3 24,21 27,14 39,14" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
        </svg>
        Training Simulator
      </div>
      {[
        [30, 40],
        [830, 40],
        [30, 630],
        [830, 630],
      ].map(([x, y]) => (
        <span key={`${x}-${y}`} className="lp-screw" style={{ left: x - 13, top: y - 13 }} aria-hidden />
      ))}

      <div className="lp-screen screen">
        {power === 'booting' && <BootScreen className="lp-boot" />}
        {on && (
          <>
            <div className="lp-topbar">
              <span className="lp-hr-label" style={{ color: C.hr }}>{d.hrFromSpo2 ? 'PR' : 'HR'}</span>
              <span className="lp-clock">{elapsed(clockElapsed(s, view.now), 0)}</span>
              <span className="lp-time">{clock(view.now)}</span>
              <span className="lp-battbox">
                <b>1</b>
                <i className="lp-batt low" />
              </span>
              <span className="lp-battbox">
                <b>2</b>
                <i className="lp-batt" />
              </span>
              <span className={`lp-energybox ${charged ? 'charged' : ''} ${device.phase === 'charging' ? 'charging' : ''}`}>
                <span>⚡</span>
                {device.chargedEnergy ?? device.energy}J
              </span>
            </div>

            {/* numerics down the left edge */}
            <div className="lp-nums">
              <div className={`lp-tile hr ${view.alarms.hr ? 'alarm' : ''}`}>
                {bell}
                {d.ecgLead && d.hr != null && <span key={view.beat} className="heart lp-heart">♥</span>}
                <div className="lp-val xl" style={{ color: C.hr }}>{d.hrShown ? dash(d.hr) : '---'}</div>
              </div>
              <div className={`lp-tile ${view.alarms.spo2 ? 'alarm' : ''}`}>
                <div className="lp-hdr" style={{ color: C.spo2 }}>
                  SpO2 <span>%</span>
                </div>
                {bell}
                <div className="lp-val xl" style={{ color: C.spo2 }}>{d.spo2Shown ? lpSpo2(d.spo2) : '---'}</div>
              </div>
              <div className={`lp-tile ${view.alarms.etco2 || view.alarms.rr ? 'alarm' : ''}`}>
                <div className="lp-hdr" style={{ color: C.co2 }}>
                  CO2 <span>mmHg</span>
                </div>
                {bell}
                <div className="lp-val lg" style={{ color: C.co2 }}>{d.etco2Shown ? dash(d.etco2) : '---'}</div>
                <div className="lp-rr" style={{ color: C.co2 }}>{d.rrShown ? dash(d.rr) : '--'}RR</div>
              </div>
              <div className="lp-tile">
                <div className="lp-hdr" style={{ color: C.temp }}>
                  Temp <span>°C</span>
                </div>
                {bell}
                <div className="lp-val lg" style={{ color: C.temp }}>{d.tempShown ? dash(d.temp, 1) : '---'}</div>
              </div>
              <div className={`lp-tile nibp ${view.alarms.sys ? 'alarm' : ''}`}>
                <div className="lp-hdr" style={{ color: C.nibp }}>
                  NIBP <span>mmHg</span>
                </div>
                {bell}
                {!d.nibpShown ? (
                  <div className="lp-val md lp-nibp" style={{ color: C.nibp }}>
                    ---
                    <br />
                    ---
                  </div>
                ) : n.status === 'measuring' ? (
                  <div className="lp-val md lp-nibp" style={{ color: C.nibp }}>
                    <small>CUFF</small> {n.cuff}
                  </div>
                ) : n.status === 'failed' || !n.reading ? (
                  <div className="lp-val md lp-nibp" style={{ color: C.nibp }}>
                    ---
                    <br />
                    ---
                  </div>
                ) : (
                  <>
                    <div className="lp-map" style={{ color: C.nibp }}>{n.reading.map}</div>
                    <div className="lp-val md lp-nibp" style={{ color: C.nibp }}>
                      {n.reading.sys}
                      <br />
                      {n.reading.dia}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* waveforms */}
            <div className="lp-waves">
              <CprOverlay view={view} className="cpr-overlay lp-cpr" />
              <div className="lp-ch ecg">
                <div className="lp-ch-label" style={{ color: C.ecg }}>
                  {d.ecgLead === 'PADS' ? 'PADDLES' : 'II'} x1.0
                </div>
                {!d.ecgLead && <div className="lp-off" style={{ color: C.ecg }}>{device.padsAttached ? '' : 'LEADS OFF'}</div>}
                <WaveformStrip engine={view.engine} channel="ecg" color={C.ecg} enabled={!!d.ecgLead} range={[-1.4, 1.9]} lineWidth={1.5} widthMm={120} />
              </div>
              <div className="lp-ch spo2">
                <div className="lp-ch-label right" style={{ color: C.spo2 }}>
                  SpO2
                </div>
                {!d.pleth && <div className="lp-off" style={{ color: C.spo2 }}>SpO2 NO SENSOR</div>}
                <WaveformStrip engine={view.engine} channel="pleth" color={C.spo2} enabled={d.pleth} range={[-0.15, 1.35]} lineWidth={1.5} widthMm={120} />
              </div>
              <div className="lp-ch co2">
                <div className="lp-ch-label right mid" style={{ color: C.co2 }}>
                  CO2
                </div>
                <div className="lp-co2scale" style={{ color: C.co2 }}>
                  <span>{co2Max}</span>
                  <span>0</span>
                </div>
                {!d.capno && <div className="lp-off" style={{ color: C.co2 }}>CO2 NO LINE</div>}
                <WaveformStrip engine={view.engine} channel="capno" color={C.co2} enabled={d.capno} range={[-2, co2Max]} lineWidth={1.5} widthMm={120} />
              </div>
            </div>

            {/* Message area: AED prompts are never covered by alarms. Like the real LP15, an alarm
                shows as the flashing vital sign and the tone, not as text here. */}
            <div className={`lp-prompt ${charged ? 'charged' : ''}`} role="status">
              {lpMessage(device.message, silenced)}
            </div>

            <div className="lp-status">
              <span>{device.mode === 'aed' ? 'AED MODE' : 'MANUAL MODE'}</span>
              <span className={`lp-phase ${device.phase}`}>{device.phase === 'idle' ? '' : phaseLabel(view)}</span>
              <span>SHOCKS: {device.shockCount}</span>
              <span className={device.padsAttached ? '' : 'lp-warn'}>{device.padsAttached ? 'PADS' : 'CONNECT ELECTRODES'}</span>
            </div>
          </>
        )}
        <Toast text={on ? view.toast : null} />
      </div>

      {/* vents under the screen */}
      <div className="lp-vents" aria-hidden>
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} />
        ))}
      </div>

      {/* right control panel */}
      <div className="lp-panel" />
      <div className="lp-icons" aria-hidden>
        <span className={`lp-dotled ${on ? 'on' : ''}`} />
        <span className="lp-dotled" />
        <span className="lp-dotled" />
        <div>⏚ &nbsp;✎ &nbsp;🔧</div>
      </div>
      <span className="lp-bignum" style={{ top: 50 }}>1</span>
      <span className="lp-bignum" style={{ top: 102 }}>2</span>
      <span className="lp-bignum" style={{ top: 148 }}>3</span>

      <Key view={view} label="On" onPress={view.actions.power} className={`lp-pill lp-on ${on || power === 'booting' ? 'lit' : ''}`} title="Power on / off">
        <i className="lp-led" /> ON
      </Key>

      <Key view={view} label="CPR" functional={false} className="lp-pill lp-cpr" title="CPR">
        <i className="lp-led" /> CPR
      </Key>
      <Key view={view} label="Analyze" onPress={view.actions.analyze} className="lp-pill lp-analyze" title="Analyze">
        <i className={`lp-led ${device.phase === 'analyzing' ? 'lit' : analyzePrompted(device) ? 'lit blink' : ''}`} /> ANALYZE
      </Key>
      <Key view={view} label="Lead" onPress={view.actions.cycleLead} className="lp-pill lp-half lp-lead">LEAD</Key>
      <Key view={view} label="Size" functional={false} className="lp-pill lp-half lp-size">SIZE</Key>
      <Key view={view} label="Sync" functional={false} className="lp-pill lp-sync">
        <i className="lp-led" /> SYNC
      </Key>
      <Key view={view} label="NIBP" onPress={view.actions.startNibp} className="lp-pill lp-nibpkey">
        <i className={`lp-led ${n.status === 'measuring' ? 'lit' : ''}`} /> NIBP
      </Key>
      <Key view={view} label="Alarms" onPress={view.actions.silenceAlarms} className="lp-pill lp-alarms" title="Silence alarms 2 min">
        <i className={`lp-led ${silenced ? 'lit' : ''}`} /> ALARMS
      </Key>
      <Key view={view} label="Options" functional={false} className="lp-pill lp-options">OPTIONS</Key>
      <Key view={view} label="Event" functional={false} className="lp-pill lp-event">EVENT</Key>
      <Key view={view} label="Home Screen" functional={false} className="lp-round lp-home" title="Home screen">
        ⌂
      </Key>
      <span className="lp-home-label">HOME<br />SCREEN</span>
      <Key view={view} label="Brightness" onPress={view.actions.toggleMute} className="lp-round lp-bright" title={view.muted ? 'Unmute' : 'Mute'}>
        {view.muted ? '🔇' : '☀'}
      </Key>

      {/* therapy box */}
      <div className="lp-therapy" />
      <div className="lp-energy">
        <Key view={view} label="Energy down" onPress={() => view.actions.stepEnergy(-1)} className="lp-ehalf">▼</Key>
        <span>
          ENERGY
          <br />
          SELECT
        </span>
        <Key view={view} label="Energy up" onPress={() => view.actions.stepEnergy(1)} className="lp-ehalf">▲</Key>
      </div>
      <Key view={view} label="Charge" onPress={view.actions.charge} className={`lp-pill lp-charge ${device.phase === 'charging' ? 'busy' : ''}`}>CHARGE</Key>
      <span className={`lp-shockled ${charged ? 'lit' : ''}`} aria-hidden />
      <Key view={view} label="Shock" onPress={view.actions.shock} className={`lp-shock ${charged ? 'ready' : ''}`} title="Shock">
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden>
          <path d="M14 1 4 14h6l-3 9 11-14h-6l2-8z" fill="#fff" stroke="#c43b12" strokeWidth="0.6" />
        </svg>
      </Key>

      {/* pacing box */}
      <div className="lp-pacing" />
      <Key view={view} label="Pacer" functional={false} className="lp-pill lp-pacer">
        <i className="lp-led" /> PACER
      </Key>
      <Key view={view} label="Rate" functional={false} className="lp-pill lp-rate">▼ &nbsp;RATE&nbsp; ▲</Key>
      <Key view={view} label="Current" functional={false} className="lp-pill lp-current">▼ CURRENT ▲</Key>
      <Key view={view} label="Pause" functional={false} className="lp-pill lp-pause">PAUSE</Key>
      <Key view={view} label="Disarm" onPress={view.actions.disarm} className="lp-pill lp-disarm" title="Disarm">DISARM</Key>

      {/* speed dial */}
      <svg className="lp-dial-label" viewBox="0 0 300 120" width="300" height="120" aria-hidden>
        <path id="lpdial" d="M20,115 A160,160 0 0 1 280,115" fill="none" />
        <text fontSize="20" letterSpacing="3" fill="#3a3632" fontFamily="DejaVu Sans Mono, Menlo, monospace" fontWeight="700">
          <textPath href="#lpdial" startOffset="12%">
            SPEED DIAL
          </textPath>
        </text>
      </svg>
      <Key view={view} label="Speed Dial" functional={false} className="lp-dial" title="Speed dial">
        <span />
      </Key>

      {/* lower left function keys */}
      <div className="lp-lowpanel" />
      <Key view={view} label="12 Lead" functional={false} className="lp-pill lp-12">12 LEAD</Key>
      <Key view={view} label="Transmit" functional={false} className="lp-pill lp-tx">TRANSMIT</Key>
      <Key view={view} label="Code Summary" functional={false} className="lp-pill lp-code">CODE<br />SUMMARY</Key>
      <Key view={view} label="Print" functional={false} className="lp-pill lp-print">PRINT</Key>

      {/* printer */}
      <div className="lp-printer" aria-hidden>
        <div className="lp-paper" />
        <div className="lp-latch" />
      </div>

      {/* therapy cable connector: shows the pads state the instructor has set */}
      <div
        className={`lp-connector ${device.padsAttached ? 'connected' : ''}`}
        title={device.padsAttached ? 'Pads connected' : 'Pads not connected'}
        aria-label={device.padsAttached ? 'Pads connected' : 'Pads not connected'}
      >
        <span className="lp-plug">⟷</span>
        <span className="lp-cable" />
      </div>
    </div>
  );
}
