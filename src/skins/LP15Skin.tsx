import type { DeviceView } from '../device/useDevice';
import { Channel, Key, Toast, alarmText, clock, dash, elapsed, nibpText, type Palette } from './common';
import { phaseLabel } from './XSeriesSkin';

const C: Palette = {
  ecg: '#42f56f',
  spo2: '#3ec7ff',
  nibp: '#f5f5f5',
  co2: '#f5f5f5',
  temp: '#ffb347',
  text: '#ffffff',
};

/**
 * LP15-style skin: full device face with the screen in the centre, numbered therapy keys
 * (1 Energy Select, 2 Charge, 3 Shock) on the left, speed dial and monitoring keys on the
 * right, and the function keys under the screen. Generic styling only, no logos or artwork.
 */
export function LP15Skin({ view }: { view: DeviceView }) {
  const { device, display: d } = view;
  const s = view.scenario!;
  const nibp = nibpText(view);
  const alarm = view.now > view.alarmsSilencedUntil ? alarmText(view) : null;
  const charged = device.phase === 'charged';

  return (
    <div className="lp-device">
      <div className="lp-top">
        <span className="lp-speaker" aria-hidden />
        <span className="lp-name">TRAINING SIMULATOR</span>
        <span className="lp-led" data-on={device.padsAttached} title="Pads connected" />
      </div>
      <div className="lp-body">
        {/* therapy column */}
        <div className="lp-left">
          <Key view={view} label="On" functional={false} className="lp-on">ON</Key>
          <Key view={view} label="Analyze" onPress={view.actions.analyze} className="lp-analyze">ANALYZE</Key>
          <div className="lp-energy">
            <span className="lp-num">1</span>
            <div className="lp-energy-keys">
              <span>ENERGY SELECT</span>
              <div>
                <Key view={view} label="Energy down" onPress={() => view.actions.stepEnergy(-1)} className="lp-small">▼</Key>
                <Key view={view} label="Energy up" onPress={() => view.actions.stepEnergy(1)} className="lp-small">▲</Key>
              </div>
            </div>
          </div>
          <Key view={view} label="Charge" onPress={view.actions.charge} className={`lp-charge ${device.phase === 'charging' ? 'busy' : ''}`}>
            <span className="lp-num">2</span> CHARGE
          </Key>
          <Key view={view} label="Shock" onPress={view.actions.shock} className={`lp-shock ${charged ? 'ready' : ''}`}>
            <span className="lp-num">3</span> SHOCK
          </Key>
          <div className="lp-pacing">
            <Key view={view} label="Pacer" functional={false} className="lp-small wide">PACER</Key>
            <Key view={view} label="Rate" functional={false} className="lp-small">RATE</Key>
            <Key view={view} label="Current" functional={false} className="lp-small">CURRENT</Key>
            <Key view={view} label="Pause" functional={false} className="lp-small">PAUSE</Key>
            <Key view={view} label="Sync" functional={false} className="lp-small">SYNC</Key>
          </div>
        </div>

        {/* screen */}
        <div className="lp-center">
          <div className="lp-screen screen">
            <div className="lp-status">
              <span>{device.mode === 'aed' ? 'AED MODE' : 'MANUAL MODE'}</span>
              <span className="lp-train">TRAINING SIMULATOR</span>
              <span>{elapsed(view.now, s.startedAt)}</span>
              <span>{clock(view.now)}</span>
              <span>{view.muted ? '🔇' : '🔊'}</span>
            </div>
            <div className="lp-numerics">
              <div className={`lp-num-box ${view.alarms.hr ? 'alarm' : ''}`} style={{ color: C.ecg }}>
                <div className="t-label">HR {d.ecgLead && d.hr != null && <span key={view.beat} className="heart">♥</span>}</div>
                <div className="t-value big">{d.hrShown ? dash(d.hr) : '---'}</div>
              </div>
              <div className={`lp-num-box ${view.alarms.spo2 ? 'alarm' : ''}`} style={{ color: C.spo2 }}>
                <div className="t-label">SpO2 %</div>
                <div className="t-value big">{d.spo2Shown ? dash(d.spo2) : '---'}</div>
              </div>
              <div className={`lp-num-box wide ${view.alarms.sys ? 'alarm' : ''}`} style={{ color: C.nibp }}>
                <div className="t-label">NIBP mmHg</div>
                <div className="t-value mid">{nibp.main}</div>
                <div className="t-sub">{nibp.sub}</div>
              </div>
              <div className={`lp-num-box ${view.alarms.etco2 || view.alarms.rr ? 'alarm' : ''}`} style={{ color: C.co2 }}>
                <div className="t-label">CO2 mmHg</div>
                <div className="t-value mid">{d.etco2Shown ? dash(d.etco2) : '---'}</div>
                <div className="t-sub">RR {d.rrShown ? dash(d.rr) : '---'}</div>
              </div>
              <div className="lp-num-box" style={{ color: C.temp }}>
                <div className="t-label">TEMP °C</div>
                <div className="t-value mid">{d.tempShown ? dash(d.temp, 1) : '---'}</div>
              </div>
            </div>
            {alarm && <div className="lp-alarm blink">{alarm}</div>}
            <div className="lp-waves">
              <Channel view={view} kind="ecg" color={C.ecg} label={d.ecgLead === 'PADS' ? 'PADDLES' : 'II'} offText={device.padsAttached ? '' : '*** LEADS OFF ***'} widthMm={130} />
              <Channel view={view} kind="pleth" color={C.spo2} label="SpO2" offText="SpO2 — NO SENSOR" widthMm={130} />
              <Channel view={view} kind="capno" color={C.co2} label="CO2" offText="CO2 — NO LINE" widthMm={130} />
            </div>
            <div className="lp-bottom">
              <span className="lp-energy-disp">
                ENERGY <b>{device.energy} J</b>
              </span>
              <span className={`lp-msg ${charged ? 'charged' : ''}`}>{device.message || phaseLabel(view)}</span>
              <span>SHOCKS {device.shockCount}</span>
            </div>
            <Toast text={view.toast} />
          </div>
          <div className="lp-fkeys">
            <Key view={view} label="Code Summary" functional={false} className="lp-f">CODE<br />SUMMARY</Key>
            <Key view={view} label="Alarms" onPress={view.actions.silenceAlarms} className="lp-f" title="Silence alarms 2 min">ALARMS</Key>
            <Key view={view} label="Options" functional={false} className="lp-f">OPTIONS</Key>
            <Key view={view} label="Event" functional={false} className="lp-f">EVENT</Key>
            <Key view={view} label="Home Screen" functional={false} className="lp-f">HOME<br />SCREEN</Key>
            <Key view={view} label="Mode" onPress={() => view.actions.setMode(device.mode === 'aed' ? 'manual' : 'aed')} className="lp-f" title="Toggle AED / Manual">
              AED /<br />MANUAL
            </Key>
            <Key view={view} label="Disarm" onPress={view.actions.disarm} className="lp-f">DISARM</Key>
            <Key view={view} label="Print" functional={false} className="lp-f">PRINT</Key>
          </div>
        </div>

        {/* monitoring column */}
        <div className="lp-right">
          <Key view={view} label="Speed Dial" functional={false} className="lp-dial">
            <span />
          </Key>
          <Key view={view} label="Lead" onPress={view.actions.cycleLead} className="lp-small wide">LEAD</Key>
          <Key view={view} label="Size" functional={false} className="lp-small wide">SIZE</Key>
          <Key view={view} label="12-Lead" functional={false} className="lp-small wide">12-LEAD</Key>
          <Key view={view} label="NIBP" onPress={view.actions.startNibp} className="lp-small wide">NIBP</Key>
          <Key view={view} label="CO2" functional={false} className="lp-small wide">CO2</Key>
          <Key view={view} label="Volume" onPress={view.actions.toggleMute} className="lp-small wide">{view.muted ? 'UNMUTE' : 'MUTE'}</Key>
        </div>
      </div>
    </div>
  );
}
