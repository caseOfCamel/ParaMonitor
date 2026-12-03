import type { DeviceView } from '../device/useDevice';
import { Channel, Key, Toast, alarmText, clock, dash, elapsed, nibpText, type Palette } from './common';

const C: Palette = {
  ecg: '#3cff5a',
  spo2: '#35d4ff',
  nibp: '#ff5a5a',
  co2: '#ffe14a',
  temp: '#e6e6e6',
  text: '#f2f2f2',
};

/**
 * X-series-style skin: landscape colour display, waveforms stacked on the left, numeric
 * tiles on the right, softkeys along the bottom and therapy keys on the right of the case.
 * Generic styling only: no manufacturer logos or artwork.
 */
export function XSeriesSkin({ view }: { view: DeviceView }) {
  const { device, display: d } = view;
  const s = view.scenario!;
  const nibp = nibpText(view);
  const alarm = view.now > view.alarmsSilencedUntil ? alarmText(view) : null;
  const silenced = view.now <= view.alarmsSilencedUntil;
  const modeLabel = device.mode === 'aed' ? 'AED' : 'MANUAL DEFIB';
  const charged = device.phase === 'charged';

  return (
    <div className="xs-device">
      <div className="xs-handle" aria-hidden />
      <div className="xs-body">
        <div className="xs-left">
          <div className="xs-screen screen">
            {/* status bar */}
            <div className="xs-status">
              <span className="xs-mode">{modeLabel}</span>
              <span className="xs-pt">ADULT</span>
              <span className="xs-train">TRAINING SIMULATOR</span>
              <span className="xs-elapsed">⏱ {elapsed(view.now, s.startedAt)}</span>
              <span>{clock(view.now)}</span>
              <span className={`xs-audio ${view.muted ? 'off' : ''}`}>{view.muted ? '🔇' : '🔊'}</span>
              <span className="xs-batt" aria-label="battery">
                <i />
              </span>
            </div>
            {alarm && <div className="xs-alarm blink">{alarm}</div>}
            {!alarm && silenced && <div className="xs-alarm silenced">ALARMS SILENCED</div>}
            {device.message && <div className={`xs-msg ${charged ? 'charged' : ''}`}>{device.message}</div>}

            <div className="xs-main">
              <div className="xs-waves">
                <Channel view={view} kind="ecg" color={C.ecg} label={d.ecgLead === 'PADS' ? 'PADS' : 'II'} offText={device.padsAttached ? '' : 'LEADS OFF'} />
                <Channel view={view} kind="pleth" color={C.spo2} label="SpO2" offText="SpO2 SENSOR OFF" />
                <Channel view={view} kind="capno" color={C.co2} label="CO2 mmHg" offText="CO2 LINE OFF" />
                <div className="xs-defib-strip">
                  <span>
                    {device.mode === 'aed' ? 'AED' : 'Defib'} <b>{device.energy} J</b>
                  </span>
                  <span>Sel. Energy</span>
                  <span className={`xs-phase ${device.phase}`}>{phaseLabel(view)}</span>
                  <span>Shocks: {device.shockCount}</span>
                  <span className={device.padsAttached ? 'ok' : 'warn'}>{device.padsAttached ? 'PADS ON' : 'NO PADS'}</span>
                </div>
              </div>

              <div className="xs-tiles">
                <div className={`xs-tile ${view.alarms.hr ? 'alarm' : ''}`} style={{ color: C.ecg }}>
                  <div className="t-label">
                    HR <small>bpm</small>
                    {d.ecgLead && d.hr != null && <span key={view.beat} className="heart">♥</span>}
                  </div>
                  <div className="t-value big">{d.hrShown ? dash(d.hr) : '---'}</div>
                  <div className="t-limits">{s.alarmLimits.hr.high}<br />{s.alarmLimits.hr.low}</div>
                </div>
                <div className={`xs-tile ${view.alarms.spo2 ? 'alarm' : ''}`} style={{ color: C.spo2 }}>
                  <div className="t-label">SpO2 <small>%</small></div>
                  <div className="t-value big">{d.spo2Shown ? dash(d.spo2) : '---'}</div>
                  <div className="t-limits">{s.alarmLimits.spo2.low}</div>
                </div>
                <div className={`xs-tile ${view.alarms.sys ? 'alarm' : ''}`} style={{ color: C.nibp }}>
                  <div className="t-label">NIBP <small>mmHg</small></div>
                  <div className="t-value mid">{nibp.main}</div>
                  <div className="t-sub">{nibp.sub}</div>
                </div>
                <div className="xs-tile split" style={{ color: C.co2 }}>
                  <div className={view.alarms.etco2 ? 'alarm' : ''}>
                    <div className="t-label">EtCO2</div>
                    <div className="t-value mid">{d.etco2Shown ? dash(d.etco2) : '---'}</div>
                  </div>
                  <div className={view.alarms.rr ? 'alarm' : ''}>
                    <div className="t-label">RR <small>br/min</small></div>
                    <div className="t-value mid">{d.rrShown ? dash(d.rr) : '---'}</div>
                  </div>
                </div>
                <div className="xs-tile" style={{ color: C.temp }}>
                  <div className="t-label">Temp <small>°C</small></div>
                  <div className="t-value mid">{d.tempShown ? dash(d.temp, 1) : '---'}</div>
                </div>
              </div>
            </div>

            <div className="xs-softlabels">
              <span>Lead</span>
              <span>NIBP</span>
              <span>Mode</span>
              <span>12-Lead</span>
              <span>Alarms</span>
              <span>Trends</span>
              <span>Snapshot</span>
            </div>
            <Toast text={view.toast} />
          </div>

          <div className="xs-softkeys">
            <Key view={view} label="Lead" onPress={view.actions.cycleLead} className="soft" />
            <Key view={view} label="NIBP" onPress={view.actions.startNibp} className="soft" />
            <Key view={view} label="Mode" onPress={() => view.actions.setMode(device.mode === 'aed' ? 'manual' : 'aed')} className="soft" title="Toggle AED / Manual" />
            <Key view={view} label="12-Lead" functional={false} className="soft" />
            <Key view={view} label="Alarms" onPress={view.actions.silenceAlarms} className="soft" title="Silence alarms 2 min" />
            <Key view={view} label="Trends" functional={false} className="soft" />
            <Key view={view} label="Snapshot" functional={false} className="soft" />
          </div>
          <div className="xs-navkeys">
            <Key view={view} label="Home" functional={false} className="nav">⌂</Key>
            <Key view={view} label="Up" functional={false} className="nav">▲</Key>
            <Key view={view} label="Select" functional={false} className="nav">●</Key>
            <Key view={view} label="Down" functional={false} className="nav">▼</Key>
            <Key view={view} label="Code Marker" functional={false} className="nav wide">Code Marker</Key>
            <Key view={view} label="Print" functional={false} className="nav wide">Print</Key>
          </div>
        </div>

        <div className="xs-right">
          <div className="xs-brandless">TRAINING<br />SIMULATOR</div>
          <div className="xs-therapy">
            <Key view={view} label="Pacer" functional={false} className="therapy" />
            <Key view={view} label="Sync" functional={false} className="therapy" />
            <Key view={view} label="Analyze" onPress={view.actions.analyze} className="therapy analyze" />
          </div>
          <div className="xs-energy">
            <div className="xs-energy-label">Energy</div>
            <Key view={view} label="Energy up" onPress={() => view.actions.stepEnergy(1)} className="energy">▲</Key>
            <div className="xs-energy-val">{device.energy} J</div>
            <Key view={view} label="Energy down" onPress={() => view.actions.stepEnergy(-1)} className="energy">▼</Key>
          </div>
          <Key view={view} label="Charge" onPress={view.actions.charge} className={`charge ${device.phase === 'charging' ? 'busy' : ''}`}>
            <span className="num">2</span> CHARGE
          </Key>
          <Key view={view} label="Shock" onPress={view.actions.shock} className={`shock ${charged ? 'ready' : ''}`}>
            <span className="num">3</span> ⚡ SHOCK
          </Key>
          <Key view={view} label="Disarm" onPress={view.actions.disarm} className="disarm">Disarm</Key>
          <div className="xs-quick">
            <Key view={view} label="Alarm Suspend" onPress={view.actions.silenceAlarms} className="quick">🔕</Key>
            <Key view={view} label="Volume" onPress={view.actions.toggleMute} className="quick">{view.muted ? '🔇' : '🔊'}</Key>
            <Key view={view} label="Power" functional={false} className="quick power">⏻</Key>
          </div>
        </div>
      </div>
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
    default:
      return 'READY';
  }
}
