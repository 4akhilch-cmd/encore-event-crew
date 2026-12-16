/**
 * @module ui/stepper
 * Slim sticky 4-step editorial navigation bar across the app:
 *   01 Your event · 02 The crew at work · 03 Your plan · 04 Share & event day
 * Pure state machine + passive IntersectionObserver + user-click-only scrolling.
 */
import { el, setCssVar } from './dom';

/** Valid 1-based step identifiers. */
export type StepId = 1 | 2 | 3 | 4;

/** Lifecycle state of the planning crew run. */
export type StepperRunPhase = 'idle' | 'running' | 'done';

/** Descriptor for one step in the editorial stepper. */
export interface StepDefinition {
  readonly id: StepId;
  readonly numeral: string;
  readonly label: string;
}

/** Computed UI state for a single step button. */
export interface StepItemState {
  readonly id: StepId;
  readonly current: boolean;
  readonly enabled: boolean;
  readonly completed: boolean;
}

/** Full computed state returned by {@link computeStepperState}. */
export interface StepperState {
  readonly currentStep: StepId;
  readonly progressPct: number;
  readonly items: readonly StepItemState[];
}

/** Mounted stepper controller exposed to `src/ui/app.ts`. */
export interface StepperHandle {
  readonly nav: HTMLElement;
  setRunPhase(phase: StepperRunPhase): void;
  observeSections(sections: Partial<Record<StepId, HTMLElement>>): () => void;
}

/** Ordered list of the 4 planning steps. */
export const STEP_DEFINITIONS: readonly StepDefinition[] = [
  { id: 1, numeral: '01', label: 'Your event' },
  { id: 2, numeral: '02', label: 'The crew at work' },
  { id: 3, numeral: '03', label: 'Your plan' },
  { id: 4, numeral: '04', label: 'Share & event day' },
];

const DISABLED_TOOLTIP = 'Plan your event first';

/** Pure function: compute current step, enabled steps, completed flags, and progress %. */
export function computeStepperState(
  runPhase: StepperRunPhase,
  visibleStep: StepId | null,
): StepperState {
  const maxEnabled: StepId = runPhase === 'done' ? 4 : runPhase === 'running' ? 2 : 1;
  const fallback: StepId = runPhase === 'done' ? 3 : runPhase === 'running' ? 2 : 1;
  const currentStep: StepId =
    visibleStep !== null && visibleStep <= maxEnabled ? visibleStep : fallback;
  const items: StepItemState[] = STEP_DEFINITIONS.map((def) => ({
    id: def.id,
    current: def.id === currentStep,
    enabled: def.id <= maxEnabled,
    completed: def.id < currentStep || (runPhase === 'done' && def.id <= 2),
  }));
  return {
    currentStep,
    progressPct: Math.round((currentStep / STEP_DEFINITIONS.length) * 100),
    items,
  };
}

