/**
 * @module ui/app
 * Root Encore UI: mounts the hero, event-input form, live Agent room,
 * tabbed Results view, export controls, and shareable `#plan=` URL hydration.
 */
import { runCrew } from '../core/orchestrator';
import type { EventInput } from '../core/types';
import { createHttpTransport } from '../lib/transport';
import { createAgentRoom } from './agent-room';
import { el } from './dom';
import { createExportBar } from './export';
import { createEventForm } from './form';
import { buildHero } from './hero';
import { todayIso } from './format';
import { createResultsView } from './results';
import { decodePlanHash } from './share';
import { isAppViewHash, renderHashView } from './tools';

function buildFooter(): HTMLElement {
  const footer = el('footer', { className: 'site-footer' });
  footer.append(
    el('p', {
      className: 'footer-text',
      text: 'Rules decide every total and date; Gemini drafts and explains.',
    }),
  );
  return footer;
}

/**
 * Mounts the Encore event-planning application into the given root element.
 * Automatically hydrates and runs if a valid `#plan=` share hash is present.
 * @param root Container element (`#app`).
 */
export function mountApp(root: HTMLElement): void {
  // A view link pasted into an open tab only changes the hash, so reload to route it.
  window.addEventListener('hashchange', () => {
    if (isAppViewHash(window.location.hash)) window.location.reload();
  });
  if (renderHashView(window.location.hash, root)) return;
  const agentRoom = createAgentRoom();
  const resultsView = createResultsView();
  const transport = createHttpTransport();

  const handleSubmit = (input: EventInput): void => {
    formHandle.setBusy(true);
    resultsView.hide();
    agentRoom.reset();
    void runCrew(input, transport, (ev) => {
      agentRoom.pushEvent(ev);
    })
      .then((plan) => {
        agentRoom.finish();
        resultsView.show(plan, createExportBar(plan));
      })
      .finally(() => {
        formHandle.setBusy(false);
      });
  };

  const formHandle = createEventForm(handleSubmit);
  const main = el('main', { id: 'main', attrs: { tabindex: '-1' } });
  main.append(formHandle.section, agentRoom.section, resultsView.section);
  root.append(buildHero(), main, buildFooter());

  const shared = decodePlanHash(window.location.hash, todayIso());
  if (shared) {
    formHandle.setValues(shared);
    handleSubmit(shared);
  }
}
