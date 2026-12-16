/**
 * @module ui/agent-room
 * Compact Panchayat stage header + WhatsApp-style "Encore crew" group chat:
 * - Slim stage band (3 arched seats + 5-diya progress line + flying chit)
 * - Fixed-height group chat with consecutive-sender grouping, reply quotes,
 *   round/verdict system pills, active-agent typing bubble, and "Jump to latest"
 * - Compact collapsible send-backs & fixes bar right underneath
 */
import type { AgentEvent, AgentName, Workstream } from '../core/types';
import { startDemo } from './ag1/demo';
import { createRedPenArgumentView } from './ag2/argument-view';
import { createPaperTrail, stageForEvent, type PaperTrailHandle } from './ag2/paper-trail';
import { createCrewVoices, type CrewVoicesHandle } from './ag2/voices';
import { createWaitingBar, type WaitingBarHandle } from './ag2/waiting-bar';
import { buildUtsavIcon } from './ag3/icons';
import {
  buildAgentCard,
  formatProgressLine,
  setCardWorking,
  updateAgentCards,
  updateWorkstreamProgress,
  type AgentCardDom,
  type RoomState,
} from './agent-cards';
import { buildLogEntry, buildSystemPill } from './agent-log';
import { AGENT_META, mapCrewDisplayText } from './constants';
import { clear, el } from './dom';
import { buildRangoliMandala } from './festive';

const SCROLL_STICKY_PX = 48;
const CHIT_FLIGHT_MS = 620;
const MS_PER_SECOND = 1_000;
const SECONDS_PER_MIN = 60;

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

interface ChatState {
  startedAtMs: number;
  lastAgent: AgentName | null;
  highestRound: number;
  readonly lastRejectByWs: Partial<Record<Workstream, string>>;
}

interface RoomShell {
  readonly section: HTMLElement;
  readonly progress: HTMLElement;
  readonly chatTitle: HTMLElement;
  readonly cards: Record<AgentName, AgentCardDom>;
  readonly chit: HTMLElement;
  readonly logScroll: HTMLElement;
  readonly logList: HTMLOListElement;
  readonly jumpBtn: HTMLButtonElement;
  readonly typing: HTMLElement;
  readonly typingLabel: HTMLElement;
  readonly announcer: HTMLElement;
}

function resolveOccasionLabel(): string {
  if (typeof document === 'undefined') return 'Event';
  const raw =
    document.documentElement.dataset['occasion'] ??
    (document.getElementById('event-type') as HTMLSelectElement | null)?.value ??
    'event';
  const clean = raw.trim();
  return clean ? `${clean.charAt(0).toUpperCase()}${clean.slice(1)}` : 'Event';
}

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / MS_PER_SECOND));
  const mins = Math.floor(totalSec / SECONDS_PER_MIN);
  const secs = totalSec % SECONDS_PER_MIN;
  return `${String(mins)}:${String(secs).padStart(2, '0')}`;
}

function buildVoiceToggle(voices: CrewVoicesHandle): HTMLButtonElement {
  const enabled = voices.isEnabled();
  const btn = el('button', {
    className: 'btn btn-secondary btn-compact voice-toggle',
    attrs: { type: 'button', 'aria-pressed': String(enabled) },
  });
  btn.append(
    buildUtsavIcon('volume', 'utsav-icon utsav-icon-sm'),
    el('span', { text: 'Hear the crew' }),
  );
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

function buildTypingIndicator(): {
  readonly wrap: HTMLElement;
  readonly label: HTMLElement;
} {
  const wrap = el('div', {
    className: 'typing-indicator is-hidden',
    attrs: { 'aria-hidden': 'true' },
  });
  const label = el('span', {
    className: 'typing-label',
    text: `${AGENT_META.mastermind.name} is typing`,
  });
  wrap.append(
    label,
    el('span', { className: 'typing-dot' }),
    el('span', { className: 'typing-dot' }),
    el('span', { className: 'typing-dot' }),
  );
  return { wrap, label };
}

function buildPanchayatStage(paperTrailEl: HTMLElement): {
  readonly stage: HTMLElement;
  readonly cards: Record<AgentName, AgentCardDom>;
  readonly chit: HTMLElement;
} {
  const stage = el('div', { className: 'panchayat-stage' });
  const floor = el('div', { className: 'panchayat-floor', attrs: { 'aria-hidden': 'true' } });
  if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
    floor.append(buildRangoliMandala('panchayat-rangoli'));
  }
  const cardsRow = el('div', { className: 'agent-cards' });
  const cards: Record<AgentName, AgentCardDom> = {
    mastermind: buildAgentCard('mastermind'),
    workhorse: buildAgentCard('workhorse'),
    'devils-advocate': buildAgentCard('devils-advocate'),
  };
  cardsRow.append(cards.mastermind.card, cards.workhorse.card, cards['devils-advocate'].card);
  const chit = el('span', {
    className: 'flying-chit',
    text: 'SENT BACK',
    attrs: { 'aria-hidden': 'true' },
  });
  stage.append(floor, cardsRow, paperTrailEl, chit);
  return { stage, cards, chit };
}

