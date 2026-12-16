/**
 * @module ui/agent-arguments
 * Live "argument" view for the Agent room: links each Devil's Advocate
 * send-back directly to the Workhorse revision or rules repair that fixed it
 * ("Round 1 -> Sent back: ... -> Round 2 -> Fixed: ...").
 */
import type { AgentEvent, Workstream } from '../core/types';
import { mapCrewDisplayText, WORKSTREAM_LABELS } from './constants';
import { clear, el } from './dom';

/** A linked Devil's Advocate rejection and its subsequent resolution. */
export interface ArgumentThread {
  readonly workstream: Workstream;
  readonly rejectRound: number;
  readonly rejectReason: string;
  readonly fixRound?: number;
  readonly fixKind?: 'revise' | 'repair';
  readonly fixMessage?: string;
}

/** Controller for the live Argument view inside the Agent room. */
export interface ArgumentViewHandle {
  readonly container: HTMLElement;
  reset(): void;
  pushEvent(event: AgentEvent): void;
}

/**
 * Pure helper that pairs `reject` events with their matching `revise` / `repair`
 * resolution per workstream.
 * @param events Chronological list of agent events.
 * @returns Ordered list of before/after argument threads.
 */
export function extractArgumentThreads(events: readonly AgentEvent[]): ArgumentThread[] {
  const threads: ArgumentThread[] = [];
  for (const ev of events) {
    if (!ev.workstream) continue;
    if (ev.kind === 'reject') {
      const firstIssue = ev.issues?.[0]?.message;
      threads.push({
        workstream: ev.workstream,
        rejectRound: ev.round ?? 1,
        rejectReason: firstIssue ?? ev.message,
      });
    } else if (ev.kind === 'revise' || ev.kind === 'repair') {
      resolveLatestThread(threads, ev.workstream, ev.kind, ev.round ?? 2, ev.message);
    }
  }
  return threads;
}

function resolveLatestThread(
  threads: ArgumentThread[],
  workstream: Workstream,
  fixKind: 'revise' | 'repair',
  fixRound: number,
  fixMessage: string,
): void {
  for (let i = threads.length - 1; i >= 0; i -= 1) {
    const current = threads[i];
    if (current?.workstream === workstream && !current.fixMessage) {
      threads[i] = { ...current, fixKind, fixRound, fixMessage };
      return;
    }
  }
}

/** Builds the right-hand resolution (or pending) step box of an argument card. */
function buildResolutionStep(thread: ArgumentThread): HTMLElement {
  const after = el('div', {
    className: thread.fixMessage ? 'arg-step arg-after' : 'arg-step arg-pending',
  });
  const afterLabel = thread.fixMessage
    ? thread.fixKind === 'repair'
      ? `Round ${String(thread.fixRound ?? thread.rejectRound)} · Repaired by rules`
      : `Round ${String(thread.fixRound ?? thread.rejectRound + 1)} · Fixed`
    : 'Revising…';
  after.append(
    el('span', { className: 'arg-step-label', text: afterLabel }),
    el('p', {
      className: 'arg-step-text',
      text: thread.fixMessage
        ? mapCrewDisplayText(thread.fixMessage)
        : 'Karigar is revising this workstream.',
    }),
  );
  return after;
}

/** Builds one before -> after argument thread card. */
function buildThreadCard(thread: ArgumentThread): HTMLElement {
  const item = el('li', { className: 'arg-card' });
  const header = el('div', { className: 'arg-header' });
  header.append(
    el('span', { className: 'chip', text: WORKSTREAM_LABELS[thread.workstream] }),
    el('span', {
      className: thread.fixMessage ? 'stamp stamp-approve' : 'stamp stamp-reject',
      text: thread.fixMessage ? 'RESOLVED' : 'IN REVISION',
    }),
  );
  const before = el('div', { className: 'arg-step arg-before' });
  before.append(
    el('span', {
      className: 'arg-step-label',
      text: `Round ${String(thread.rejectRound)} · Sent back`,
    }),
    el('p', { className: 'arg-step-text', text: mapCrewDisplayText(thread.rejectReason) }),
  );
  const arrow = el('span', { className: 'arg-arrow', text: '→', attrs: { 'aria-hidden': 'true' } });
  const flow = el('div', { className: 'arg-flow' });
  flow.append(before, arrow, buildResolutionStep(thread));
  item.append(header, flow);
  return item;
}

/**
 * Creates the live "Arguments & fixes" callout region for the Agent room.
 * Hidden until Devil's Advocate sends back at least one draft.
 * @returns Handle with `container`, `reset()`, and `pushEvent()`.
 */
export function createArgumentView(): ArgumentViewHandle {
  const container = el('div', { className: 'arg-panel is-hidden' });
  const heading = el('h3', {
    className: 'arg-heading',
    text: 'Live send-backs & fixes',
  });
  const list = el('ol', { className: 'arg-list' });
  container.append(heading, list);
  const events: AgentEvent[] = [];

  const render = (): void => {
    const threads = extractArgumentThreads(events);
    container.classList.toggle('is-hidden', threads.length === 0);
    clear(list);
    for (const thread of threads) {
      list.append(buildThreadCard(thread));
    }
  };

  return {
    container,
    reset() {
      events.length = 0;
      render();
    },
    pushEvent(event: AgentEvent) {
      events.push(event);
      if (event.kind === 'reject' || event.kind === 'revise' || event.kind === 'repair') {
        render();
      }
    },
  };
}
