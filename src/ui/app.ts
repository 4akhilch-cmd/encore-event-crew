/**
 * @module ui/app
 * Root Encore UI: mounts the hero, event-input form, live Agent room,
 * tabbed Results view, export controls, and shareable `#plan=` URL hydration.
 */
import { runCrew } from '../core/orchestrator';
import type { AgentTransport, EventInput, FinalPlan } from '../core/types';
import { createHttpTransport } from '../lib/transport';
import { registerDemoRunner, startDemo } from './ag1/demo';
import { buildWordmarkFooter } from './ag2/footer';
import { createAgentRoom } from './agent-room';
import { el, revealSection } from './dom';
import { createExportBar } from './export';
import { createEventForm } from './form';
import { buildHero } from './hero';
import { todayIso } from './format';
import { createResultsView } from './results';
import { decodePlanHash } from './share';
import { createStepper } from './stepper';
import { isAppViewHash, renderHashView } from './tools';

/** `#demo` (or `#demo=...`) opens the app and plays the 12-second demo. */
const DEMO_HASH = /^#demo(=.*)?$/;

function buildFooter(): HTMLElement {
  return buildWordmarkFooter();
}

function bindHashReload(): void {
  window.addEventListener('hashchange', () => {
    const { hash } = window.location;
    if (isAppViewHash(hash) || DEMO_HASH.test(hash)) window.location.reload();
  });
}

/**
 * Mounts the Encore event-planning application into the given root element.
 * Automatically hydrates and runs if a valid `#plan=` share hash is present.
 * @param root Container element (`#app`).
 */
export function mountApp(root: HTMLElement): void {
  bindHashReload();
  if (renderHashView(window.location.hash, root)) return;
  const agentRoom = createAgentRoom();
  const resultsView = createResultsView();
  const stepper = createStepper();
  const transport = createHttpTransport();

  const runInRoom = async (input: EventInput, via: AgentTransport): Promise<FinalPlan> => {
    formHandle.setBusy(true);
    stepper.setRunPhase('running');
    resultsView.hide();
    agentRoom.reset();
    revealSection(agentRoom.section);
    try {
      const plan = await runCrew(input, via, (ev) => {
        agentRoom.pushEvent(ev);
      });
      agentRoom.finish();
      resultsView.show(plan, createExportBar(plan));
      stepper.setRunPhase('done');
      return plan;
    } finally {
      formHandle.setBusy(false);
    }
  };
  const handleSubmit = (input: EventInput): void => {
    void runInRoom(input, transport);
  };
  registerDemoRunner((input, via) => {
    formHandle.setValues(input);
    return runInRoom(input, via);
  });
  const formHandle = createEventForm(handleSubmit);
  const main = el('main', { id: 'main', attrs: { tabindex: '-1' } });
  main.append(formHandle.section, agentRoom.section, resultsView.section);
  root.append(buildHero(), stepper.nav, main, buildFooter());
  stepper.observeSections({ 1: formHandle.section, 2: agentRoom.section, 3: resultsView.section });
  startFromHash(formHandle, handleSubmit);
}

/** Plays the demo for `#demo`, or hydrates and runs a shared `#plan=` link. */
export function startFromHash(
  form: { setValues(input: EventInput): void; readonly section?: HTMLElement },
  submit: (input: EventInput) => void,
  hash: string = window.location.hash,
): void {
  if (DEMO_HASH.test(hash)) {
    void startDemo();
    return;
  }
  const shared = decodePlanHash(hash, todayIso());
  if (shared) {
    form.setValues(shared);
    submit(shared);
    return;
  }
  if (hash.startsWith('#plan=')) {
    const notice = el('div', {
      className: 'ag3-plan-notice',
      attrs: { role: 'status', 'aria-live': 'polite' },
    });
    const closeBtn = el('button', {
      className: 'btn btn-secondary btn-compact',
      text: 'Dismiss',
      attrs: { type: 'button', 'aria-label': 'Dismiss broken link notice' },
    });
    closeBtn.addEventListener('click', () => {
      notice.remove();
    });
    notice.append(
      el('p', {
        text: 'That shared plan link is broken or incomplete. Start a new plan below.',
      }),
      closeBtn,
    );
    const parent = form.section?.parentElement ?? document.getElementById('main');
    if (parent && form.section) parent.insertBefore(notice, form.section);
    else parent?.prepend(notice);
  }
}