function triggerFlyingChit(chit: HTMLElement): void {
  chit.classList.remove('is-flying');
  globalThis.setTimeout(() => {
    chit.classList.add('is-flying');
    globalThis.setTimeout(() => {
      chit.classList.remove('is-flying');
    }, CHIT_FLIGHT_MS);
  }, 16);
}

function buildRoomHeader(voices: CrewVoicesHandle): {
  readonly header: HTMLElement;
  readonly progress: HTMLElement;
} {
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
  return { header, progress };
}

function buildChatHeaderBar(): { readonly bar: HTMLElement; readonly chatTitle: HTMLElement } {
  const bar = el('div', { className: 'chat-header' });
  const chatTitle = el('span', { className: 'chat-header-title', text: 'Encore crew · Event' });
  const members = el('span', {
    className: 'chat-header-members',
    text: `${AGENT_META.mastermind.name}, ${AGENT_META.workhorse.name}, ${AGENT_META['devils-advocate'].name}`,
  });
  bar.append(chatTitle, members);
  return { bar, chatTitle };
}

function buildChatWindow(): {
  readonly windowEl: HTMLElement;
  readonly chatTitle: HTMLElement;
  readonly logScroll: HTMLElement;
  readonly logList: HTMLOListElement;
  readonly jumpBtn: HTMLButtonElement;
  readonly typing: HTMLElement;
  readonly typingLabel: HTMLElement;
} {
  const windowEl = el('div', { className: 'chat-window' });
  const { bar, chatTitle } = buildChatHeaderBar();
  const logScroll = el('div', {
    className: 'agent-log-scroll',
    attrs: {
      role: 'log',
      'aria-live': 'polite',
      'aria-label': 'Agent activity log',
      tabindex: '0',
    },
  });
  const logList = el('ol', { className: 'agent-log' });
  const { wrap: typing, label: typingLabel } = buildTypingIndicator();
  logScroll.append(logList, typing);
  const jumpBtn = el('button', {
    className: 'chat-jump-btn is-hidden',
    text: '↓ Jump to latest',
    attrs: { type: 'button' },
  });
  jumpBtn.addEventListener('click', () => {
    logScroll.scrollTop = logScroll.scrollHeight;
    jumpBtn.classList.add('is-hidden');
  });
  logScroll.addEventListener('scroll', () => {
    jumpBtn.classList.toggle('is-hidden', isNearBottom(logScroll));
  });
  windowEl.append(bar, logScroll, jumpBtn);
  return { windowEl, chatTitle, logScroll, logList, jumpBtn, typing, typingLabel };
}

