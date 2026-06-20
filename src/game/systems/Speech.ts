/**
 * Speech — spoken Portuguese via the browser's Web Speech API (SpeechSynthesis).
 * Used by the letter-sounds mode to say words and letters out loud for a
 * pre-reader. No audio files. Fully degradable: if speech isn't available every
 * call is a silent no-op.
 *
 * Voices load asynchronously, so we (re)pick a pt-BR voice on `voiceschanged`.
 */
export class Speech {
  private supported = typeof window !== "undefined" && "speechSynthesis" in window;
  private voice: SpeechSynthesisVoice | null = null;

  constructor() {
    if (!this.supported) return;
    this.pickVoice();
    try {
      window.speechSynthesis.addEventListener("voiceschanged", () => this.pickVoice());
    } catch {
      /* ignore */
    }
  }

  private pickVoice(): void {
    try {
      const voices = window.speechSynthesis.getVoices();
      this.voice =
        voices.find((v) => v.lang.toLowerCase().startsWith("pt-br")) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("pt")) ??
        null;
    } catch {
      this.voice = null;
    }
  }

  /** Speak `text` in Portuguese, cancelling anything still playing. */
  say(text: string, rate = 0.95): void {
    if (!this.supported) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "pt-BR";
      u.rate = rate;
      u.pitch = 1.1; // a touch brighter for kids
      if (this.voice) u.voice = this.voice;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      /* ignore */
    }
  }

  stop(): void {
    if (!this.supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
}
