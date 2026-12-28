// Procedural, game-wide Web Audio engine. The AudioContext survives scene changes.
// A long, evolving 16-step score loops only after completing the full progression.
export const AMBIENT_SCORE = Object.freeze([
  { notes: [55, 82.41, 110, 164.81], melody: 440, filter: 610 },
  { notes: [65.41, 98, 130.81, 196], melody: 392, filter: 690 },
  { notes: [73.42, 110, 146.83, 220], melody: 349.23, filter: 760 },
  { notes: [61.74, 92.5, 123.47, 185], melody: 329.63, filter: 650 },
  { notes: [49, 73.42, 98, 146.83], melody: 392, filter: 560 },
  { notes: [58.27, 87.31, 116.54, 174.61], melody: 493.88, filter: 720 },
  { notes: [69.3, 103.83, 138.59, 207.65], melody: 440, filter: 790 },
  { notes: [51.91, 77.78, 103.83, 155.56], melody: 349.23, filter: 620 },
  { notes: [65.41, 82.41, 130.81, 164.81], melody: 293.66, filter: 590 },
  { notes: [73.42, 98, 146.83, 196], melody: 349.23, filter: 740 },
  { notes: [55, 73.42, 110, 146.83], melody: 392, filter: 680 },
  { notes: [46.25, 69.3, 92.5, 138.59], melody: 440, filter: 530 },
  { notes: [61.74, 82.41, 123.47, 164.81], melody: 523.25, filter: 710 },
  { notes: [58.27, 77.78, 116.54, 155.56], melody: 493.88, filter: 640 },
  { notes: [49, 65.41, 98, 130.81], melody: 440, filter: 570 },
  { notes: [43.65, 65.41, 87.31, 130.81], melody: 392, filter: 500 }
]);

export const AMBIENT_CHAPTER_SETTINGS = Object.freeze([
  { notes: [110, 164.81, 220, 329.63], filter: 720, pulse: 0.012, rate: 0.035, modulation: 0.006 },
  { notes: [98, 146.83, 196, 293.66], filter: 620, pulse: 0.016, rate: 0.045, modulation: 0.009 },
  { notes: [82.41, 123.47, 164.81, 246.94], filter: 540, pulse: 0.02, rate: 0.055, modulation: 0.012 },
  { notes: [65.41, 98, 130.81, 196], filter: 480, pulse: 0.024, rate: 0.065, modulation: 0.015 }
]);

export function getAmbientChapterIndex(levelIndex = 0) {
  const level = Math.floor(Number(levelIndex) || 0);
  return Math.max(0, Math.min(AMBIENT_CHAPTER_SETTINGS.length - 1, Math.floor(level / 5)));
}

export function getNextAmbientScoreIndex(index = 0) {
  const current = Number.isFinite(Number(index)) ? Math.floor(Number(index)) : 0;
  return ((current + 1) % AMBIENT_SCORE.length + AMBIENT_SCORE.length) % AMBIENT_SCORE.length;
}

export class SoundFX {
  constructor() {
    this.context = null;
    this.master = null;
    this.ambient = null;
    this.ambientSequenceIndex = 0;
    this.ambientSequenceTimer = null;
    this.muted = this.readMutedPreference();
    this.destroyed = false;
    this.chapterIndex = 0;
    this.lampVoice = null;
    this.lastStepAt = 0;
    this.focusGain = 1;
    this.masterVolume = 0.24;
    this.gameGain = 1;
    this.blurred = false;
    this.onVisibilityChange = () => this.refreshFocus();
    this.onWindowBlur = () => { this.blurred = true; this.refreshFocus(); };
    this.onWindowFocus = () => { this.blurred = false; this.refreshFocus(); };
    // Browsers create AudioContext in a suspended state until a user gesture.
    // Retry on real input and remove the listeners only after audio is running.
    this.unlockHandler = async () => {
      if (await this.unlock()) {
        window.removeEventListener("pointerdown", this.unlockHandler);
        window.removeEventListener("keydown", this.unlockHandler);
        window.removeEventListener("touchstart", this.unlockHandler);
      }
    };
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    window.addEventListener("blur", this.onWindowBlur);
    window.addEventListener("focus", this.onWindowFocus);
    window.addEventListener("pointerdown", this.unlockHandler, { passive: true });
    window.addEventListener("keydown", this.unlockHandler);
    window.addEventListener("touchstart", this.unlockHandler, { passive: true });
  }

  readMutedPreference() {
    try { return localStorage.getItem("loop_sound_muted") === "1"; }
    catch { return false; }
  }

  ensureContext() {
    if (this.destroyed) return null;
    if (this.context && this.context.state !== "closed") return this.context;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    this.context = new AudioContextClass();
    this.master = this.context.createGain();
    this.master.gain.value = 0.0001;
    this.master.connect(this.context.destination);
    this.applyMasterGain(0.08);
    return this.context;
  }

