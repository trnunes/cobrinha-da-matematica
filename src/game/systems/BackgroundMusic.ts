/**
 * "Voltinhas no Jardim" — an original, lightweight chiptune loop synthesized
 * with Web Audio. No downloaded music or third-party license is required.
 */
export const MUSIC_TITLE = "Voltinhas no Jardim";
export const MUSIC_BPM = 108;

const MUSIC_ENABLED_KEY = "cobrinha-music-enabled";
export const MUSIC_MASTER_VOLUME = 0.32;
const LOOK_AHEAD_SECONDS = 0.3;
const SCHEDULER_INTERVAL_MS = 80;
const STEP_SECONDS = 60 / MUSIC_BPM / 2;

// Two gentle four-bar phrases in the C-major pentatonic scale.
const MELODY: Array<number | null> = [
  72, null, 76, null, 79, 76, 74, null,
  72, null, 74, 76, 79, null, 76, null,
  76, null, 79, null, 81, 79, 76, null,
  74, null, 76, 74, 72, null, null, null,
];
const BASS = [48, 55, 53, 55, 48, 55, 53, 48];

export function midiToFrequency(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

export class BackgroundMusic {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | null = null;
  private failed = false;
  private started = false;
  private paused = false;
  private enabled = this.loadEnabled();
  private step = 0;
  private nextNoteAt = 0;

  private readonly unlock = (): void => {
    void this.ctx?.resume();
    this.removeUnlockListeners();
  };

  isEnabled(): boolean {
    return this.enabled;
  }

  label(): string {
    return this.enabled ? "Música: ligada  ♫" : "Música: desligada";
  }

  start(): void {
    this.started = true;
    if (this.enabled && !this.paused) this.beginScheduler();
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    this.saveEnabled();
    if (this.enabled && this.started && !this.paused) {
      this.beginScheduler();
    } else {
      this.stopScheduler();
      this.fadeTo(0.0001, 0.08);
    }
    return this.enabled;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.stopScheduler();
      this.fadeTo(0.0001, 0.12);
    } else if (this.enabled && this.started) {
      this.beginScheduler();
    }
  }

  close(): void {
    this.started = false;
    this.stopScheduler();
    this.removeUnlockListeners();
    try {
      void this.ctx?.close();
    } catch {
      /* Audio is optional. */
    }
    this.ctx = null;
    this.master = null;
  }

  private beginScheduler(): void {
    if (this.timer !== null) return;
    const ctx = this.ensure();
    if (!ctx) return;
    this.step = 0;
    this.nextNoteAt = ctx.currentTime + 0.06;
    this.fadeTo(MUSIC_MASTER_VOLUME, 0.18);
    this.scheduleAhead();
    this.timer = window.setInterval(() => this.scheduleAhead(), SCHEDULER_INTERVAL_MS);
  }

  private stopScheduler(): void {
    if (this.timer === null) return;
    window.clearInterval(this.timer);
    this.timer = null;
  }

  private scheduleAhead(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.paused || !this.enabled) return;
    if (this.nextNoteAt < ctx.currentTime - STEP_SECONDS) {
      this.nextNoteAt = ctx.currentTime + 0.05;
    }
    while (this.nextNoteAt < ctx.currentTime + LOOK_AHEAD_SECONDS) {
      this.scheduleStep(ctx, this.step, this.nextNoteAt);
      this.step = (this.step + 1) % MELODY.length;
      this.nextNoteAt += STEP_SECONDS;
    }
  }

  private scheduleStep(ctx: AudioContext, step: number, at: number): void {
    const melody = MELODY[step];
    if (melody !== null) {
      this.pluck(ctx, "triangle", midiToFrequency(melody), at, STEP_SECONDS * 0.72, 0.13);
    }
    if (step % 4 === 0) {
      const bass = BASS[Math.floor(step / 4) % BASS.length];
      this.pluck(ctx, "sine", midiToFrequency(bass), at, STEP_SECONDS * 3.2, 0.08);
    }
    if (step % 8 === 6) {
      this.pluck(ctx, "sine", midiToFrequency(melody ?? 84), at, STEP_SECONDS * 0.45, 0.035);
    }
  }

  private pluck(
    ctx: AudioContext,
    type: OscillatorType,
    frequency: number,
    at: number,
    duration: number,
    peak: number,
  ): void {
    if (!this.master) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.02);
  }

  private ensure(): AudioContext | null {
    if (this.failed) return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) {
          this.failed = true;
          return null;
        }
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.0001;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
        this.addUnlockListeners();
      }
      return this.ctx;
    } catch {
      this.failed = true;
      return null;
    }
  }

  private fadeTo(value: number, seconds: number): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(value, now, Math.max(0.01, seconds / 3));
  }

  private addUnlockListeners(): void {
    window.addEventListener("pointerdown", this.unlock, { once: true });
    window.addEventListener("keydown", this.unlock, { once: true });
  }

  private removeUnlockListeners(): void {
    if (typeof window === "undefined") return;
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
  }

  private loadEnabled(): boolean {
    try {
      return localStorage.getItem(MUSIC_ENABLED_KEY) !== "0";
    } catch {
      return true;
    }
  }

  private saveEnabled(): void {
    try {
      localStorage.setItem(MUSIC_ENABLED_KEY, this.enabled ? "1" : "0");
    } catch {
      /* Playback still works when storage is blocked. */
    }
  }
}
