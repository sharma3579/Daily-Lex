// Procedural Web Audio API sound synthesizer for DailyLex tactile feedback

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private musicEnabled: boolean = false;
  private musicTimerId: number | null = null;
  private musicMasterGain: GainNode | null = null;
  private musicStep: number = 0;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (enabled) {
      this.startAmbientLoop();
    } else {
      this.stopAmbientLoop();
    }
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  private getAudioContext(allowWhenSfxMuted: boolean = false): AudioContext | null {
    if ((!allowWhenSfxMuted && this.muted) || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private ensureContext(): AudioContext | null {
    return this.getAudioContext(false);
  }

  private playAmbientNote() {
    if (!this.musicEnabled) return;
    const ctx = this.getAudioContext(true);
    if (!ctx || ctx.state !== 'running') return;

    try {
      if (!this.musicMasterGain) {
        this.musicMasterGain = ctx.createGain();
        this.musicMasterGain.gain.setValueAtTime(0.025, ctx.currentTime);
        this.musicMasterGain.connect(ctx.destination);
      }

      // Soft pentatonic ambient progression (C4, E4, G4, B4, D5)
      const freqs = [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 392.0];
      const freq = freqs[this.musicStep % freqs.length];
      this.musicStep += 1;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(0.45, now + 0.45);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

      osc.connect(noteGain);
      noteGain.connect(this.musicMasterGain);
      osc.start(now);
      osc.stop(now + 2.5);
    } catch {
      // Ignore Web Audio scheduling errors
    }
  }

  private startAmbientLoop() {
    if (typeof window === 'undefined') return;
    const ctx = this.getAudioContext(true);
    if (ctx && this.musicMasterGain) {
      this.musicMasterGain.gain.setTargetAtTime(0.025, ctx.currentTime, 0.15);
    }
    if (this.musicTimerId !== null) return;
    this.playAmbientNote();
    this.musicTimerId = window.setInterval(() => {
      if (!this.musicEnabled) {
        this.stopAmbientLoop();
        return;
      }
      this.playAmbientNote();
    }, 1800);
  }

  private stopAmbientLoop() {
    if (typeof window !== 'undefined' && this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    if (this.ctx && this.musicMasterGain) {
      try {
        this.musicMasterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.1);
      } catch {
        // Ignore ramp error
      }
    }
  }

  playKeyTap() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const jitter = 0.96 + Math.random() * 0.08;
    osc.frequency.setValueAtTime(340 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(180 * jitter, now + 0.045);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playBackspace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.055);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playInvalid() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.setValueAtTime(130, now + 0.08);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playRevealStep(stepIndex: number, outcome: 'correct' | 'present' | 'absent') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const delay = stepIndex * 0.095;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const baseFreq = outcome === 'correct' ? 523.25 : outcome === 'present' ? 392.0 : 246.94;
    const pitchScale = 1 + stepIndex * 0.04;
    osc.type = outcome === 'absent' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq * pitchScale, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(outcome === 'absent' ? 0.035 : 0.065, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playHint() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [587.33, 880.0];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    });
  }

  playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  playDefeat() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [311.13, 277.18, 233.08];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    });
  }

  playAchievement() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [587.33, 739.99, 880.0];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }
}

export const soundEngine = new SoundEngine();
