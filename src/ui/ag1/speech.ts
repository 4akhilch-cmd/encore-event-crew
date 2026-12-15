/**
 * @module ui/ag1/speech
 * Safe Web Speech API helpers for voice input (SpeechRecognition, en-IN/hi-IN)
 * and spoken answers (speechSynthesis, preferring an en-IN voice).
 */

/** Supported speech recognition languages. */
export type SpeechLang = 'en-IN' | 'hi-IN';

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  readonly results: {
    readonly length: number;
    readonly [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

/** Minimal typed surface for browser SpeechRecognition instances. */
export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

interface WindowWithSpeech extends Window {
  readonly SpeechRecognition?: SpeechCtor;
  readonly webkitSpeechRecognition?: SpeechCtor;
}

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

/**
 * Checks whether the current browser supports the Web Speech Recognition API.
 * @returns True when `SpeechRecognition` or `webkitSpeechRecognition` is present.
 */
export function isSpeechRecognitionSupported(): boolean {
  return getSpeechCtor() !== null;
}

/** Callbacks for a voice recognition session. */
export interface VoiceSessionCallbacks {
  readonly lang: SpeechLang;
  readonly onTranscript: (text: string, isFinal: boolean) => void;
  readonly onEnd: () => void;
}

/**
 * Starts a single speech-recognition session with live interim transcripts.
 * @param callbacks Language and transcript/end callbacks.
 * @returns Active recognition handle, or `null` if unsupported.
 */
export function startVoiceSession(callbacks: VoiceSessionCallbacks): SpeechRecognitionLike | null {
  const Ctor = getSpeechCtor();
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = callbacks.lang;
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = (event) => {
    const parts: string[] = [];
    let allFinal = true;
    for (const idx of Array.from({ length: event.results.length }, (_, i) => i)) {
      const res = event.results[idx];
      const alt = res?.[0];
      if (alt) parts.push(alt.transcript);
      if (res && !res.isFinal) allFinal = false;
    }
    callbacks.onTranscript(parts.join(' ').trim(), allFinal);
  };
  rec.onend = () => {
    callbacks.onEnd();
  };
  rec.onerror = () => {
    callbacks.onEnd();
  };
  rec.start();
  return rec;
}

/**
 * Speaks a short answer aloud via `speechSynthesis`, preferring an `en-IN` voice.
 * @param text Plain-text sentence to speak.
 */
export function speakText(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (typeof SpeechSynthesisUtterance === 'undefined') return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-IN';
  const voices = synth.getVoices();
  const indian = voices.find((v) => v.lang.toLowerCase().startsWith('en-in'));
  if (indian) utterance.voice = indian;
  synth.speak(utterance);
}