function scrollToStepTarget(step: StepId, targets: Partial<Record<StepId, HTMLElement>>): void {
  if (step === 4) {
    const shareTab =
      document.getElementById('tab-event-day') ?? document.getElementById('tab-guests');
    const results = targets[3];
    if (shareTab) shareTab.click();
    (shareTab ?? results)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  targets[step]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function buildStepButton(def: StepDefinition, onClick: (id: StepId) => void): HTMLButtonElement {
  const btn = el('button', {
    className: 'stepper-btn',
    attrs: { type: 'button', 'data-step': String(def.id) },
  });
  btn.append(
    el('span', { className: 'stepper-num', text: def.numeral }),
    el('span', { className: 'stepper-label', text: def.label }),
  );
  btn.addEventListener('click', () => {
    if (btn.getAttribute('aria-disabled') === 'true') return;
    onClick(def.id);
  });
  return btn;
}

function applyStepperState(
  state: StepperState,
  buttons: ReadonlyMap<StepId, HTMLButtonElement>,
  mobileLabel: HTMLElement,
  progressBar: HTMLElement,
): void {
  const currentDef =
    STEP_DEFINITIONS.find((d) => d.id === state.currentStep) ?? STEP_DEFINITIONS[0];
  if (currentDef) {
    mobileLabel.textContent = `Step ${String(currentDef.id)} of 4 · ${currentDef.label}`;
  }
  setCssVar(progressBar, '--step-pct', `${String(state.progressPct)}%`);
  for (const item of state.items) {
    const btn = buttons.get(item.id);
    if (!btn) continue;
    btn.classList.toggle('is-current', item.current);
    btn.classList.toggle('is-completed', item.completed);
    btn.classList.toggle('is-disabled', !item.enabled);
    if (item.current) btn.setAttribute('aria-current', 'step');
    else btn.removeAttribute('aria-current');
    if (!item.enabled) {
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('title', DISABLED_TOOLTIP);
    } else {
      btn.removeAttribute('aria-disabled');
      btn.removeAttribute('title');
    }
  }
}

function buildMobileToggle(): {
  readonly toggle: HTMLButtonElement;
  readonly label: HTMLElement;
} {
  const toggle = el('button', {
    className: 'stepper-mobile-toggle',
    attrs: { type: 'button', 'aria-expanded': 'false' },
  });
  const label = el('span', {
    className: 'stepper-mobile-label',
    text: 'Step 1 of 4 · Your event',
  });
  toggle.append(
    label,
    el('span', { className: 'stepper-mobile-caret', text: '▾', attrs: { 'aria-hidden': 'true' } }),
  );
  return { toggle, label };
}

function attachSectionObserver(
  sections: Partial<Record<StepId, HTMLElement>>,
  onVisible: (step: StepId) => void,
): () => void {
  if (typeof IntersectionObserver !== 'function') {
    return () => {
      // no IntersectionObserver in test env
    };
  }
  const map = new Map<Element, StepId>();
  for (const [key, node] of Object.entries(sections)) {
    map.set(node, Number(key) as StepId);
  }
  const io = new IntersectionObserver(
    (entries) => {
      const hit = entries.find((e) => e.isIntersecting);
      const stepId = hit ? map.get(hit.target) : undefined;
      if (stepId) onVisible(stepId);
    },
    { rootMargin: '-25% 0px -55% 0px' },
  );
  for (const node of map.keys()) io.observe(node);
  return () => {
    io.disconnect();
  };
}

function populateStepList(
  list: HTMLElement,
  onPick: (id: StepId) => void,
): Map<StepId, HTMLButtonElement> {
  const buttons = new Map<StepId, HTMLButtonElement>();
  for (const def of STEP_DEFINITIONS) {
    const li = el('li', { className: 'stepper-item' });
    const btn = buildStepButton(def, onPick);
    buttons.set(def.id, btn);
    li.append(btn);
    list.append(li);
  }
  return buttons;
}

function buildStepperShell() {
  const nav = el('nav', {
    className: 'editorial-stepper full-bleed',
    attrs: { 'aria-label': 'Planning steps' },
  });
  const inner = el('div', { className: 'wall-inner stepper-inner' });
  const { toggle: mobileToggle, label: mobileLabel } = buildMobileToggle();
  const list = el('ol', { className: 'stepper-list' });
  const progressTrack = el('div', {
    className: 'stepper-progress-track',
    attrs: { 'aria-hidden': 'true' },
  });
  const progressFill = el('span', { className: 'stepper-progress-fill' });
  progressTrack.append(progressFill);
  inner.append(mobileToggle, list);
  nav.append(inner, progressTrack);
  return { nav, mobileToggle, mobileLabel, list, progressFill };
}

/** Create the sticky 4-step editorial stepper with mobile compact toggle. */
export function createStepper(): StepperHandle {
  const { nav, mobileToggle, mobileLabel, list, progressFill } = buildStepperShell();
  let phase: StepperRunPhase = 'idle';
  let visibleStep: StepId | null = 1;
  let targets: Partial<Record<StepId, HTMLElement>> = {};
  const buttons = populateStepList(list, (id) => {
    visibleStep = id;
    sync();
    list.classList.remove('is-open');
    mobileToggle.setAttribute('aria-expanded', 'false');
    scrollToStepTarget(id, targets);
  });
  const sync = (): void => {
    applyStepperState(computeStepperState(phase, visibleStep), buttons, mobileLabel, progressFill);
  };
  mobileToggle.addEventListener('click', () => {
    mobileToggle.setAttribute('aria-expanded', String(list.classList.toggle('is-open')));
  });
  sync();
  return {
    nav,
    setRunPhase(nextPhase: StepperRunPhase) {
      phase = nextPhase;
      visibleStep = nextPhase === 'done' ? 3 : nextPhase === 'running' ? 2 : 1;
      sync();
    },
    observeSections(sections: Partial<Record<StepId, HTMLElement>>) {
      targets = sections;
      return attachSectionObserver(sections, (step) => {
        visibleStep = step;
        sync();
      });
    },
  };
}
