import { describe, expect, it, vi } from 'vitest';
import {
  AGENT_VOICE_PROFILES,
  createCrewVoices,
  pickAgentVoices,
  shortenForSpeech,
  VOICE_STORAGE_KEY,
  type SynthLike,
} from '../../src/ui/ag2/voices';

function fakeVoice(name: string, lang: string): SpeechSynthesisVoice {
  return {
    default: false,
    lang,
    localService: true,
    name,
    voiceURI: name,
  };
}

function createMockSynth(voices: SpeechSynthesisVoice[] = []) {
  const spoken: SpeechSynthesisUtterance[] = [];
  const cancel = vi.fn();
  const synth: SynthLike = {
    getVoices: () => voices,
    speak: (u) => {
      spoken.push(u);
    },
    cancel,
  };
  const createUtterance = (text: string): SpeechSynthesisUtterance =>
    ({
      text,
      pitch: 1,
      rate: 1,
      voice: null,
      onend: null,
      onerror: null,
    }) as unknown as SpeechSynthesisUtterance;
  return { synth, spoken, cancel, createUtterance };
}

describe('ui/ag2/voices', () => {
  it('shortens messages to the first sentence and caps at 140 chars', () => {
    expect(shortenForSpeech('First sentence. Second sentence ignored.')).toBe('First sentence.');
    const longMsg = `${'word '.repeat(40)}end`;
    const short = shortenForSpeech(longMsg);
    expect(short.length).toBeLessThanOrEqual(140);
    expect(short.endsWith('…')).toBe(true);
    expect(shortenForSpeech('   ')).toBe('');
  });

  it('picks three distinct voices preferring en-IN, en-GB, and en-US', () => {
    const voices = [
      fakeVoice('US Voice', 'en-US'),
      fakeVoice('IN Voice', 'en-IN'),
      fakeVoice('GB Voice', 'en-GB'),
    ];
    const picked = pickAgentVoices(voices);
    expect(picked.mastermind?.name).toBe('IN Voice');
    expect(picked.workhorse?.name).toBe('GB Voice');
    expect(picked['devils-advocate']?.name).toBe('US Voice');
  });

  it('queues utterances sequentially without overlapping and toggles speaking callback', () => {
    const { synth, spoken, cancel, createUtterance } = createMockSynth([
      fakeVoice('IN', 'en-IN'),
      fakeVoice('GB', 'en-GB'),
      fakeVoice('US', 'en-US'),
    ]);
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    const crew = createCrewVoices({ synth, createUtterance, storage });
    expect(crew.isSupported()).toBe(true);
    expect(crew.isEnabled()).toBe(false);

    // Off by default -> does not speak.
    crew.enqueue('mastermind', 'Hello.');
    expect(spoken).toHaveLength(0);

    // Enable -> persists and speaks sequentially.
    crew.setEnabled(true);
    expect(store.get(VOICE_STORAGE_KEY)).toBe('on');

    const states: string[] = [];
    crew.enqueue('workhorse', 'Drafting budget now. Extra detail.', (active) => {
      states.push(`w:${String(active)}`);
    });
    crew.enqueue('devils-advocate', 'Budget exceeds cap!', (active) => {
      states.push(`d:${String(active)}`);
    });

    expect(spoken).toHaveLength(1);
    expect(spoken[0]?.text).toBe('Drafting budget now.');
    expect(spoken[0]?.rate).toBe(AGENT_VOICE_PROFILES.workhorse.rate);
    expect(states).toEqual(['w:true']);

    // Finish first -> second starts automatically with Devil's Advocate pitch.
    spoken[0]?.onend?.(new Event('end') as SpeechSynthesisEvent);
    expect(spoken).toHaveLength(2);
    expect(spoken[1]?.pitch).toBe(AGENT_VOICE_PROFILES['devils-advocate'].pitch);
    expect(states).toEqual(['w:true', 'w:false', 'd:true']);

    // Toggle off -> cancels active speech and resets speaking highlight.
    crew.setEnabled(false);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(states).toEqual(['w:true', 'w:false', 'd:true', 'd:false']);
  });

  it('is a graceful no-op when speechSynthesis is missing or storage throws', () => {
    const brokenStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const crew = createCrewVoices({ synth: null, storage: brokenStorage });
    expect(crew.isSupported()).toBe(false);
    expect(crew.isEnabled()).toBe(false);
    crew.setEnabled(true);
    expect(() => {
      crew.enqueue('mastermind', 'Test');
      crew.stop();
    }).not.toThrow();

    // Default resolution in node environment without speechSynthesis
    const defaultCrew = createCrewVoices();
    expect(defaultCrew.isSupported()).toBe(false);
  });
});
