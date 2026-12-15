/**
 * @module ui/agent-room
 * Live Agent room panel: paper-trail progress bar, three agent status cards,
 * `aria-busy` state while running, linked argument view, speech-bubble log with
 * typing indicator, optional voice synthesis toggle, smart auto-scroll, and
 * concise screen-reader announcements.
 */
import type { AgentEvent, AgentName } from '../core/types';
import { createPaperTrail, type PaperTrailHandle } from './ag2/paper-trail';
import { createCrewVoices, type CrewVoicesHandle } from './ag2/voices';
import { createArgumentView } from './agent-arguments';
import {
  buildAgentCard,
  formatProgressLine,
  setCardWorking,
  updateAgentCards,
  updateWorkstreamProgress,
  type AgentCardDom,
  type RoomState,
} from './agent-cards';
import { buildLogEntry } from './agent-log';
import { clear, el } from './dom';

const SCROLL_STICKY_PX = 48;

const ANNOUNCED_KINDS = new Set<AgentEvent['kind']>([
  'start',
  'plan',
  'reject',
  'approve',
  'repair',
  'done',
]);

/** Controller returned by `createAgentRoom` for streaming events into the UI. */
export interface AgentRoomHandle {
  readonly section: HTMLElement;
  reset(): void;
  pushEvent(event: AgentEvent): void;
  finish(): void;
}

interface RoomShell {
  readonly section: HTMLElement;
  readonly progress: HTMLElement;
  readonly cards: Record<AgentName, AgentCardDom>;
  readonly logScroll: HTMLElement;
  readonly logList: HTMLOListElement;
  readonly typing: HTMLElement;
  readonly announcer: HTMLElement;
}

function buildVoiceToggle(voices: CrewVoicesHandle): HTMLButtonElement {
  const enabled = voices.isEnabled();
  const btn = el('button', {
    className: 'btn btn-secondary btn-compact voice-toggle',
    text: '🔊 Hear the crew',
    attrs: { type: 'button', 'aria-pressed': String(enabled) },
  });
  if (!voices.isSupported()) {
    btn.disabled = true;
    btn.setAttribute('title', 'Speech synthesis unavailable in this browser');
  }
  btn.addEventListener('click', () => {
    const next = !voices.isEnabled();
    voices.setEnabled(next);
    btn.setAttribute('aria-pressed', String(next));
  });
  return btn;
}

function buildTypingIndicator(): HTMLElement {
  const wrap = el('div', {
    className: 'typing-indicator is-hidden',
    attrs: { 'aria-hidden': 'true' },
  });
  wrap.append(
    el('span', { className: 'typing-label', text: 'Crew writing in the margins' }),
    el('span', { className: 'typing-dot' }),
    el('span', { className: 'typing-dot' }),
    el('span', { className: 'typing-dot' }),
  );
  return wrap;
}

function buildRoomShell(
  paperTrail: PaperTrailHandle,
  argumentContainer: HTMLElement,
  voices: CrewVoicesHandle,
): RoomShell {
  const section = el('section', {
    className: 'panel agent-room is-hidden',
    attrs: { 'aria-labelledby': 'agent-room-heading', 'aria-busy': 'false' },
  });
  const header = el('div', { className: 'room-header' });
  const heading = el('h2', {
    className: 'panel-heading',
    id: 'agent-room-heading',
    text: 'Agent room',
  });
  const headerActions = el('div', { className: 'room-header-actions' });
  const progress = el('p', { className: 'progress-line' });
  headerActions.append(progress, buildVoiceToggle(voices));
  header.append(heading, headerActions);
  const cardsRow = el('div', { className: 'agent-cards' });
  const cards: Record<AgentName, AgentCardDom> = {
    mastermind: buildAgentCard('mastermind'),
    workhorse: buildAgentCard('workhorse'),
    'devils-advocate': buildAgentCard('devils-advocate'),
  };
  cardsRow.append(cards.mastermind.card, cards.workhorse.card, cards['devils-advocate'].card);
  const logScroll = el('div', {
    className: 'agent-log-scroll',
    attrs: { role: 'log', 'aria-label': 'Agent activity log', tabindex: '0' },
  });
  const logList = el('ol', { className: 'agent-log' });
  const typing = buildTypingIndicator();
  const announcer = el('p', {
    className: 'sr-only',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  logScroll.append(logList, typing);
  section.append(header, paperTrail.element, cardsRow, argumentContainer, logScroll, announcer);
  return { section, progress, cards, logScroll, logList, typing, announcer };
}

function isNearBottom(node: HTMLElement): boolean {
  return node.scrollHeight - node.scrollTop - node.clientHeight <= SCROLL_STICKY_PX;
}

function resetRoom(shell: RoomShell, state: RoomState): void {
  shell.section.classList.remove('is-hidden');
  shell.section.setAttribute('aria-busy', 'true');
  shell.typing.classList.remove('is-hidden');
  clear(shell.logList);
  shell.announcer.textContent = 'Planning crew started.';
  state.rejections = 0;
  state.workstreams.schedule = '…';
  state.workstreams.budget = '…';
  state.workstreams.checklist = '…';
  shell.progress.textContent = formatProgressLine(state.workstreams);
  setCardWorking(shell.cards.mastermind, true, 'Thinking…');
  setCardWorking(shell.cards.workhorse, false, 'Waiting for brief…');
  setCardWorking(shell.cards['devils-advocate'], false, 'Waiting for drafts…');
}

function finishRoom(shell: RoomShell, state: RoomState): void {
  shell.section.setAttribute('aria-busy', 'false');
  shell.typing.classList.add('is-hidden');
  setCardWorking(shell.cards.mastermind, false, 'Done');
  setCardWorking(shell.cards.workhorse, false, 'Done');
  const daDone =
    state.rejections > 0 ? `Done · sent back ${String(state.rejections)}` : 'Done · 0 rejections';
  setCardWorking(shell.cards['devils-advocate'], false, daDone);
  shell.announcer.textContent = 'Event plan ready.';
}

/**
 * Creates the live Agent room section with paper trail, agent cards,
 * argument view, voice synthesis toggle, and speech-bubble log.
 *
 * @returns Handle with `section`, `reset()`, `pushEvent()`, and `finish()`.
 */
export function createAgentRoom(): AgentRoomHandle {
  const voices = createCrewVoices();
  const paperTrail = createPaperTrail();
  const argumentView = createArgumentView();
  const shell = buildRoomShell(paperTrail, argumentView.container, voices);
  const state: RoomState = {
    workstreams: { schedule: '…', budget: '…', checklist: '…' },
    rejections: 0,
  };
  return {
    section: shell.section,
    reset() {
      voices.stop();
      paperTrail.reset();
      argumentView.reset();
      resetRoom(shell, state);
    },
    pushEvent(event: AgentEvent) {
      const shouldFollow = isNearBottom(shell.logScroll);
      paperTrail.update(event);
      updateWorkstreamProgress(state, event);
      shell.progress.textContent = formatProgressLine(state.workstreams);
      updateAgentCards(shell.cards, state, event);
      argumentView.pushEvent(event);
      const entry = buildLogEntry(event);
      shell.logList.append(entry);
      voices.enqueue(event.agent, event.message, (active) => {
        entry.classList.toggle('is-speaking', active);
      });
      if (ANNOUNCED_KINDS.has(event.kind)) shell.announcer.textContent = event.message;
      if (shouldFollow) shell.logScroll.scrollTop = shell.logScroll.scrollHeight;
    },
    finish() {
      paperTrail.finish();
      finishRoom(shell, state);
    },
  };
}
