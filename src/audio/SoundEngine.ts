/**
 * Procedural Web Audio API casino sound synthesizer.
 * Zero external audio assets required; respects browser autoplay policies
 * and provides smooth mute/unmute control.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Active rolling ball synth nodes
  private rollSource: AudioBufferSourceNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private rollGain: GainNode | null = null;

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(value: boolean): void {
    this.muted = value;
    if (value) {
      this.stopBallRoll();
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      // Warm pink-ish noise for wood & felt acoustics
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.14) * 1.6));
      }
      this.noiseBuffer = buffer;
    }

    return this.ctx;
  }

  playChipPlace(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;

    // Clay/ceramic transient click
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2800 * jitter, now);
    filter.Q.setValueAtTime(3.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.24, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now, Math.random() * 1.2, 0.06);

    // Subtle ceramic resonance ping
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2150 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(1450 * jitter, now + 0.028);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.075, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.032);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  playChipRemove(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.Q.setValueAtTime(1.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now, Math.random() * 1.2, 0.07);
  }

  playClearFelt(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.16);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now, 0.2, 0.2);
  }

  startBallRoll(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    this.stopBallRoll();

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(860, now);
    filter.Q.setValueAtTime(2.6, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.22);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);

    this.rollSource = source;
    this.rollFilter = filter;
    this.rollGain = gain;
  }

  updateBallRoll(speedNormalized: number): void {
    if (!this.ctx || !this.rollFilter || !this.rollGain || this.muted) return;
    const clamped = Math.max(0, Math.min(1, speedNormalized));
    const now = this.ctx.currentTime;

    this.rollFilter.frequency.setTargetAtTime(280 + clamped * 680, now, 0.05);
    this.rollGain.gain.setTargetAtTime(clamped * 0.125, now, 0.06);
  }

  stopBallRoll(): void {
    if (this.rollGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        this.rollGain.gain.cancelScheduledValues(now);
        this.rollGain.gain.setTargetAtTime(0.0001, now, 0.04);
      } catch {
        // Ignore already disconnected node
      }
    }
    const src = this.rollSource;
    this.rollSource = null;
    this.rollFilter = null;
    this.rollGain = null;

    if (src) {
      setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // Already stopped
        }
      }, 120);
    }
  }

  playDeflectorHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Crisp brass/ivory impact click
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(3200, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.032);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playFretBounce(intensity: number = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqBase = 1600 + Math.random() * 550;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqBase, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.025);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.13 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.032);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  playPocketSettle(): void {
    this.stopBallRoll();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Definitive wooden pocket clack
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(780, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.055);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playWin(isBigWin: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Refined champagne-lounge major 9th chord arpeggio (C5, E5, G5, B5, D6)
    const notes = isBigWin
      ? [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98]
      : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const start = now + idx * (isBigWin ? 0.07 : 0.065);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const harmonic = ctx.createOscillator();
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.linearRampToValueAtTime(isBigWin ? 0.1 : 0.075, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + (isBigWin ? 0.85 : 0.55));

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.018, start);
      harmGain.gain.exponentialRampToValueAtTime(0.0004, start + 0.25);

      osc.connect(gain);
      harmonic.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + 0.9);
      harmonic.stop(start + 0.3);
    });
  }

  destroy(): void {
    this.stopBallRoll();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
