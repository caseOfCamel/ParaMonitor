import type { Tone } from '../engine/deviceMachine';

/** All device sounds: QRS beep, alarms, charge tones and voice prompts. */
export class DeviceAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private chargeOsc: OscillatorNode | null = null;
  private chargeGain: GainNode | null = null;
  private readyTimer: number | null = null;
  private alarmTimer: number | null = null;
  muted = false;
  voice = true;

  /** Must be called from a user gesture (browsers block audio until then). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    }
    void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.25;
    if (m) window.speechSynthesis?.cancel();
  }

  private beep(freq: number, ms: number, type: OscillatorType = 'sine', gain = 0.6, at = 0) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const gn = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(gain, t + 0.005);
    gn.gain.setValueAtTime(gain, t + ms / 1000 - 0.01);
    gn.gain.linearRampToValueAtTime(0, t + ms / 1000);
    o.connect(gn).connect(this.master);
    o.start(t);
    o.stop(t + ms / 1000 + 0.02);
  }

  /** QRS beep; pitch follows SpO2 when it is known, like real monitors. */
  qrs(spo2: number | null) {
    const f = spo2 == null ? 880 : 520 + Math.max(0, Math.min(100, spo2) - 70) * 14;
    this.beep(f, 60, 'sine', 0.35);
  }

  tone(t: Tone, chargeMs = 5000) {
    switch (t) {
      case 'charging':
        this.startCharging(chargeMs);
        break;
      case 'charged':
        this.stopCharging();
        this.startReady();
        break;
      case 'shock':
        this.stopAll();
        this.beep(140, 120, 'square', 0.5);
        break;
      case 'stop':
        this.stopAll();
        break;
      case 'error':
        this.beep(220, 180, 'square', 0.3);
        break;
    }
  }

  private startCharging(ms: number) {
    this.stopAll();
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const gn = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(500, t);
    o.frequency.linearRampToValueAtTime(1100, t + ms / 1000);
    gn.gain.value = 0.18;
    o.connect(gn).connect(this.master);
    o.start();
    this.chargeOsc = o;
    this.chargeGain = gn;
  }

  private stopCharging() {
    try {
      this.chargeOsc?.stop();
    } catch {
      /* already stopped */
    }
    this.chargeOsc?.disconnect();
    this.chargeGain?.disconnect();
    this.chargeOsc = null;
    this.chargeGain = null;
  }

  /** Continuous "charged and ready" tone until shock or disarm. */
  private startReady() {
    const loop = () => {
      this.beep(1150, 450, 'sine', 0.25);
    };
    loop();
    this.readyTimer = window.setInterval(loop, 500);
  }

  stopAll() {
    this.stopCharging();
    if (this.readyTimer != null) window.clearInterval(this.readyTimer);
    this.readyTimer = null;
  }

  /** High-priority alarm: repeating triple beep while `on`. */
  setAlarm(on: boolean) {
    if (on && this.alarmTimer == null) {
      const pattern = () => {
        this.beep(960, 140, 'triangle', 0.35, 0);
        this.beep(960, 140, 'triangle', 0.35, 0.22);
        this.beep(960, 140, 'triangle', 0.35, 0.44);
      };
      pattern();
      this.alarmTimer = window.setInterval(pattern, 2500);
    } else if (!on && this.alarmTimer != null) {
      window.clearInterval(this.alarmTimer);
      this.alarmTimer = null;
    }
  }

  /** Scenario time limit reached: two rounds of alarm beeps, then "Time's up" in the AED voice. */
  timeUp() {
    for (const at of [0, 0.9]) {
      this.beep(880, 160, 'square', 0.4, at);
      this.beep(880, 160, 'square', 0.4, at + 0.25);
      this.beep(880, 160, 'square', 0.4, at + 0.5);
    }
    window.setTimeout(() => this.speak("Time's up."), 1800);
  }

  speak(text: string) {
    if (this.muted || !this.voice || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.0;
    u.pitch = 0.9;
    window.speechSynthesis.speak(u);
  }

  dispose() {
    this.stopAll();
    this.setAlarm(false);
    window.speechSynthesis?.cancel();
    void this.ctx?.close();
  }
}
