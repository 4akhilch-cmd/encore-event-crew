/**
 * @module ui/agent-cards
 * Agent status card DOM builders and live state-transition helpers for the
 * Agent room panel.
 */
import type { AgentEvent, AgentName, Workstream } from '../core/types';
import { AGENT_META, WORKSTREAM_LABELS, WORKSTREAMS } from './constants';
import { el } from './dom';
import { buildAgentAvatar } from './icons';

/** DOM handles for one agent card in the Agent room. */
export interface AgentCardDom {
  readonly card: HTMLElement;
  readonly statusEl: HTMLElement;
}

/** Mutable workstream progress and rejection counter tracked during a crew run. */
export interface RoomState {
  readonly workstreams: Record<Workstream, string>;
  rejections: number;
}

/**
 * Builds one agent status card element for Mastermind, Workhorse, or Devil's Advocate.
 *
 * @param agent - Agent identifier whose metadata populates the card.
 * @returns DOM handles for the card container and status text element.
 */
export function buildAgentCard(agent: AgentName): AgentCardDom {
  const meta = AGENT_META[agent];
  const card = el('article', {
    className: `agent-card agent-card-${meta.cssKey}`,
    attrs: { 'aria-label': `${meta.name} · ${meta.subtitle}` },
  });
  const spotlight = el('span', {
    className: 'agent-seat-spotlight',
    attrs: { 'aria-hidden': 'true' },
  });
  const top = el('div', { className: 'agent-card-top' });
  const avatar = buildAgentAvatar(meta.cssKey, 24);
  const titleWrap = el('div', { className: 'agent-card-title' });
  titleWrap.append(
    el('h3', { className: 'agent-name', text: meta.name }),
    el('p', { className: 'agent-role', text: meta.subtitle }),
  );
  const pulse = el('span', {
    className: `agent-pulse agent-pulse-${meta.cssKey}`,
    attrs: { 'aria-hidden': 'true' },
  });
  top.append(avatar, titleWrap, pulse);
  const statusRow = el('div', { className: 'agent-status-row' });
  const statusEl = el('p', { className: 'agent-status', text: 'Standing by' });
  const dots = el('span', {
    className: 'agent-card-dots',
    attrs: { 'aria-hidden': 'true' },
  });
  dots.append(
    el('span', { className: 'typing-dot' }),
    el('span', { className: 'typing-dot' }),
    el('span', { className: 'typing-dot' }),
  );
  statusRow.append(statusEl, dots);
  card.append(spotlight, top, statusRow);
  return { card, statusEl };
}

/**
 * Formats the single-line workstream progress indicator shown in the room header.
 *
 * @param workstreams - Map from workstream key to its current status glyph/label.
 * @returns Dot-separated progress summary string.
 */
export function formatProgressLine(workstreams: Readonly<Record<Workstream, string>>): string {
  return WORKSTREAMS.map((ws) => `${WORKSTREAM_LABELS[ws]} ${workstreams[ws]}`).join(' · ');
}

/**
 * Updates `state.workstreams` to reflect the latest emitted {@link AgentEvent}.
 *
 * @param state - Mutable Agent room state.
 * @param event - Newly received crew event.
 */
export function updateWorkstreamProgress(state: RoomState, event: AgentEvent): void {
  const ws = event.workstream;
  if (!ws) return;
  const roundSuffix = event.round ? ` round ${String(event.round)}` : '';
  if (event.kind === 'draft') state.workstreams[ws] = `↻ drafting${roundSuffix}`;
  if (event.kind === 'reject') state.workstreams[ws] = `✕ sent back${roundSuffix}`;
  if (event.kind === 'revise') state.workstreams[ws] = `↻${roundSuffix || ' revising'}`;
  if (event.kind === 'approve') state.workstreams[ws] = '✓';
  if (event.kind === 'repair') state.workstreams[ws] = '✓ repaired';
}

/**
 * Sets an agent card's active indicator class and status line text.
 *
 * @param card - Target agent card DOM handles.
 * @param working - Whether the agent is currently active.
 * @param text - Status message displayed on the card.
 */
export function setCardWorking(card: AgentCardDom, working: boolean, text: string): void {
  card.card.classList.toggle('is-working', working);
  card.statusEl.textContent = text;
}

/**
 * Applies an incoming {@link AgentEvent} to the corresponding agent status card.
 *
 * @param cards - Map of all three agent card DOM handles.
 * @param state - Mutable Agent room state (updated when rejections arrive).
 * @param event - Newly received crew event.
 */
export function updateAgentCards(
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
