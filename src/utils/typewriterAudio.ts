class TypewriterAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = Math.floor(this.ctx.sampleRate * 0.045);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.24));
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  public playKeystroke(kind: 'char' | 'enter' | 'space' | 'backspace', volume: number): void {
    const clampedVol = Math.max(0, Math.min(1, volume));
    if (clampedVol <= 0.005) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.connect(ctx.destination);

    if (kind === 'enter') {
      // Deep carriage-return mechanical thock + subtle brass ping
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.065);
      oscGain.gain.setValueAtTime(0.32 * clampedVol, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(oscGain);
      oscGain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.08);

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 1.4;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.24 * clampedVol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(masterGain);
      noise.start(now);
      return;
    }

    if (kind === 'backspace') {
      // Crisp short damped correction tap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.028);
      gain.gain.setValueAtTime(0.18 * clampedVol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.035);
      return;
    }

    // Standard key or Space bar
    const pitchJitter = 0.92 + Math.random() * 0.16;
    const baseFreq = kind === 'space' ? 120 : 210 * pitchJitter;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.022);
    oscGain.gain.setValueAtTime((kind === 'space' ? 0.19 : 0.14) * clampedVol, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(oscGain);
    oscGain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.028);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = kind === 'space' ? 1100 : 2400 * pitchJitter;
    filter.Q.value = 1.8;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime((kind === 'space' ? 0.16 : 0.2) * clampedVol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(masterGain);
    noise.start(now);
  }
}

export const typewriterAudio = new TypewriterAudioEngine();
