/**
 * Zero-dependency Web Audio API synthesizer for arcade sound effects.
 * Safely unlocks AudioContext on first user interaction and respects mute preference.
 */
class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('neon-arcade-muted') === 'true';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    try {
      localStorage.setItem('neon-arcade-muted', String(next));
    } catch {
      // Ignore storage failures in restricted browsers
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playClick();
    }
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    slideTo?: number
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick(): void {
    this.tone(620, 0.055, 'triangle', 0.08, 0, 440);
  }

  public playDrop(row = 3): void {
    const base = 180 + (5 - row) * 25;
    this.tone(base + 140, 0.11, 'sine', 0.14, 0, base * 0.65);
    this.tone(95, 0.07, 'triangle', 0.1, 0.08, 60);
  }

  public playPlace(isP1 = true): void {
    this.tone(isP1 ? 520 : 415, 0.09, 'triangle', 0.11, 0, isP1 ? 660 : 510);
  }

  public playVanish(): void {
    this.tone(360, 0.16, 'sine', 0.08, 0, 140);
  }

  public playFlip(): void {
    this.tone(480, 0.06, 'sine', 0.08, 0, 720);
  }

  public playMatch(): void {
    this.tone(523.25, 0.1, 'triangle', 0.11, 0);
    this.tone(659.25, 0.12, 'triangle', 0.11, 0.07);
    this.tone(783.99, 0.18, 'triangle', 0.12, 0.14);
  }

  public playMismatch(): void {
    this.tone(240, 0.12, 'sawtooth', 0.06, 0, 180);
    this.tone(175, 0.16, 'sawtooth', 0.06, 0.09, 130);
  }

  public playCountdown(step = 3): void {
    const freq = step === 1 ? 660 : step === 2 ? 550 : 440;
    this.tone(freq, 0.12, 'square', 0.06, 0);
  }

  public playDrawSignal(): void {
    this.tone(880, 0.09, 'square', 0.11, 0);
    this.tone(1318.5, 0.22, 'triangle', 0.15, 0.05);
  }

  public playFalseStart(): void {
    this.tone(150, 0.18, 'sawtooth', 0.12, 0, 90);
    this.tone(120, 0.24, 'sawtooth', 0.11, 0.12, 70);
  }

  public playWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 0.16, 'triangle', 0.12, idx * 0.085);
    });
  }

  public playLose(): void {
    this.tone(392, 0.15, 'triangle', 0.1, 0);
    this.tone(329.63, 0.16, 'triangle', 0.1, 0.12);
    this.tone(261.63, 0.28, 'triangle', 0.11, 0.24);
  }

  public playDraw(): void {
    this.tone(440, 0.14, 'sine', 0.1, 0);
    this.tone(440, 0.18, 'sine', 0.1, 0.14);
  }
}

export const sound = new ArcadeSoundEngine();
