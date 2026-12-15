/**
 * @module ui/ag1/tell-crew
 * "Tell the crew" (before a plan exists) and "Ask the crew" (after a plan exists):
 * one-sentence or voice input -> deterministic parser + optional Gemini assist
 * -> highlighted form fields, or deterministic what-if diff + spoken answer.
 */
import {
  parseBrief,
  type ParsedBriefFields,
  type ParsedBriefKey,
} from '../../core/ag1/parse-brief';
import { evaluateWhatIf } from '../../core/ag1/what-if';
import type { EventInput, FinalPlan } from '../../core/types';
import type { CrewChatResponse } from '../../lib/ag1/crew-chat-schemas';
import { clear, el } from '../dom';
import { todayIso } from '../format';
import { getActivePlan, subscribeActivePlan, triggerReplan } from './plan-store';
import {
  isSpeechRecognitionSupported,
  speakText,
  startVoiceSession,
  type SpeechRecognitionLike,
} from './speech';
import { buildHeardChips, buildWhatIfCard, type FilledChip } from './tell-crew-diff';

/** Callbacks provided by the event form so Tell the crew can populate & highlight fields. */
export interface TellCrewFormBridge {
  readonly applyParsedFields: (
    fields: ParsedBriefFields,
    origins: Partial<Record<ParsedBriefKey, 'parser' | 'ai'>>,
  ) => void;
}

const ALL_KEYS: readonly ParsedBriefKey[] = [
  'eventType',
  'eventDate',
  'budget',
  'guests',
  'city',
  'venue',
  'startTime',
];

