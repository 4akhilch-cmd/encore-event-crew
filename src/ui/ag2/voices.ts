/**
 * @module ui/ag2/voices
 * Web Speech API (`speechSynthesis`) voice queue for the three Encore agents.
 * Assigns distinct English voices (preferring en-IN, en-GB, en-US) and tuned
 * pitch/rate per agent, queues utterances so agents never talk over each other,
 * shortens messages to a crisp spoken subtitle, and degrades gracefully when
 * speech synthesis is unavailable.
 */
import type { AgentName } from '../../core/types';
import { mapCrewDisplayText } from '../constants';

/** localStorage key for the "Hear the crew" toggle. */
export const VOICE_STORAGE_KEY = 'encore:voices';

const MAX_SPEECH_CHARS = 140;
const PREFERRED_LANGS: readonly string[] = ['en-IN', 'en-GB', 'en-US'];

/** Pitch and rate profile for one agent. */
export interface VoiceProfile {
  readonly pitch: number;
  readonly rate: number;
}

/** Distinct vocal profiles for Mastermind, Workhorse, and Devil's Advocate. */
export const AGENT_VOICE_PROFILES: Readonly<Record<AgentName, VoiceProfile>> = {
  mastermind: { pitch: 1.0, rate: 1.0 },
  workhorse: { pitch: 1.05, rate: 1.15 },
  'devils-advocate': { pitch: 0.8, rate: 0.92 },
};

/** Minimal subset of `SpeechSynthesis` used by the queue (mockable in tests). */
export interface SynthLike {
  getVoices(): SpeechSynthesisVoice[];
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
}

