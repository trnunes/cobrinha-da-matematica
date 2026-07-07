/**
 * Speech — spoken words via the browser's Web Speech API (SpeechSynthesis).
 * Used by the letter-sounds mode and English mode. No audio files. Fully
 * degradable: if speech isn't available every call is a silent no-op.
 *
 * Voices load asynchronously, so we (re)pick voices on `voiceschanged`.
 */
export class Speech {
  private supported = typeof window !== "undefined" && "speechSynthesis" in window;
  private ptVoice: SpeechSynthesisVoice | null = null;
  private enVoice: SpeechSynthesisVoice | null = null;
  private unlocked = false;

  constructor() {
    if (!this.supported) return;
    this.pickVoices();
    try {
      window.speechSynthesis.addEventListener("voiceschanged", () => this.pickVoices());
    } catch {
      /* ignore */
    }
  }

  private pickVoices(): void {
    try {
      const voices = window.speechSynthesis.getVoices();
      this.ptVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith("pt-br")) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("pt")) ??
        null;
      this.enVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith("en-us")) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
        null;
    } catch {
      this.ptVoice = null;
      this.enVoice = null;
    }
  }

  /** Best-effort unlock for browsers that gate speech until user activation. */
  unlock(lang = "pt-BR"): void {
    if (!this.supported || this.unlocked) return;
    this.unlocked = true;
    try {
      const u = new SpeechSynthesisUtterance(".");
      u.lang = lang;
      u.volume = 0;
      const voice = lang.toLowerCase().startsWith("en") ? this.enVoice : this.ptVoice;
      if (voice) u.voice = voice;
      window.speechSynthesis.speak(u);
    } catch {
      /* ignore */
    }
  }

  /** Speak `text` in Portuguese, cancelling anything still playing. */
  say(text: string, rate = 0.95): void {
    this.sayWithVoice(text, "pt-BR", this.ptVoice, rate, 1.1);
  }

  /** Speak an English word/phrase with an English voice when available. */
  sayEnglish(text: string, rate = 0.86): void {
    this.sayWithVoice(text, "en-US", this.enVoice, rate, 1);
  }

  private sayWithVoice(
    text: string,
    lang: string,
    voice: SpeechSynthesisVoice | null,
    rate: number,
    pitch: number,
  ): void {
    if (!this.supported) return;
    try {
      this.unlocked = true;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = rate;
      u.pitch = pitch;
      if (voice) u.voice = voice;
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