  async unlock() {
    const context = this.ensureContext();
    if (!context) return false;
    if (context.state === "suspended" || context.state === "interrupted") {
      try { await context.resume(); } catch { return false; }
    }
    if (context.state !== "running") return false;
    this.applyMasterGain(0.12);
    this.startAmbient();
    if (this.ambientSequenceTimer === null) this.scheduleAmbientScoreStep();
    return true;
  }

  applyMasterGain(timeConstant = 0.08) {
    if (!this.context || !this.master || this.context.state === "closed") return;
    const now = this.context.currentTime;
    const target = this.muted ? 0.0001 : this.masterVolume * this.focusGain;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(target, now, timeConstant);
  }

  setFocusGain(value) {
    this.gameGain = Math.max(0,Math.min(1,Number(value)||0));
    this.refreshFocus();
  }

  refreshFocus() {
    this.focusGain = this.blurred || document.hidden ? 0 : this.gameGain;
    this.applyMasterGain(0.12);
    if (!this.focusGain && this.lampVoice) this.stopLampFeedback();
    if (this.focusGain && ["interrupted","suspended"].includes(this.context?.state)) {
      window.addEventListener("pointerdown", this.unlockHandler, { passive: true });
      window.addEventListener("keydown", this.unlockHandler);
      window.addEventListener("touchstart", this.unlockHandler, { passive: true });
    }
  }

  setMuted(value) {
    this.muted = Boolean(value);
    try { localStorage.setItem("loop_sound_muted", this.muted ? "1" : "0"); } catch {}
    this.applyMasterGain(0.045);
    return this.muted;
  }

  toggleMute() { return this.setMuted(!this.muted); }
  isMuted() { return this.muted; }
  getVolume() { return this.muted ? 0 : this.masterVolume * this.focusGain; }

  getMasterVolume() { return this.masterVolume; }

  setMasterVolume(value) {
    this.masterVolume = Math.max(0.03, Math.min(0.4, Number(value) || 0.24));
    this.applyMasterGain(0.08);
    return this.masterVolume;
  }

  setLevelAtmosphere(levelIndex = 0) {
    this.chapterIndex = getAmbientChapterIndex(levelIndex);
    if (!this.context || this.context.state !== "running") return;
    this.startAmbient();
    if (!this.ambient) return;
    const now = this.context.currentTime;
    const settings = AMBIENT_CHAPTER_SETTINGS[this.chapterIndex];
    // The four sine oscillators feed this gain node directly. Keeping it at
    // 0.0001 (the old value) made the entire ambient score effectively silent.
    this.ambient.input.gain.setTargetAtTime(0.11, now, 2.8);
    this.ambient.oscillators.forEach((oscillator, index) => {
      oscillator.frequency.setTargetAtTime(settings.notes[index] ?? settings.notes[0] * 2, now, 1.8);
    });
    this.ambient.filter.frequency.setTargetAtTime(settings.filter, now, 2.2);
    this.ambient.lfo.frequency.setTargetAtTime(settings.rate, now, 1.6);
    this.ambient.lfoGain.gain.setTargetAtTime(settings.pulse, now, 1.8);
    this.ambient.pulseGain.gain.setTargetAtTime(settings.modulation, now, 1.5);
  }

  startAmbient() {
    const context = this.ensureContext();
    if (!context || context.state !== "running" || this.ambient) return;
    const input = context.createGain();
    const filter = context.createBiquadFilter();
    const output = context.createGain();
    const lfo = context.createOscillator();
    const lfoGain = context.createGain();
    const oscillators = [0, 1, 2, 3].map(() => context.createOscillator());
    const pulseOsc = context.createOscillator();
    const pulseGain = context.createGain();
    filter.type = "lowpass";
    filter.frequency.value = 390;
    filter.Q.value = 0.7;
    input.gain.value = 0.11;
    output.gain.value = 0.0001;
    oscillators.forEach((osc, index) => {
      osc.type = index === 3 ? "triangle" : "sine";
      osc.frequency.value = [55, 82.41, 110, 164.81][index];
      osc.connect(input);
      osc.start();
    });
    lfo.type = "sine";
    lfo.frequency.value = 0.035;
    lfoGain.gain.value = 34;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    pulseOsc.type = "sine";
    pulseOsc.frequency.value = 1.8;
    pulseGain.gain.value = 0.006;
    pulseOsc.connect(pulseGain);
    pulseGain.connect(input.gain);
    input.connect(filter);
    filter.connect(output);
    output.connect(this.master);
    lfo.start();
    pulseOsc.start();
    const now = context.currentTime;
    output.gain.setTargetAtTime(0.34, now, 3.2);
    this.ambient = { input, filter, output, lfo, lfoGain, oscillators, pulseOsc, pulseGain };
    this.setLevelAtmosphere(this.chapterIndex * 5);
    this.scheduleAmbientScoreStep();
  }

