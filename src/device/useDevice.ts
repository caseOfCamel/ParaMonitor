import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyzeDecision, chargeTimeMs } from '../engine/analysis';
import { initialDeviceState, reduce, type DeviceEvent, type DeviceState, type Effect } from '../engine/deviceMachine';
import { useTimeUp } from '../audio/useTimeUp';
import { DeviceAudio } from '../audio/audio';
import { rhythmInfo } from '../shared/rhythms';
import { checkAlarms, clockElapsed, effectiveState, meanArterial, type AlarmState, type EffectiveState } from '../shared/scenario';
import type { Conversion, RoomMeta, Scenario } from '../shared/types';
import type { NewEvent, SyncBackend } from '../sync/backend';
import { MonitorEngine } from '../waveform/engine';

export interface NibpReading {
  sys: number;
  dia: number;
  map: number;
  at: number;
}

export interface NibpState {
  status: 'idle' | 'measuring' | 'failed';
  cuff: number;
  reading: NibpReading | null;
}

export type EcgLead = 'II' | 'PADS';

export interface Display {
  ecgLead: EcgLead | null;
  hr: number | null;
  /** HR tile shown (sensor attached); value can still be null = "---". */
  hrShown: boolean;
  /** True when the rate shown comes from the SpO2 probe (pulse rate, "PR") rather than the ECG. */
  hrFromSpo2: boolean;
  spo2: number | null;
  spo2Shown: boolean;
  pleth: boolean;
  nibpShown: boolean;
  rr: number | null;
  rrShown: boolean;
  etco2: number | null;
  etco2Shown: boolean;
  capno: boolean;
  temp: number | null;
  tempShown: boolean;
}

export type PowerState = 'off' | 'booting' | 'on';
export const BOOT_MS = 2500;

export interface DeviceActions {
  /** ON / power key: off → self-test → on, or on → off. */
  power(): void;
  analyze(): void;
  charge(): void;
  shock(): void;
  disarm(): void;
  setEnergy(j: number): void;
  stepEnergy(dir: 1 | -1): void;
  startNibp(): void;
  cycleLead(): void;
  toggleMute(): void;
  /** X-series: the soft key beside the CO2 icon turns CO2 monitoring on / off. */
  toggleCo2(): void;
  silenceAlarms(): void;
  notAvailable(label: string): void;
  /** Call from any user gesture; browsers only allow audio after one. */
  unlockAudio(): void;
}

export interface DeviceView {
  ready: boolean;
  roomMissing: boolean;
  meta: RoomMeta | null;
  scenario: Scenario | null;
  effective: EffectiveState | null;
  device: DeviceState;
  display: Display;
  nibp: NibpState;
  power: PowerState;
  alarms: AlarmState;
  rhythmAlarm: string | null;
  alarmsSilencedUntil: number;
  muted: boolean;
  /** X-series CO2 monitoring switched on with its soft key (the LP15 starts CO2 when the line is connected). */
  co2On: boolean;
  toast: string | null;
  beat: number;
  engine: MonitorEngine;
  actions: DeviceActions;
  now: number;
}

/** Energy steps offered by the energy select buttons. */
export const ENERGY_STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 85, 100, 120, 150, 170, 200, 225, 250, 275, 300, 325, 360];

const EMPTY_DISPLAY: Display = {
  ecgLead: null, hr: null, hrShown: false, hrFromSpo2: false, spo2: null, spo2Shown: false, pleth: false, nibpShown: false,
  rr: null, rrShown: false, etco2: null, etco2Shown: false, capno: false, temp: null, tempShown: false,
};

