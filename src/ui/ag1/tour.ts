/**
 * @module ui/ag1/tour
 * 6-step keyboard-accessible coach-mark tour (Plan cockpit -> Judge view ->
 * Solo vs Trio -> Weather odds -> Budget risk -> Event day), skipping missing
 * targets, trapping focus, announcing steps via aria-live, and persisting
 * dismissal in localStorage.
 */
import { clear, el } from '../dom';

/** One step in the guided coach-mark tour. */
export interface TourStep {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly selector: string;
  readonly tabKey?: string;
}

const TOUR_STORAGE_KEY = 'encore:tour:dismissed';

/** Ordered 6-step tour definition (each copy under 14 words). */
export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'cockpit',
    title: 'Plan cockpit',
    body: 'See your event health, readiness, and key numbers at a glance.',
    selector: '#results-cockpit',
  },
  {
    id: 'judge',
    title: 'Judge view',
    body: 'Audit every red-pen objection and see how rules fixed the first draft.',
    selector: '#tab-judge',
    tabKey: 'judge',
  },
  {
    id: 'solo',
    title: 'Solo vs Trio',
    body: 'Pit a single AI against three arguing agents on the same rules.',
    selector: '#tab-solo',
    tabKey: 'solo',
  },
  {
    id: 'weather',
    title: 'Weather odds',
    body: 'Check historical rain and heat risk for your city and month.',
    selector: '#tab-climate, #tab-weather',
    tabKey: 'climate',
  },
  {
    id: 'budget-risk',
    title: 'Budget risk',
    body: 'Simulate 1,000 cost runs to spot your riskiest budget categories.',
    selector: '#tab-budget-risk',
    tabKey: 'budget-risk',
  },
  {
    id: 'event-day',
    title: 'Event day',
    body: 'Run live checklists, safety drills, and guest passes on event day.',
    selector: '#tab-event-day, #tab-live',
    tabKey: 'event-day',
  },
];

/** Returns true when the user has previously dismissed the tour. */
export function isTourDismissed(): boolean {
  try {
    return localStorage.getItem(TOUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markTourDismissed(): void {
  try {
    localStorage.setItem(TOUR_STORAGE_KEY, '1');
  } catch {
    // storage unavailable
  }
}

function resolveAvailableSteps(): readonly TourStep[] {
  const steps = TOUR_STEPS.filter((step) => {
    if (step.id === 'cockpit') return document.querySelector(step.selector) !== null;
    return true;
  });
  return steps;
}

function clearHighlights(): void {
  document.querySelectorAll('.ag1-tour-highlight').forEach((node) => {
    node.classList.remove('ag1-tour-highlight');
  });
}

function activateStepTarget(step: TourStep): void {
  clearHighlights();
  if (step.tabKey) {
    const tabBtn = document.querySelector<HTMLElement>(`#tab-${step.tabKey}`);
    tabBtn?.click();
  }
  const target = document.querySelector<HTMLElement>(step.selector);
  target?.classList.add('ag1-tour-highlight');
}

function trapFocusKeydown(ev: KeyboardEvent, popover: HTMLElement): void {
  if (ev.key !== 'Tab') return;
  const focusables = [...popover.querySelectorAll<HTMLElement>('button:not([disabled])')];
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (!first || !last) return;
  if (ev.shiftKey && document.activeElement === first) {
    ev.preventDefault();
    last.focus();
  } else if (!ev.shiftKey && document.activeElement === last) {
    ev.preventDefault();
    first.focus();
  }
}

interface TourNav {
  readonly idx: number;
  readonly total: number;
  readonly onMove: (nextIdx: number) => void;
  readonly onClose: () => void;
}

function makeTourButton(
  label: string,
  cls: string,
  disabled: boolean,
  onClick: () => void,
): HTMLElement {
  const btn = el('button', {
    className: `btn ${cls}`,
    text: label,
    attrs: { type: 'button', ...(disabled ? { disabled: '' } : {}) },
  });
  btn.addEventListener('click', onClick);
  return btn;
}

function buildStepContent(
  popover: HTMLElement,
  live: HTMLElement,
  step: TourStep,
  nav: TourNav,
): void {
  activateStepTarget(step);
  clear(popover);
  const head = el('div', { className: 'ag1-tour-head' });
  head.append(
    el('span', { className: 'ag1-tour-arrow', text: '↗', attrs: { 'aria-hidden': 'true' } }),
    el('strong', { text: step.title }),
    el('span', {
      className: 'ag1-tour-counter mono',
      text: `${String(nav.idx + 1)} / ${String(nav.total)}`,
    }),
  );
  const nextBtn = makeTourButton(
    nav.idx === nav.total - 1 ? 'Done' : 'Next',
    'btn-primary',
    false,
    () => {
      if (nav.idx < nav.total - 1) nav.onMove(nav.idx + 1);
      else nav.onClose();
    },
  );
  const actions = el('div', { className: 'ag1-tour-actions' });
  actions.append(
    makeTourButton('Back', 'btn-secondary', nav.idx === 0, () => {
      if (nav.idx > 0) nav.onMove(nav.idx - 1);
    }),
    nextBtn,
    makeTourButton('Skip', 'btn-secondary', false, nav.onClose),
  );
  live.textContent = `Step ${String(nav.idx + 1)} of ${String(nav.total)}: ${step.title}. ${step.body}`;
  popover.append(head, el('p', { className: 'ag1-tour-body', text: step.body }), actions, live);
  nextBtn.focus();
}

function createTourDialog(): { readonly popover: HTMLElement; readonly live: HTMLElement } {
  document.querySelector('#ag1-tour-popover')?.remove();
  const popover = el('aside', {
    className: 'ag1-tour-popover',
    id: 'ag1-tour-popover',
    attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Guided tour' },
  });
  const live = el('div', { className: 'sr-only', attrs: { 'aria-live': 'polite' } });
  return { popover, live };
}

/**
 * Launches the interactive guided tour overlay.
 * @param trigger Optional trigger element to restore focus to on close.
 * @returns Close callback to dismiss programmatically.
 */
export function startTour(trigger?: HTMLElement | null): () => void {
  const steps = resolveAvailableSteps();
  const returnFocusTo =
    trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  let idx = 0;
  const { popover, live } = createTourDialog();

  const close = (): void => {
    clearHighlights();
    markTourDismissed();
    document.removeEventListener('keydown', onKey);
    popover.remove();
    returnFocusTo?.focus();
  };
  const move = (nextIdx: number): void => {
    idx = nextIdx;
    const step = steps[idx];
    if (step)
      buildStepContent(popover, live, step, {
        idx,
        total: steps.length,
        onMove: move,
        onClose: close,
      });
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      close();
    } else if (ev.key === 'ArrowRight' && idx < steps.length - 1) move(idx + 1);
    else if (ev.key === 'ArrowLeft' && idx > 0) move(idx - 1);
    else trapFocusKeydown(ev, popover);
  };

  document.addEventListener('keydown', onKey);
  document.body.append(popover);
  move(0);
  return close;
}

/**
 * Builds the small "Take the tour" button for AG2's header or Results toolbar.
 * @returns Button element that opens the guided tour on click.
 */
export function createTourButton(): HTMLButtonElement {
  const btn = el('button', {
    className: 'btn btn-secondary ag1-tour-trigger',
    text: 'Take the tour',
    attrs: { type: 'button' },
  });
  btn.addEventListener('click', () => {
    startTour(btn);
  });
  return btn;
}