  scheduleAmbientScoreStep() {
    if (!this.ambient || !this.context || this.context.state !== "running") return;
    const step = AMBIENT_SCORE[this.ambientSequenceIndex];
    if (!step) return;
    const now = this.context.currentTime;
    this.ambient.oscillators.forEach((oscillator, index) => {
      oscillator.frequency.setTargetAtTime(step.notes[index], now, 3.8);
    });
    this.ambient.filter.frequency.setTargetAtTime(step.filter, now, 4.2);
    this.ambient.pulseGain.gain.setTargetAtTime(0.0035 + (this.ambientSequenceIndex % 4) * 0.0012, now, 3.6);
    this.ambient.lfo.frequency.setTargetAtTime(0.026 + (this.ambientSequenceIndex % 5) * 0.004, now, 3.8);
    if (this.ambientSequenceIndex % 2 === 0) {
      this.tone({
        frequency: step.melody,
        endFrequency: step.melody * 1.004,
        duration: 2.8,
        type: "sine",
        volume: 0.012,
        delay: 1.1
      });
    }
    this.ambientSequenceIndex = getNextAmbientScoreIndex(this.ambientSequenceIndex);
    const pause = 8800 + (this.ambientSequenceIndex % 3) * 1100;
    this.ambientSequenceTimer = setTimeout(() => {
      this.ambientSequenceTimer = null;
      this.scheduleAmbientScoreStep();
    }, pause);
  }

  stopAmbient() {
    if (this.ambientSequenceTimer !== null) {
      clearTimeout(this.ambientSequenceTimer);
      this.ambientSequenceTimer = null;
    }
    if (!this.ambient || !this.context || this.context.state === "closed") return;
    const nodes = this.ambient;
    this.ambient = null;
    const now = this.context.currentTime;
    nodes.output.gain.cancelScheduledValues(now);
    nodes.output.gain.setTargetAtTime(0.0001, now, 0.18);
    const oscillators = [...nodes.oscillators, nodes.lfo, nodes.pulseOsc];
    oscillators.forEach(osc => { try { osc.stop(now + 0.9); } catch {} });
    oscillators[0].onended = () => {
      for (const node of [...oscillators, nodes.input, nodes.filter, nodes.output, nodes.lfoGain, nodes.pulseGain]) {
        try { node.disconnect(); } catch {}
      }
    };
  }