async function postCrewChat(body: Record<string, unknown>): Promise<CrewChatResponse | null> {
  try {
    const res = await fetch('/api/crew-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as CrewChatResponse;
  } catch {
    return null;
  }
}

function createLangSelect(): HTMLSelectElement {
  const langSelect = el('select', {
    className: 'ag1-lang-select',
    id: 'ag1-voice-lang',
    attrs: { 'aria-label': 'Voice language' },
  });
  langSelect.append(
    el('option', { text: 'English (en-IN)', attrs: { value: 'en-IN' } }),
    el('option', { text: 'Hindi (hi-IN)', attrs: { value: 'hi-IN' } }),
  );
  return langSelect;
}

function buildVoiceControls(textarea: HTMLTextAreaElement): HTMLElement {
  const wrap = el('div', { className: 'ag1-voice-controls' });
  if (!isSpeechRecognitionSupported()) {
    wrap.append(el('span', { className: 'ag1-voice-hint', text: 'Voice works in Chrome/Edge' }));
    return wrap;
  }
  const langSelect = createLangSelect();
  const micBtn = el('button', {
    className: 'btn btn-secondary ag1-mic-btn',
    text: '🎤 Speak',
    attrs: { type: 'button', 'aria-pressed': 'false', 'aria-label': 'Dictate event brief' },
  });
  let session: SpeechRecognitionLike | null = null;
  const stopVoice = (): void => {
    session?.stop();
    session = null;
    micBtn.setAttribute('aria-pressed', 'false');
    micBtn.classList.remove('is-listening');
    micBtn.textContent = '🎤 Speak';
  };
  micBtn.addEventListener('click', () => {
    if (session) {
      stopVoice();
      return;
    }
    micBtn.setAttribute('aria-pressed', 'true');
    micBtn.classList.add('is-listening');
    micBtn.textContent = '● Listening…';
    session = startVoiceSession({
      lang: langSelect.value === 'hi-IN' ? 'hi-IN' : 'en-IN',
      onTranscript: (text) => {
        textarea.value = text;
      },
      onEnd: stopVoice,
    });
  });
  wrap.append(langSelect, micBtn);
  return wrap;
}

function mergeParsedAndAi(
  local: ReturnType<typeof parseBrief>,
  aiFields: ParsedBriefFields,
): {
  readonly merged: ParsedBriefFields;
  readonly origins: Partial<Record<ParsedBriefKey, 'parser' | 'ai'>>;
  readonly chips: readonly FilledChip[];
} {
  const merged: ParsedBriefFields = { ...aiFields, ...local.fields };
  const origins: Partial<Record<ParsedBriefKey, 'parser' | 'ai'>> = {};
  const chips: FilledChip[] = [];
  for (const key of ALL_KEYS) {
    if (local.fields[key] !== undefined) {
      origins[key] = 'parser';
      chips.push({ key, heard: local.heard[key] ?? String(local.fields[key]), origin: 'parser' });
    } else if (aiFields[key] !== undefined) {
      origins[key] = 'ai';
      chips.push({ key, heard: String(aiFields[key]), origin: 'ai' });
    }
  }
  return { merged, origins, chips };
}

async function runFillBrief(
  text: string,
  bridge: TellCrewFormBridge,
  output: HTMLElement,
): Promise<void> {
  const today = todayIso();
  const local = parseBrief(text, today);
  const missingCount = ALL_KEYS.filter((k) => local.fields[k] === undefined).length;
  let aiFields: ParsedBriefFields = {};
  if (missingCount > 0) {
    const res = await postCrewChat({
      mode: 'extract',
      text,
      today,
      alreadyParsed: local.fields,
    });
    if (res?.fields) aiFields = res.fields;
  }
  const { merged, origins, chips } = mergeParsedAndAi(local, aiFields);
  bridge.applyParsedFields(merged, origins);
  clear(output);
  if (chips.length === 0) {
    output.append(
      el('p', {
        className: 'ag1-crew-note',
        text: 'Could not spot event details yet — try adding guests, budget, or a date.',
      }),
    );
    return;
  }
  output.append(
    buildHeardChips(chips),
    el('p', {
      className: 'ag1-crew-note',
      text: 'Form filled! Review below and click Plan my event.',
    }),
  );
}

async function runAskCrew(
  plan: FinalPlan,
  question: string,
  output: HTMLElement,
  shouldSpeak: boolean,
): Promise<void> {
  const result = evaluateWhatIf(plan, question);
  let sentence = result.fallbackSentence;
  if (result.understood) {
    const facts = `${result.changeLabel}; guests ${String(result.guestsBefore)}->${String(result.guestsAfter)}; budget ${String(result.budgetBefore)}->${String(result.budgetAfter)}; alerts ${String(result.issuesAfter.length)}`;
    const res = await postCrewChat({
      mode: 'explain-whatif',
      question,
      facts,
      fallbackSentence: result.fallbackSentence,
    });
    if (res?.sentence) sentence = res.sentence;
  }
  clear(output);
  output.append(
    buildWhatIfCard(result, sentence, (next: EventInput) => {
      triggerReplan(next);
    }),
  );
  if (shouldSpeak) speakText(sentence);
}

function createSpeakToggle(): { readonly btn: HTMLButtonElement; readonly isOn: () => boolean } {
  const btn = el('button', {
    className: 'btn btn-secondary ag1-speak-toggle is-hidden',
    text: '🔊 Read aloud: On',
    attrs: { type: 'button', 'aria-pressed': 'true' },
  });
  let on = true;
  btn.addEventListener('click', () => {
    on = !on;
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? '🔊 Read aloud: On' : '🔇 Read aloud: Off';
  });
  return { btn, isOn: () => on };
}

function applyCrewBoxMode(
  plan: FinalPlan | null,
  heading: HTMLElement,
  actionBtn: HTMLButtonElement,
  textarea: HTMLTextAreaElement,
  speakBtn: HTMLButtonElement,
): void {
  heading.textContent = plan ? 'Ask the crew' : 'Tell the crew about your event';
  actionBtn.textContent = plan ? 'Ask the crew' : 'Fill the form';
  textarea.placeholder = plan
    ? 'Try: "what if 100 more guests?", "can we cut 1 lakh?", or "what if it rains?"'
    : 'e.g. "Mere bhai ki shaadi hai Hyderabad mein, 300 log, budget 8 lakh, 14 Feb ko, garden mein shaam 7 baje"';
  speakBtn.classList.toggle('is-hidden', plan === null);
}

const EXAMPLE_CHIPS: readonly string[] = [
  'Mere bhai ki shaadi, 300 log, 8 lakh, 14 Feb, Hyderabad garden',
  'Office party for 80 people on Friday, budget 1.5 lakh',
  'What if 50 more guests?',
  'What if it rains?',
];

function buildExampleChips(textarea: HTMLTextAreaElement): HTMLElement {
  const wrap = el('div', {
    className: 'ag1-example-chips',
    attrs: { 'aria-label': 'Example prompts' },
  });
  for (const text of EXAMPLE_CHIPS) {
    const chip = el('button', {
      className: 'ag1-example-chip',
      text,
      attrs: { type: 'button' },
    });
    chip.addEventListener('click', () => {
      textarea.value = text;
      textarea.focus();
    });
    wrap.append(chip);
  }
  return wrap;
}

/**
 * Creates the "Tell the crew" / "Ask the crew" box mounted above the event form.
 * @param bridge Form callbacks for populating and highlighting parsed fields.
 * @returns Container element to prepend inside the form section.
 */
export function createTellCrewBox(bridge: TellCrewFormBridge): HTMLElement {
  const box = el('div', { className: 'ag1-crew-box' });
  const heading = el('h3', { className: 'ag1-crew-heading', id: 'ag1-crew-heading' });
  const label = el('label', {
    className: 'sr-only',
    text: 'Describe your event in one sentence or ask a what-if question',
    attrs: { for: 'ag1-crew-input' },
  });
  const textarea = el('textarea', {
    className: 'field-control ag1-crew-textarea',
    id: 'ag1-crew-input',
    attrs: { rows: '2' },
  });
  const actionBtn = el('button', {
    className: 'btn btn-primary ag1-crew-go',
    attrs: { type: 'button' },
  });
  const speak = createSpeakToggle();
  const controls = el('div', { className: 'ag1-crew-controls' });
  controls.append(actionBtn, buildVoiceControls(textarea), speak.btn);
  const output = el('div', { className: 'ag1-crew-output', attrs: { 'aria-live': 'polite' } });

  applyCrewBoxMode(getActivePlan(), heading, actionBtn, textarea, speak.btn);
  subscribeActivePlan((plan) => {
    applyCrewBoxMode(plan, heading, actionBtn, textarea, speak.btn);
  });

  actionBtn.addEventListener('click', () => {
    const text = textarea.value.trim();
    if (!text) return;
    actionBtn.disabled = true;
    const active = getActivePlan();
    const task = active
      ? runAskCrew(active, text, output, speak.isOn())
      : runFillBrief(text, bridge, output);
    void task.finally(() => {
      actionBtn.disabled = false;
    });
  });

  box.append(heading, buildExampleChips(textarea), label, textarea, controls, output);
  return box;
}
