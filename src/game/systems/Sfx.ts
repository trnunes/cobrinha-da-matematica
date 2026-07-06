/**
 * Sfx — tiny synthesized sound effects via the Web Audio API. No audio files (in
 * keeping with the all-generated-assets approach): every sound is built from
 * oscillators/noise on the fly. The AudioContext is created lazily and resumed on
 * use, so the first sound (triggered by a tap/keypress) satisfies browser autoplay
 * rules. Fully degradable — if Web Audio is unavailable, every call is a no-op.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private failed = false;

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
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return this.ctx;
    } catch {
      this.failed = true;
      return null;
    }
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    from: number,
    to: number,
    start: number,
    dur: number,
    peak: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  /** "Pew" — a quick downward chirp when you fire a math-shot. */
  fire(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    this.tone(ctx, "triangle", 900, 180, ctx.currentTime, 0.15, 0.26);
  }

  /** Bright zap for the shrink ray. */
  ray(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(ctx, "sawtooth", 1700, 420, t, 0.09, 0.16);
    this.tone(ctx, "triangle", 900, 240, t + 0.015, 0.08, 0.08);
  }

  /** Impact — a filtered noise burst + low thump when a bolt connects. */
  hit(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = 0.18;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1400;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.34, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    noise.connect(lp).connect(gain).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + dur);
    this.tone(ctx, "sine", 170, 60, t, 0.15, 0.3);
  }

  /** Bright two-note "ding" when a correct answer earns you a shot. */
  earn(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(ctx, "sine", 660, 660, t, 0.12, 0.2);
    this.tone(ctx, "sine", 990, 990, t + 0.08, 0.14, 0.2);
  }

  close(): void {
    try {
      void this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.ctx = null;
  }
}