function buildRoomShell(
  paperTrail: PaperTrailHandle,
  waitingBar: WaitingBarHandle,
  argumentContainer: HTMLElement,
  voices: CrewVoicesHandle,
): RoomShell {
  const section = el('section', {
    className: 'panel agent-room is-hidden',
    attrs: { 'aria-labelledby': 'agent-room-heading', 'aria-busy': 'false' },
  });
  const { header, progress } = buildRoomHeader(voices);
  const { stage, cards, chit } = buildPanchayatStage(paperTrail.element);
  const chat = buildChatWindow();
  const announcer = el('p', {
    className: 'sr-only',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  section.append(header, stage, chat.windowEl, argumentContainer, waitingBar.element, announcer);
  return {
    section,
    progress,
    chatTitle: chat.chatTitle,
    cards,
    chit,
    logScroll: chat.logScroll,
    logList: chat.logList,
    jumpBtn: chat.jumpBtn,
    typing: chat.typing,
    typingLabel: chat.typingLabel,
    announcer,
  };
}

function isNearBottom(node: HTMLElement): boolean {
  return node.scrollHeight - node.scrollTop - node.clientHeight <= SCROLL_STICKY_PX;
}

function resetRoom(shell: RoomShell, state: RoomState, chat: ChatState): void {
  shell.section.classList.remove('is-hidden');
  shell.section.setAttribute('aria-busy', 'true');
  shell.typing.classList.remove('is-hidden');
  shell.jumpBtn.classList.add('is-hidden');
  shell.chatTitle.textContent = `Encore crew · ${resolveOccasionLabel()}`;
  shell.typingLabel.textContent = `${AGENT_META.mastermind.name} is typing`;
  clear(shell.logList);
  shell.announcer.textContent = 'Planning crew started.';
  state.rejections = 0;
  state.workstreams.schedule = '…';
  state.workstreams.budget = '…';
  state.workstreams.checklist = '…';
  chat.startedAtMs = Date.now();
  chat.lastAgent = null;
  chat.highestRound = 1;
  delete chat.lastRejectByWs.schedule;
  delete chat.lastRejectByWs.budget;
  delete chat.lastRejectByWs.checklist;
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
    state.rejections > 0 ? `Done · sent back ${String(state.rejections)}` : 'Done · 0 send-backs';
  setCardWorking(shell.cards['devils-advocate'], false, daDone);
  const verdict =
    state.rejections > 0
      ? `Plan ready · ${String(state.rejections)} ${state.rejections === 1 ? 'send-back' : 'send-backs'} fixed`
      : 'Plan ready · every rule passes';
  shell.logList.append(buildSystemPill(verdict, true));
  shell.logScroll.scrollTop = shell.logScroll.scrollHeight;
  shell.announcer.textContent = 'Event plan ready.';
}

function appendChatMessage(shell: RoomShell, chat: ChatState, event: AgentEvent): HTMLElement {
  if (event.kind === 'reject') {
    triggerFlyingChit(shell.chit);
    if (event.workstream) {
      chat.lastRejectByWs[event.workstream] = event.issues?.[0]?.message ?? event.message;
    }
  }
  if (event.round && event.round > chat.highestRound) {
    chat.highestRound = event.round;
    chat.lastAgent = null;
    shell.logList.append(buildSystemPill(`Round ${String(event.round)}`));
  }
  const quotedObjection =
    event.workstream && (event.kind === 'revise' || event.kind === 'repair')
      ? chat.lastRejectByWs[event.workstream]
      : undefined;
  const entry = buildLogEntry(event, {
    grouped: chat.lastAgent === event.agent && event.kind !== 'reject',
    elapsedLabel: formatElapsed(Date.now() - chat.startedAtMs),
    quotedObjection,
  });
  chat.lastAgent = event.agent;
  shell.logList.append(entry);
  return entry;
}

function pushEventToRoom(
  shell: RoomShell,
  state: RoomState,
  chat: ChatState,
  event: AgentEvent,
  voices: CrewVoicesHandle,
): void {
  const shouldFollow = isNearBottom(shell.logScroll);
  updateWorkstreamProgress(state, event);
  shell.progress.textContent = formatProgressLine(state.workstreams);
  updateAgentCards(shell.cards, state, event);
  shell.typingLabel.textContent = `${AGENT_META[event.agent].name} is typing`;
  const entry = appendChatMessage(shell, chat, event);
  voices.enqueue(event.agent, event.message, (active) => {
    entry.classList.toggle('is-speaking', active);
  });
  if (ANNOUNCED_KINDS.has(event.kind)) {
    shell.announcer.textContent = mapCrewDisplayText(event.message);
  }
  if (shouldFollow) {
    shell.logScroll.scrollTop = shell.logScroll.scrollHeight;
    shell.jumpBtn.classList.add('is-hidden');
  } else {
    shell.jumpBtn.classList.remove('is-hidden');
  }
}

/**
 * Creates the live Agent room section with compact Panchayat stage, WhatsApp-style
 * group chat, collapsible send-backs summary, and voice synthesis toggle.
 *
 * @returns Handle with `section`, `reset()`, `pushEvent()`, and `finish()`.
 */
export function createAgentRoom(): AgentRoomHandle {
  const voices = createCrewVoices();
  const paperTrail = createPaperTrail();
  const waitingBar = createWaitingBar(() => {
    void startDemo();
  });
  const argumentView = createRedPenArgumentView();
  const shell = buildRoomShell(paperTrail, waitingBar, argumentView.container, voices);
  const state: RoomState = {
    workstreams: { schedule: '…', budget: '…', checklist: '…' },
    rejections: 0,
  };
  const chat: ChatState = {
    startedAtMs: Date.now(),
    lastAgent: null,
    highestRound: 1,
    lastRejectByWs: {},
  };
  return {
    section: shell.section,
    reset() {
      voices.stop();
      paperTrail.reset();
      waitingBar.start();
      argumentView.reset();
      resetRoom(shell, state, chat);
    },
    pushEvent(event: AgentEvent) {
      paperTrail.update(event);
      waitingBar.setStage(stageForEvent(event));
      argumentView.pushEvent(event);
      pushEventToRoom(shell, state, chat, event, voices);
    },
    finish() {
      paperTrail.finish();
      waitingBar.finish();
      finishRoom(shell, state);
    },
  };
}