export function useDevice(backend: SyncBackend, code: string, name: string, defaultEnergy = 200): DeviceView {
  const [meta, setMeta] = useState<RoomMeta | null>(null);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [conversion, setConversion] = useState<Conversion | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => backend.serverNow());
  // learners only ever use AED mode
  const [device, setDevice] = useState<DeviceState>(() => initialDeviceState(backend.serverNow(), defaultEnergy, 'aed'));
  const [nibp, setNibp] = useState<NibpState>({ status: 'idle', cuff: 0, reading: null });
  const [lead, setLead] = useState<EcgLead>('II');
  const [muted, setMuted] = useState(false);
  const [co2On, setCo2On] = useState(false);
  const [silencedUntil, setSilencedUntil] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [beat, setBeat] = useState(0);
  const [power, setPower] = useState<PowerState>('off');
  const powerRef = useRef<PowerState>('off');
  const bootTimer = useRef<number | null>(null);
  powerRef.current = power;

  const audio = useMemo(() => new DeviceAudio(), []);
  const engine = useMemo(
    () => new MonitorEngine({ rhythm: 'nsr', hr: 78, amplitude: 1, artifact: 'none', rr: 16, etco2: 38, spo2: 97 }),
    [],
  );

  const deviceRef = useRef(device);
  const scenarioRef = useRef(scenario);
  const conversionRef = useRef(conversion);
  const timerRef = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);
  const displayRef = useRef<Display>(EMPTY_DISPLAY);
  scenarioRef.current = scenario;
  conversionRef.current = conversion;

  // --- room subscription -------------------------------------------------------------
  useEffect(() => {
    return backend.subscribeRoom(code, (snap) => {
      setMeta(snap.meta);
      setScenario(snap.scenario);
      setConversion(snap.conversion);
      setLoaded(true);
    });
  }, [backend, code]);

  // --- clock: 4 Hz is plenty for numerics and trends ----------------------------------
  useEffect(() => {
    const id = window.setInterval(() => setNow(backend.serverNow()), 250);
    return () => window.clearInterval(id);
  }, [backend]);

  const effective = useMemo(() => (scenario ? effectiveState(scenario, conversion, now) : null), [scenario, conversion, now]);

  // --- waveform engine ---------------------------------------------------------------
  useEffect(() => {
    engine.start();
    return () => {
      engine.stop();
      audio.dispose();
      // leaving the device (e.g. the session ended): nothing left may fire or speak
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      if (bootTimer.current != null) window.clearTimeout(bootTimer.current);
      nibpTimers.current.forEach((t) => window.clearInterval(t));
      window.speechSynthesis?.cancel();
    };
  }, [engine, audio]);

  useEffect(() => {
    if (!scenario || !effective) return;
    engine.synth.setParams({
      rhythm: effective.rhythm,
      hr: effective.vitals.hr,
      amplitude: scenario.amplitude,
      artifact: scenario.artifact,
      rr: effective.vitals.rr,
      etco2: effective.vitals.etco2,
      spo2: effective.vitals.spo2,
      capnoShape: scenario.capnoShape,
      pulse: effective.hasPulse,
    });
  }, [engine, scenario, effective]);

  // --- logging -----------------------------------------------------------------------
  const log = useCallback(
    (ev: Omit<NewEvent, 'who' | 'role'>) => {
      const s = scenarioRef.current;
      const t = backend.serverNow();
      const eff = s ? effectiveState(s, conversionRef.current, t) : null;
      const clock = s ? clockElapsed(s, t) : undefined;
      void backend.pushEvent(code, { who: name, role: 'user', rhythm: eff?.rhythm, clock, ...ev }).catch(() => undefined);
    },
    [backend, code, name],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2000);
  }, []);

  // --- 12:00 on the scenario clock: alarm + "Time's up" -------------------------------
  const timeUpToast = useCallback(() => showToast("TIME'S UP"), [showToast]);
  useTimeUp(scenario, now, audio, timeUpToast);

  // --- device state machine ----------------------------------------------------------
  const dispatch = useCallback(
    (event: DeviceEvent) => {
      const prev = deviceRef.current;
      const r = reduce(prev, event, {
        now: backend.serverNow(),
        analyze: () => {
          const s = scenarioRef.current;
          if (!s) return 'noShock';
          return analyzeDecision(s.shockDecision, s.artifact, Math.random, effectiveState(s, conversionRef.current, backend.serverNow()).rhythm);
        },
      });
      deviceRef.current = r.state;
      setDevice(r.state);
      let timerSet = false;
      for (const e of r.effects) {
        runEffect(e, r.state);
        if (e.kind === 'timer') timerSet = true;
      }
      if (!timerSet && r.state.phase !== prev.phase && timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [backend],
  );

  const runEffect = (e: Effect, state: DeviceState) => {
    switch (e.kind) {
      case 'speak':
        audio.speak(e.text);
        break;
      case 'tone':
        audio.tone(e.tone, chargeTimeMs(state.chargedEnergy ?? state.energy));
        break;
      case 'log':
        log({ type: e.type, detail: e.detail, energy: e.energy });
        break;
      case 'timer':
        if (timerRef.current != null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          dispatch(e.event);
        }, e.ms);
        break;
      case 'deliverShock':
        engine.synth.markShock();
        void applyShockOutcome();
        break;
    }
  };

  const applyShockOutcome = async () => {
    const s = scenarioRef.current;
    if (!s || s.shockPlan.mode !== 'convert') return;
    const at = backend.serverNow();
    const current = effectiveState(s, conversionRef.current, at);
    if (current.rhythm === s.shockPlan.toRhythm && current.converted) return;
    const conv: Conversion = { rhythm: s.shockPlan.toRhythm, hr: s.shockPlan.toHr, at, byUid: backend.uid };
    try {
      await backend.writeConversion(code, conv);
      log({ type: 'conversion', detail: `Shock converted ${rhythmInfo(current.rhythm).short} → ${rhythmInfo(conv.rhythm).short}`, rhythm: conv.rhythm });
    } catch {
      /* rule rejected (plan changed meanwhile) */
    }
  };

  // --- displayed values (visibility applied) ----------------------------------------
  const display: Display = useMemo(() => {
    if (!scenario || !effective || power !== 'on') return EMPTY_DISPLAY;
    const v = scenario.visibility;
    const info = rhythmInfo(effective.rhythm);
    const vit = effective.vitals;
    const ecgLead: EcgLead | null = lead === 'PADS' ? (device.padsAttached ? 'PADS' : v.ecg ? 'II' : null) : v.ecg ? 'II' : device.padsAttached ? 'PADS' : null;
    const perfusing = effective.hasPulse;
    // The X-series only shows CO2 once its CO2 soft key has been pressed.
    const co2Active = scenario.skin !== 'xseries' || co2On;
    return {
      ecgLead,
      // Pads or 3-lead give an ECG, and any ECG gives a heart rate.
      hrShown: v.hr || !!ecgLead,
      hrFromSpo2: v.hr && !ecgLead,
      // HR comes from the ECG when there is one, otherwise it is the pulse rate from the SpO2 probe.
      hr: !v.hr && !ecgLead ? null : ecgLead ? (info.countable || (effective.instructorVitals && vit.hr >= 1) ? Math.round(vit.hr) : null) : perfusing ? Math.round(vit.hr) : null,
      spo2Shown: v.spo2,
      // The instructor's SpO2 always shows once the probe is on, even in a pulseless rhythm (e.g. VSA).
      spo2: v.spo2 ? Math.round(vit.spo2) : null,
      pleth: v.pleth,
      nibpShown: v.nibp,
      rrShown: v.rr && co2Active,
      rr: v.rr && co2Active ? (vit.rr > 0 ? Math.round(vit.rr) : 0) : null,
      etco2Shown: v.etco2 && co2Active,
      etco2: v.etco2 && co2Active ? Math.round(vit.etco2) : null,
      capno: v.capno && co2Active,
      tempShown: v.temp,
      temp: v.temp ? Math.round(vit.temp * 10) / 10 : null,
    };
  }, [scenario, effective, device.padsAttached, lead, power, co2On]);
  displayRef.current = display;

  // --- QRS beep ----------------------------------------------------------------------
  useEffect(() => {
    engine.onBeat = () => {
      const d = displayRef.current;
      // Beep and pulse indicators follow the ECG, or the SpO2 pulse when only the probe is on.
      if (!d.ecgLead && !(d.pleth && d.spo2 != null)) return;
      setBeat((b) => b + 1);
      if (d.hrShown) audio.qrs(d.spo2);
    };
    return () => {
      engine.onBeat = null;
    };
  }, [engine, audio]);

  // --- alarms ------------------------------------------------------------------------
  const alarms = useMemo(() => {
    if (!scenario || power !== 'on') return {};
    return checkAlarms(scenario, {
      hr: display.hr,
      spo2: display.spo2,
      sys: display.nibpShown && nibp.reading ? nibp.reading.sys : null,
      rr: display.rr,
      etco2: display.etco2,
    });
  }, [scenario, display, nibp.reading, power]);

  const rhythmAlarm = useMemo(() => {
    if (!effective || !display.ecgLead || !scenario?.alarmsEnabled) return null;
    switch (effective.rhythm) {
      case 'vf_coarse':
      case 'vf_fine':
        return 'VFIB / VTACH';
      case 'vt_pulse':
      case 'vt_pulseless':
        return 'VTACH';
      case 'asystole':
        return 'ASYSTOLE';
      default:
        return null;
    }
  }, [effective, display.ecgLead, scenario?.alarmsEnabled]);

  const alarmActive = (Object.keys(alarms).length > 0 || !!rhythmAlarm) && now > silencedUntil;
  useEffect(() => {
    audio.setAlarm(alarmActive && !muted);
  }, [audio, alarmActive, muted]);

  // --- NIBP cycle --------------------------------------------------------------------
  const nibpTimers = useRef<number[]>([]);
  const startNibp = useCallback(() => {
    const s = scenarioRef.current;
    if (!s) return;
    if (!s.visibility.nibp) {
      showToast('NIBP: connect cuff');
      log({ type: 'nibp', detail: 'NIBP pressed - no cuff connected' });
      return;
    }
    if (nibp.status === 'measuring') {
      nibpTimers.current.forEach((t) => window.clearInterval(t));
      nibpTimers.current = [];
      setNibp((n) => ({ ...n, status: 'idle', cuff: 0 }));
      log({ type: 'nibp', detail: 'NIBP cancelled' });
      return;
    }
    log({ type: 'nibp', detail: 'NIBP started' });
    const total = Math.max(5, s.nibpCycleSec) * 1000;
    const started = Date.now();
    const eff0 = effectiveState(s, conversionRef.current, backend.serverNow());
    const peak = Math.min(280, Math.round((eff0.hasPulse ? eff0.vitals.sys : 140) + 35));
    setNibp((n) => ({ ...n, status: 'measuring', cuff: 0 }));
    const id = window.setInterval(() => {
      const f = (Date.now() - started) / total;
      if (f >= 1) {
        window.clearInterval(id);
        nibpTimers.current = [];
        const sc = scenarioRef.current!;
        const eff = effectiveState(sc, conversionRef.current, backend.serverNow());
        if (!eff.hasPulse || eff.vitals.sys < 30) {
          setNibp((n) => ({ ...n, status: 'failed', cuff: 0 }));
          log({ type: 'nibp', detail: 'NIBP failed - no reading' });
          return;
        }
        const jitter = () => Math.round((Math.random() - 0.5) * 4);
        const sys = Math.round(eff.vitals.sys) + jitter();
        const dia = Math.round(eff.vitals.dia) + jitter();
        const reading = { sys, dia, map: meanArterial(sys, dia), at: backend.serverNow() };
        setNibp({ status: 'idle', cuff: 0, reading });
        log({ type: 'nibp', detail: `NIBP ${sys}/${dia} (${reading.map})` });
        return;
      }
      // inflate during the first 25 %, then step-deflate
      const cuff = f < 0.25 ? (f / 0.25) * peak : peak * (1 - (f - 0.25) / 0.75);
      setNibp((n) => ({ ...n, cuff: Math.round(cuff / (f < 0.25 ? 1 : 5)) * (f < 0.25 ? 1 : 5) }));
    }, 200);
    nibpTimers.current = [id];
  }, [backend, log, nibp.status, showToast]);

  useEffect(() => () => nibpTimers.current.forEach((t) => window.clearInterval(t)), []);

  // Cuff taken off: any measurement stops and the old reading goes away.
  const cuffOn = !!scenario?.visibility.nibp;
  useEffect(() => {
    if (cuffOn) return;
    nibpTimers.current.forEach((t) => window.clearInterval(t));
    nibpTimers.current = [];
    setNibp((n) => (n.status === 'idle' && !n.reading ? n : { status: 'idle', cuff: 0, reading: null }));
  }, [cuffOn]);

  // --- join ---------------------------------------------------------------------------
  useEffect(() => {
    log({ type: 'join', detail: `${name} joined` });
  }, [name, log]);

  // --- pads: the instructor decides when they are on (Procedures completed) ----------
  const padsOn = !!scenario?.visibility.pads;
  useEffect(() => {
    if (deviceRef.current.padsAttached === padsOn) return;
    dispatch({ type: 'PADS', attached: padsOn });
    // An AED that detects pads prompts the learner to press Analyze.
    if (padsOn && powerRef.current === 'on') dispatch({ type: 'PROMPT_ANALYZE' });
  }, [padsOn, dispatch]);

  // --- actions --------------------------------------------------------------------------
  const powerToggle = useCallback(() => {
    if (bootTimer.current != null) window.clearTimeout(bootTimer.current);
    bootTimer.current = null;
    if (powerRef.current === 'off') {
      audio.unlock();
      setPower('booting');
      powerRef.current = 'booting';
      log({ type: 'power', detail: 'Monitor turned on' });
      // fresh device each power cycle; energy default depends on the skin
      const skin = scenarioRef.current?.skin;
      // powers up in AED mode, like an SAED; learners can switch to manual
      const fresh = { ...initialDeviceState(backend.serverNow(), skin === 'xseries' ? 120 : defaultEnergy, 'aed'), padsAttached: deviceRef.current.padsAttached };
      deviceRef.current = fresh;
      setDevice(fresh);
      setCo2On(false);
      bootTimer.current = window.setTimeout(() => {
        bootTimer.current = null;
        setPower('on');
        powerRef.current = 'on';
        // pads already on at power-up: prompt for Analyze
        dispatch({ type: 'PROMPT_ANALYZE' });
      }, BOOT_MS);
      return;
    }
    // power off: abandon everything in progress
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    nibpTimers.current.forEach((t) => window.clearInterval(t));
    nibpTimers.current = [];
    audio.stopAll();
    audio.setAlarm(false);
    window.speechSynthesis?.cancel();
    const off = { ...initialDeviceState(backend.serverNow(), defaultEnergy, 'aed'), padsAttached: deviceRef.current.padsAttached };
    deviceRef.current = off;
    setDevice(off);
    setCo2On(false);
    setNibp({ status: 'idle', cuff: 0, reading: null });
    setPower('off');
    powerRef.current = 'off';
    log({ type: 'power', detail: 'Monitor turned off' });
  }, [audio, backend, defaultEnergy, log]);

  // --- instructor pressed Restart: the monitor turns off, like starting a new call --------
  const resetAt = scenario?.resetAt;
  const lastReset = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (resetAt == null) return;
    const prev = lastReset.current;
    lastReset.current = resetAt;
    if (prev !== undefined && resetAt !== prev && powerRef.current !== 'off') powerToggle();
  }, [resetAt, powerToggle]);

  const actions: DeviceActions = useMemo(() => {
    /** Every key except ON does nothing while the monitor is off. */
    const on =
      <A extends unknown[]>(fn: (...a: A) => void) =>
      (...a: A) => {
        if (powerRef.current === 'on') fn(...a);
      };
    return {
      power: powerToggle,
      analyze: on(() => dispatch({ type: 'ANALYZE' })),
      charge: on(() => {
        // An AED only charges itself after "shock advised"; note the press for the debrief.
        if (deviceRef.current.mode === 'aed') log({ type: 'button', detail: 'Charge pressed in AED mode (no effect)' });
        dispatch({ type: 'CHARGE' });
      }),
      shock: on(() => dispatch({ type: 'SHOCK' })),
      disarm: on(() => dispatch({ type: 'DISARM' })),
      setEnergy: on((j: number) => dispatch({ type: 'SET_ENERGY', joules: j })),
      stepEnergy: on((dir: 1 | -1) => {
        if (deviceRef.current.mode === 'aed') {
          log({ type: 'button', detail: 'Energy select pressed in AED mode (no effect)' });
          return;
        }
        const cur = deviceRef.current.energy;
        const idx = ENERGY_STEPS.findIndex((e) => e >= cur);
        const i = idx < 0 ? ENERGY_STEPS.length - 1 : ENERGY_STEPS[idx] === cur ? idx + dir : dir > 0 ? idx : idx - 1;
        const j = ENERGY_STEPS[Math.min(ENERGY_STEPS.length - 1, Math.max(0, i))];
        dispatch({ type: 'SET_ENERGY', joules: j });
      }),
      startNibp: on(startNibp),
      cycleLead: on(() => {
        setLead((l) => (l === 'II' ? 'PADS' : 'II'));
        log({ type: 'button', detail: 'Lead changed' });
      }),
      toggleMute: () => {
        setMuted((m) => {
          audio.setMuted(!m);
          return !m;
        });
      },
      toggleCo2: on(() => {
        setCo2On((c) => {
          log({ type: 'button', detail: c ? 'CO2 monitoring off' : 'CO2 monitoring on' });
          return !c;
        });
      }),
      silenceAlarms: on(() => {
        setSilencedUntil(backend.serverNow() + 120_000);
        audio.setAlarm(false);
        log({ type: 'button', detail: 'Alarms silenced 2 min' });
      }),
      unlockAudio: () => audio.unlock(),
      notAvailable: on((label: string) => {
        showToast(`${label}: not available in this simulation`);
        log({ type: 'button', detail: `${label} pressed (not available)` });
      }),
    };
  }, [dispatch, startNibp, audio, backend, log, showToast, powerToggle]);

  return {
    ready: loaded && !!scenario,
    roomMissing: loaded && !meta && !scenario,
    meta,
    scenario,
    effective,
    device,
    display,
    nibp,
    power,
    alarms,
    rhythmAlarm,
    alarmsSilencedUntil: silencedUntil,
    muted,
    co2On,
    toast,
    beat,
    engine,
    actions,
    now,
  };
}

export { DeviceAudio };
