/**
 * @module ui/agent-room
 * Live Agent room panel: three agent status cards, `aria-busy` state while
 * running, live workstream progress line, linked argument view, and an
 * `aria-live="polite"` chronological activity log.
 */
import type { AgentEvent, AgentName } from '../core/types';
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

/** Controller returned by `createAgentRoom` for streaming events into the UI. */
export interface AgentRoomHandle {
  readonly section: HTMLElement;
  reset(): void;
  pushEvent(event: AgentEvent): void;
  finish(): void;
}

/** Builds the Agent room section shell containing header, cards, arguments, and log. */
function buildRoomShell(argumentContainer: HTMLElement): {
  readonly section: HTMLElement;
  readonly progress: HTMLElement;
  readonly cards: Record<AgentName, AgentCardDom>;
  readonly logList: HTMLOListElement;
} {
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
  const progress = el('p', { className: 'progress-line', attrs: { 'aria-live': 'polite' } });
  header.append(heading, progress);
  const cardsRow = el('div', { className: 'agent-cards' });
  const cards: Record<AgentName, AgentCardDom> = {
    mastermind: buildAgentCard('mastermind'),
    workhorse: buildAgentCard('workhorse'),
    'devils-advocate': buildAgentCard('devils-advocate'),
  };
  cardsRow.append(cards.mastermind.card, cards.workhorse.card, cards['devils-advocate'].card);
  const logWrap = el('div', {
    attrs: { role: 'log', 'aria-live': 'polite', 'aria-label': 'Agent activity log' },
  });
  const logList = el('ol', { className: 'agent-log' });
  logWrap.append(logList);
  section.append(header, cardsRow, argumentContainer, logWrap);
  return { section, progress, cards, logList };
}

/** Resets Agent room DOM and counters for a fresh crew run. */
function resetRoom(
  section: HTMLElement,
  progress: HTMLElement,
  cards: Readonly<Record<AgentName, AgentCardDom>>,
  logList: HTMLOListElement,
  state: RoomState,
): void {
  section.classList.remove('is-hidden');
  section.setAttribute('aria-busy', 'true');
  clear(logList);
  state.rejections = 0;
  state.workstreams.schedule = '…';
  state.workstreams.budget = '…';
  state.workstreams.checklist = '…';
  progress.textContent = formatProgressLine(state.workstreams);
  setCardWorking(cards.mastermind, true, 'Thinking…');
  setCardWorking(cards.workhorse, false, 'Waiting for brief…');
  setCardWorking(cards['devils-advocate'], false, 'Waiting for drafts…');
}

/**
 * Creates the live Agent room section with agent cards, argument view, and log.
 *
 * @returns Handle with `section`, `reset()`, `pushEvent()`, and `finish()`.
 */
export function createAgentRoom(): AgentRoomHandle {
  const argumentView = createArgumentView();
  const { section, progress, cards, logList } = buildRoomShell(argumentView.container);
  const state: RoomState = {
    workstreams: { schedule: '…', budget: '…', checklist: '…' },
    rejections: 0,
  };
  return {
    section,
    reset() {
      argumentView.reset();
      resetRoom(section, progress, cards, logList, state);
    },
    pushEvent(event: AgentEvent) {
      updateWorkstreamProgress(state, event);
      progress.textContent = formatProgressLine(state.workstreams);
      updateAgentCards(cards, state, event);
      argumentView.pushEvent(event);
      logList.append(buildLogEntry(event));
    },
    finish() {
      section.setAttribute('aria-busy', 'false');
      setCardWorking(cards.mastermind, false, 'Done');
      setCardWorking(cards.workhorse, false, 'Done');
      const daDone =
        state.rejections > 0
          ? `Done · sent back ${String(state.rejections)}`
          : 'Done · 0 rejections';
      setCardWorking(cards['devils-advocate'], false, daDone);
    },
  };
}
