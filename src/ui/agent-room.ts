/**
 * @module ui/agent-room
 * Live Agent room panel: three agent status cards (Mastermind, Workhorse,
 * Devil's Advocate), a workstream progress line, and a chronological
 * `aria-live="polite"` event log with stamps and issue lists.
 */
import type { AgentEvent, AgentEventKind, AgentName, Workstream } from '../core/types';
import { clear, el } from './dom';

interface AgentMeta {
  readonly name: string;
  readonly monogram: string;
  readonly role: string;
  readonly cssKey: 'mastermind' | 'workhorse' | 'advocate';
}

const AGENT_META: Readonly<Record<AgentName, AgentMeta>> = {
  mastermind: {
    name: 'Mastermind',
    monogram: 'M',
    role: 'Breaks down & assigns',
    cssKey: 'mastermind',
  },
  workhorse: {
    name: 'Workhorse',
    monogram: 'W',
    role: 'Drafts & revises',
    cssKey: 'workhorse',
  },
  'devils-advocate': {
    name: "Devil's Advocate",
    monogram: 'D',
    role: 'Audits & sends back',
    cssKey: 'advocate',
  },
};

const WORKSTREAMS: readonly Workstream[] = ['schedule', 'budget', 'checklist'];

const WORKSTREAM_LABELS: Readonly<Record<Workstream, string>> = {
  schedule: 'Schedule',
  budget: 'Budget',
  checklist: 'Checklist',
};

interface AgentCardDom {
  readonly card: HTMLElement;
  readonly statusEl: HTMLElement;
}

interface RoomState {
  readonly workstreams: Record<Workstream, string>;
  rejections: number;
}

/** Controller returned by `createAgentRoom` for streaming events into the UI. */
export interface AgentRoomHandle {
  readonly section: HTMLElement;
  reset(): void;
  pushEvent(event: AgentEvent): void;
  finish(): void;
}

function buildAgentCard(agent: AgentName): AgentCardDom {
  const meta = AGENT_META[agent];
  const card = el('article', { className: `agent-card agent-card-${meta.cssKey}` });
  const top = el('div', { className: 'agent-card-top' });
  const avatar = el('span', {
    className: `agent-avatar agent-avatar-${meta.cssKey}`,
    text: meta.monogram,
    attrs: { 'aria-hidden': 'true' },
  });
  const titleWrap = el('div', { className: 'agent-card-title' });
  titleWrap.append(
    el('h3', { className: 'agent-name', text: meta.name }),
    el('p', { className: 'agent-role', text: meta.role }),
  );
  const pulse = el('span', {
    className: `agent-pulse agent-pulse-${meta.cssKey}`,
    attrs: { 'aria-hidden': 'true' },
  });
  top.append(avatar, titleWrap, pulse);
  const statusEl = el('p', { className: 'agent-status', text: 'Standing by' });
  card.append(top, statusEl);
  return { card, statusEl };
}

function buildStamp(kind: AgentEventKind): HTMLElement | null {
  if (kind === 'reject') {
    return el('span', { className: 'stamp stamp-reject', text: 'SENT BACK' });
  }
  if (kind === 'approve') {
    return el('span', { className: 'stamp stamp-approve', text: 'APPROVED' });
  }
  if (kind === 'repair') {
    return el('span', { className: 'stamp stamp-repair', text: 'REPAIRED BY RULES' });
  }
  if (kind === 'fallback') {
    return el('span', { className: 'stamp stamp-fallback', text: 'OFFLINE RULES' });
  }
  return null;
}

function buildLogEntry(event: AgentEvent): HTMLElement {
  const meta = AGENT_META[event.agent];
  const item = el('li', { className: `log-entry log-kind-${event.kind}` });
  const avatar = el('span', {
    className: `agent-avatar agent-avatar-sm agent-avatar-${meta.cssKey}`,
    text: meta.monogram,
    attrs: { 'aria-hidden': 'true' },
  });
  const body = el('div', { className: 'log-body' });
  const metaRow = el('div', { className: 'log-meta' });
  metaRow.append(el('span', { className: `log-agent log-agent-${meta.cssKey}`, text: meta.name }));
  if (event.workstream) {
    const label = event.round
      ? `${WORKSTREAM_LABELS[event.workstream]} · R${String(event.round)}`
      : WORKSTREAM_LABELS[event.workstream];
    metaRow.append(el('span', { className: 'chip', text: label }));
  }
  const stamp = buildStamp(event.kind);
  if (stamp) metaRow.append(stamp);
  body.append(metaRow, el('p', { className: 'log-message', text: event.message }));
  if (event.kind === 'reject' && event.issues && event.issues.length > 0) {
    const list = el('ul', { className: 'issue-list' });
    for (const issue of event.issues) {
      list.append(
        el('li', { className: `issue-item issue-${issue.severity}`, text: issue.message }),
      );
    }
    body.append(list);
  }
  item.append(avatar, body);
  return item;
}

