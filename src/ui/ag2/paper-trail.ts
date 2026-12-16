/**
 * @module ui/ag2/paper-trail
 * Five-step "paper trail" progress bar (`Brief -> Plan -> Drafts -> Review -> Final`)
 * and per-workstream round counters for the Agent room header.
 */
import type { AgentEvent, Workstream } from '../../core/types';
import { WORKSTREAM_LABELS, WORKSTREAMS } from '../constants';
import { buildUtsavIcon } from '../ag3/icons';
import { clear, el } from '../dom';

/** Ordered stages of the crew's paper trail. */
export const TRAIL_STAGES = ['Brief', 'Plan', 'Drafts', 'Review', 'Final'] as const;

/** Numeric index of the active paper trail stage (0..4). */
export type TrailStageIndex = 0 | 1 | 2 | 3 | 4;

/** Maps an incoming agent event to its paper-trail stage index. */
export function stageForEvent(event: AgentEvent): TrailStageIndex {
  if (event.kind === 'start') return 0;
  if (event.kind === 'plan') return 1;
  if (event.kind === 'draft' || event.kind === 'revise') return 2;
  if (event.kind === 'reject' || event.kind === 'approve' || event.kind === 'repair') return 3;
  if (event.kind === 'done') return 4;
  return 2;
}

/** Controller for the paper trail and round-counter bar. */
export interface PaperTrailHandle {
  readonly element: HTMLElement;
  reset(): void;
  update(event: AgentEvent): void;
  finish(): void;
}

interface StepNode {
  readonly li: HTMLElement;
  readonly dot: HTMLElement;
}

function buildStepsList(): { readonly list: HTMLOListElement; readonly items: StepNode[] } {
  const list = el('ol', {
    className: 'paper-trail-steps',
    attrs: { 'aria-label': 'Planning progress' },
  });
  const items = TRAIL_STAGES.map((label, idx) => {
    const li = el('li', { className: 'paper-trail-step' });
    const dot = el('span', {
      className: 'paper-trail-dot',
      text: String(idx + 1),
      attrs: { 'aria-hidden': 'true' },
    });
    li.append(dot, el('span', { className: 'paper-trail-label', text: label }));
    list.append(li);
    return { li, dot };
  });
  return { list, items };
}

function buildRoundBadges(): {
  readonly row: HTMLElement;
  readonly badges: Record<Workstream, HTMLElement>;
} {
  const row = el('div', {
    className: 'paper-trail-rounds',
    attrs: { 'aria-label': 'Workstream rounds' },
  });
  const badges: Record<Workstream, HTMLElement> = {
    schedule: el('span', { className: 'round-badge', text: `${WORKSTREAM_LABELS.schedule} · R1` }),
    budget: el('span', { className: 'round-badge', text: `${WORKSTREAM_LABELS.budget} · R1` }),
    checklist: el('span', {
      className: 'round-badge',
      text: `${WORKSTREAM_LABELS.checklist} · R1`,
    }),
  };
  for (const ws of WORKSTREAMS) row.append(badges[ws]);
  return { row, badges };
}

function applyStageToSteps(items: readonly StepNode[], stage: TrailStageIndex): void {
  items.forEach(({ li, dot }, i) => {
    const done = i < stage;
    const active = i === stage;
    li.classList.toggle('is-done', done);
    li.classList.toggle('is-active', active);
    if (active) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
    clear(dot);
    if (done && typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
      dot.append(buildUtsavIcon('check', 'utsav-icon utsav-icon-xs'));
    } else {
      dot.textContent = done ? '✓' : String(i + 1);
    }
  });
}

function updateRoundBadge(badges: Readonly<Record<Workstream, HTMLElement>>, ev: AgentEvent): void {
  if (!ev.workstream) return;
  const badge = badges[ev.workstream];
  badge.textContent = `${WORKSTREAM_LABELS[ev.workstream]} · R${String(ev.round ?? 1)}`;
  badge.classList.toggle('is-rejected', ev.kind === 'reject');
  badge.classList.toggle('is-approved', ev.kind === 'approve');
  badge.classList.toggle('is-repaired', ev.kind === 'repair');
}

/** Builds the 5-step paper trail bar with per-workstream round badges. */
export function createPaperTrail(): PaperTrailHandle {
  const element = el('div', { className: 'paper-trail' });
  const { list, items } = buildStepsList();
  const { row, badges } = buildRoundBadges();
  element.append(list, row);
  let currentStage: TrailStageIndex = 0;
  applyStageToSteps(items, 0);

  return {
    element,
    reset() {
      currentStage = 0;
      applyStageToSteps(items, 0);
      for (const ws of WORKSTREAMS) {
        badges[ws].textContent = `${WORKSTREAM_LABELS[ws]} · R1`;
        badges[ws].className = 'round-badge';
      }
    },
    update(event: AgentEvent) {
      const next = stageForEvent(event);
      if (next >= currentStage) {
        currentStage = next;
        applyStageToSteps(items, next);
      }
      updateRoundBadge(badges, event);
    },
    finish() {
      currentStage = 4;
      applyStageToSteps(items, 4);
    },
  };
}