  tone({ frequency = 440, endFrequency = frequency, duration = 0.12, type = "sine", volume = 0.12, delay = 0, detune = 0 } = {}) {
    const context = this.ensureContext();
    if (!context || context.state !== "running" || this.muted || this.focusGain < 0.5) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.detune.value = detune;
    oscillator.frequency.setValueAtTime(Math.max(1, frequency), start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + Math.max(0.025, duration));
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + Math.min(0.035, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.onended = () => {
      try { oscillator.disconnect(); } catch {}
      try { gain.disconnect(); } catch {}
    };
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  playJump() {
    this.tone({ frequency: 185, endFrequency: 620, duration: 0.22, type: "triangle", volume: 0.14 });
    this.tone({ frequency: 430, endFrequency: 850, duration: 0.16, type: "sine", volume: 0.045, delay: 0.025 });
  }

  playLand(fallSpeed = 300) {
    const impact = Math.max(0.35, Math.min(1, Number(fallSpeed) / 700));
    this.tone({ frequency: 105, endFrequency: 48, duration: 0.16, type: "sine", volume: 0.055 + impact * 0.11 });
    this.tone({ frequency: 240, endFrequency: 120, duration: 0.08, type: "triangle", volume: impact * 0.035 });
  }

  playRunStep(onBridge = false) {
    const now = this.context?.currentTime ?? 0;
    if (now - this.lastStepAt < (onBridge ? 0.24 : 0.31)) return;
    this.lastStepAt = now;
    if (onBridge) {
      this.tone({ frequency: 720, endFrequency: 430, duration: 0.095, type: "sine", volume: 0.035 });
      this.tone({ frequency: 1080, endFrequency: 760, duration: 0.07, type: "triangle", volume: 0.018, delay: 0.018 });
    } else {
      this.tone({ frequency: 92, endFrequency: 64, duration: 0.075, type: "sine", volume: 0.035 });
      this.tone({ frequency: 155, endFrequency: 110, duration: 0.045, type: "triangle", volume: 0.012, delay: 0.012 });
    }
  }

  beginLampFeedback() {
    const context = this.ensureContext();
    if (!context || context.state !== "running" || this.muted || this.lampVoice) return;
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 115;
    filter.type = "lowpass";
    filter.frequency.value = 520;
    filter.Q.value = 2.4;
    gain.gain.value = 0.0001;
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    oscillator.start();
    gain.gain.setTargetAtTime(0.035, context.currentTime, 0.08);
    this.lampVoice = { oscillator, filter, gain };
  }

  updateLampFeedback(coverage = 0) {
    if (!this.lampVoice || !this.context || this.context.state !== "running") return;
    const amount = Math.max(0, Math.min(1, Number(coverage) || 0));
    const now = this.context.currentTime;
    this.lampVoice.oscillator.frequency.setTargetAtTime(95 + amount * 260, now, 0.09);
    this.lampVoice.filter.frequency.setTargetAtTime(260 + amount * 2600, now, 0.1);
    this.lampVoice.gain.gain.setTargetAtTime(0.018 + amount * 0.055, now, 0.12);
  }

  stopLampFeedback() {
    if (!this.lampVoice || !this.context || this.context.state === "closed") return;
    const voice = this.lampVoice;
    this.lampVoice = null;
    const now = this.context.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0.0001, now, 0.045);
    try { voice.oscillator.stop(now + 0.28); } catch {}
    voice.oscillator.onended = () => {
      for (const node of [voice.oscillator, voice.filter, voice.gain]) {
        try { node.disconnect(); } catch {}
      }
    };
  }

  playBridge() {
    [392, 494, 587, 784].forEach((frequency, index) =>
      this.tone({ frequency, endFrequency: frequency * 1.42, duration: 0.48 + index * 0.035, type: "sine", volume: 0.045, delay: index * 0.045 })
    );
    this.tone({ frequency: 130, endFrequency: 260, duration: 0.36, type: "triangle", volume: 0.055 });
  }

  playBridgeLock() {
    this.tone({ frequency: 392, endFrequency: 784, duration: 0.2, type: "triangle", volume: 0.075 });
    this.tone({ frequency: 587, endFrequency: 1174, duration: 0.24, type: "sine", volume: 0.055, delay: 0.035 });
    this.tone({ frequency: 880, endFrequency: 1320, duration: 0.16, type: "sine", volume: 0.035, delay: 0.09 });
  }

  playBridgeFade() {
    this.tone({ frequency: 180, endFrequency: 48, duration: 0.42, type: "sine", volume: 0.09 });
  }

  playCrystal() {
    this.tone({ frequency: 520, endFrequency: 980, duration: 0.32, type: "sine", volume: 0.12 });
    this.tone({ frequency: 780, endFrequency: 1170, duration: 0.24, type: "sine", volume: 0.07, delay: 0.07 });
  }

  playTeleport() {
    [440, 554.37, 659.25, 880].forEach((frequency, index) =>
      this.tone({ frequency, endFrequency: frequency * 1.8, duration: 0.72, type: "sine", volume: 0.055, delay: index * 0.09 })
    );
    this.tone({ frequency: 110, endFrequency: 440, duration: 0.8, type: "triangle", volume: 0.045 });
  }

  playFinale() {
    // A warm, sustained major-leaning chord with a rising overtone shimmer.
    const chord = [130.81, 164.81, 196, 261.63, 329.63, 392];
    chord.forEach((frequency, index) => {
      this.tone({
        frequency,
        endFrequency: frequency * (index < 3 ? 1.015 : 1.035),
        duration: 3.6 + (index % 3) * 0.35,
        type: index === 0 ? "triangle" : "sine",
        volume: index === 0 ? 0.075 : 0.045 - index * 0.003,
        delay: index * 0.075
      });
    });
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      this.tone({
        frequency,
        endFrequency: frequency * 1.012,
        duration: 2.2,
        type: "sine",
        volume: 0.035,
        delay: 0.48 + index * 0.13
      });
    });
  }

  playDeath() {
    this.tone({ frequency: 180, endFrequency: 28, duration: 0.72, type: "sawtooth", volume: 0.095 });
    this.tone({ frequency: 72, endFrequency: 18, duration: 0.8, type: "sine", volume: 0.11, delay: 0.04 });
  }

  destroy() {
    if (this.destroyed) return;
    this.stopLampFeedback();
    this.stopAmbient();
    this.destroyed = true;
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    window.removeEventListener("blur", this.onWindowBlur);
    window.removeEventListener("focus", this.onWindowFocus);
    window.removeEventListener("pointerdown", this.unlockHandler);
    window.removeEventListener("keydown", this.unlockHandler);
    window.removeEventListener("touchstart", this.unlockHandler);
    if (this.context && this.context.state !== "closed") this.context.close().catch(() => {});
    this.context = null;
    this.master = null;
  }
}