function formatProgressLine(workstreams: Readonly<Record<Workstream, string>>): string {
  return WORKSTREAMS.map((ws) => `${WORKSTREAM_LABELS[ws]} ${workstreams[ws]}`).join(' · ');
}

function updateWorkstreamProgress(state: RoomState, event: AgentEvent): void {
  const ws = event.workstream;
  if (!ws) return;
  const roundSuffix = event.round ? ` round ${String(event.round)}` : '';
  if (event.kind === 'draft') state.workstreams[ws] = `↻ drafting${roundSuffix}`;
  if (event.kind === 'reject') state.workstreams[ws] = `✕ sent back${roundSuffix}`;
  if (event.kind === 'revise') state.workstreams[ws] = `↻${roundSuffix || ' revising'}`;
  if (event.kind === 'approve') state.workstreams[ws] = '✓';
  if (event.kind === 'repair') state.workstreams[ws] = '✓ repaired';
}

function setCardWorking(card: AgentCardDom, working: boolean, text: string): void {
  card.card.classList.toggle('is-working', working);
  card.statusEl.textContent = text;
}

function updateAgentCards(
  cards: Readonly<Record<AgentName, AgentCardDom>>,
  state: RoomState,
  event: AgentEvent,
): void {
  const wsLabel = event.workstream ? WORKSTREAM_LABELS[event.workstream].toLowerCase() : 'plan';
  const roundTxt = event.round ? ` (round ${String(event.round)})` : '';
  if (event.agent === 'mastermind') {
    const active = event.kind === 'start';
    const text = event.kind === 'done' ? 'Done' : active ? 'Thinking…' : 'Assigned 3 workstreams';
    setCardWorking(cards.mastermind, active, text);
    return;
  }
  if (event.agent === 'workhorse') {
    const verb = event.kind === 'revise' ? 'Revising' : 'Drafting';
    setCardWorking(cards.workhorse, true, `${verb} ${wsLabel}${roundTxt}…`);
    return;
  }
  if (event.kind === 'reject') {
    state.rejections += 1;
    const noun = state.rejections === 1 ? 'draft' : 'drafts';
    setCardWorking(cards['devils-advocate'], true, `Sent back ${String(state.rejections)} ${noun}`);
  } else if (event.kind === 'approve' || event.kind === 'repair') {
    setCardWorking(cards['devils-advocate'], true, `Checked ${wsLabel}${roundTxt}`);
  }
}

function buildRoomShell(): {
  readonly section: HTMLElement;
  readonly progress: HTMLElement;
  readonly cards: Record<AgentName, AgentCardDom>;
  readonly logList: HTMLOListElement;
} {
  const section = el('section', {
    className: 'panel agent-room is-hidden',
    attrs: { 'aria-labelledby': 'agent-room-heading' },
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
  section.append(header, cardsRow, logWrap);
  return { section, progress, cards, logList };
}

/** Creates the live Agent room section with three agent cards and an event log. */
export function createAgentRoom(): AgentRoomHandle {
  const { section, progress, cards, logList } = buildRoomShell();
  const state: RoomState = {
    workstreams: { schedule: '…', budget: '…', checklist: '…' },
    rejections: 0,
  };

  return {
    section,
    reset() {
      section.classList.remove('is-hidden');
      clear(logList);
      state.rejections = 0;
      state.workstreams.schedule = '…';
      state.workstreams.budget = '…';
      state.workstreams.checklist = '…';
      progress.textContent = formatProgressLine(state.workstreams);
      setCardWorking(cards.mastermind, true, 'Thinking…');
      setCardWorking(cards.workhorse, false, 'Waiting for brief…');
      setCardWorking(cards['devils-advocate'], false, 'Waiting for drafts…');
    },
    pushEvent(event: AgentEvent) {
      updateWorkstreamProgress(state, event);
      progress.textContent = formatProgressLine(state.workstreams);
      updateAgentCards(cards, state, event);
      logList.append(buildLogEntry(event));
    },
    finish() {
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