/** Optional dependency overrides for unit testing. */
export interface VoiceDeps {
  readonly synth?: SynthLike | null;
  readonly createUtterance?: (text: string) => SpeechSynthesisUtterance;
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

/** Controller returned by `createCrewVoices`. */
export interface CrewVoicesHandle {
  isSupported(): boolean;
  isEnabled(): boolean;
  setEnabled(enabled: boolean): void;
  enqueue(agent: AgentName, message: string, onSpeaking?: (active: boolean) => void): void;
  stop(): void;
}

interface QueuedSpeech {
  readonly agent: AgentName;
  readonly text: string;
  readonly onSpeaking?: (active: boolean) => void;
}

interface QueueState {
  enabled: boolean;
  speaking: boolean;
  activeCallback?: (active: boolean) => void;
  readonly queue: QueuedSpeech[];
}

/**
 * Extracts a short spoken snippet (first sentence, capped at ~140 chars).
 * @param message Raw agent log message.
 * @returns Concise text suitable for speech synthesis.
 */
export function shortenForSpeech(message: string): string {
  const clean = message.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const sentenceMatch = /^(.+?[.!?])(?:\s|$)/.exec(clean);
  const first = sentenceMatch?.[1] ?? clean;
  if (first.length <= MAX_SPEECH_CHARS) return first;
  const sliced = first.slice(0, MAX_SPEECH_CHARS - 1).replace(/\s+\S*$/, '');
  return `${sliced || first.slice(0, MAX_SPEECH_CHARS - 1)}…`;
}

function findUnusedVoice(
  voices: readonly SpeechSynthesisVoice[],
  used: ReadonlySet<string>,
  matcher: (v: SpeechSynthesisVoice) => boolean,
): SpeechSynthesisVoice | null {
  return voices.find((v) => !used.has(v.name) && matcher(v)) ?? null;
}

/**
 * Picks up to three distinct voices for the crew, preferring en-IN, en-GB, en-US.
 * @param voices Available browser speech synthesis voices.
 * @returns Map from agent name to selected voice (or null if none available).
 */
export function pickAgentVoices(
  voices: readonly SpeechSynthesisVoice[],
): Readonly<Record<AgentName, SpeechSynthesisVoice | null>> {
  const used = new Set<string>();
  const pickOne = (preferredLang: string): SpeechSynthesisVoice | null => {
    const exact = findUnusedVoice(voices, used, (v) =>
      v.lang.toLowerCase().startsWith(preferredLang.toLowerCase()),
    );
    const english = exact ?? findUnusedVoice(voices, used, (v) => /^en/i.test(v.lang));
    const anyVoice = english ?? findUnusedVoice(voices, used, () => true);
    if (anyVoice) used.add(anyVoice.name);
    return anyVoice;
  };
  return {
    mastermind: pickOne(PREFERRED_LANGS[0] ?? 'en-IN'),
    workhorse: pickOne(PREFERRED_LANGS[1] ?? 'en-GB'),
    'devils-advocate': pickOne(PREFERRED_LANGS[2] ?? 'en-US'),
  };
}

function readStoredEnabled(storage: Pick<Storage, 'getItem'> | null | undefined): boolean {
  try {
    return storage?.getItem(VOICE_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

function writeStoredEnabled(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  enabled: boolean,
): void {
  try {
    storage?.setItem(VOICE_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Storage may be unavailable in private browsing.
  }
}

function resolveDefaultSynth(): SynthLike | null {
  if (typeof globalThis === 'undefined' || !('speechSynthesis' in globalThis)) return null;
  return globalThis.speechSynthesis;
}

function resolveDefaultUtteranceFactory(): ((text: string) => SpeechSynthesisUtterance) | null {
  if (typeof SpeechSynthesisUtterance === 'undefined') return null;
  return (text: string) => new SpeechSynthesisUtterance(text);
}

function finishActive(state: QueueState): void {
  state.activeCallback?.(false);
  state.activeCallback = undefined;
  state.speaking = false;
}

function pumpQueue(
  state: QueueState,
  synth: SynthLike | null,
  makeUtterance: ((text: string) => SpeechSynthesisUtterance) | null,
): void {
  if (!state.enabled || state.speaking || !synth || !makeUtterance) return;
  const next = state.queue.shift();
  if (!next) return;
  const utterance = makeUtterance(next.text);
  const chosen = pickAgentVoices(synth.getVoices())[next.agent];
  if (chosen) utterance.voice = chosen;
  const profile = AGENT_VOICE_PROFILES[next.agent];
  utterance.pitch = profile.pitch;
  utterance.rate = profile.rate;
  state.speaking = true;
  state.activeCallback = next.onSpeaking;
  next.onSpeaking?.(true);
  const onDone = (): void => {
    finishActive(state);
    pumpQueue(state, synth, makeUtterance);
  };
  utterance.onend = onDone;
  utterance.onerror = onDone;
  synth.speak(utterance);
}

/**
 * Creates a sequential speech queue for the three Encore agents.
 * @param deps Optional injectable synthesis/storage dependencies for tests.
 * @returns Controller with enable toggle, queue enqueue, and stop methods.
 */
export function createCrewVoices(deps: VoiceDeps = {}): CrewVoicesHandle {
  const synth = deps.synth === undefined ? resolveDefaultSynth() : deps.synth;
  const makeUtterance = deps.createUtterance ?? resolveDefaultUtteranceFactory();
  const storage =
    deps.storage === undefined
      ? typeof localStorage === 'undefined'
        ? null
        : localStorage
      : deps.storage;
  const state: QueueState = {
    enabled: readStoredEnabled(storage),
    speaking: false,
    queue: [],
  };
  const stop = (): void => {
    state.queue.length = 0;
    finishActive(state);
    synth?.cancel();
  };
  return {
    isSupported: () => Boolean(synth && makeUtterance),
    isEnabled: () => state.enabled,
    setEnabled(next: boolean) {
      state.enabled = next;
      writeStoredEnabled(storage, next);
      if (!next) stop();
    },
    enqueue(agent: AgentName, message: string, onSpeaking?: (active: boolean) => void) {
      if (!state.enabled || !synth || !makeUtterance) return;
      const text = shortenForSpeech(mapCrewDisplayText(message));
      if (!text) return;
      state.queue.push({ agent, text, onSpeaking });
      pumpQueue(state, synth, makeUtterance);
    },
    stop,
  };
}
