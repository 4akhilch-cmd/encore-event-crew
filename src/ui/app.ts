/**
 * @module ui/app
 * Root Encore UI: mounts the hero, event-input form, live Agent room,
 * tabbed Results view, export controls, and shareable `#plan=` URL hydration.
 */
import { APP } from '../config';
import { runCrew } from '../core/orchestrator';
import type { EventInput } from '../core/types';
import { createHttpTransport } from '../lib/transport';
import { createAgentRoom } from './agent-room';
import { el } from './dom';
import { createExportBar } from './export';
import { createEventForm } from './form';
import { todayIso } from './format';
import { createResultsView } from './results';
import { decodePlanHash } from './share';

function buildHero(): HTMLElement {
  const header = el('header', { className: 'hero' });
  const masthead = el('div', { className: 'brand-bar' });
  const mark = el('span', { className: 'brand-mark', text: 'E', attrs: { 'aria-hidden': 'true' } });
  const name = el('span', { className: 'brand-name', text: APP.name });
  const tag = el('span', { className: 'brand-tag', text: 'Multi-Agent Event Planner' });
  const dots = el('span', { className: 'brand-dots', attrs: { 'aria-hidden': 'true' } });
  dots.append(
    el('span', { className: 'brand-dot brand-dot-m' }),
    el('span', { className: 'brand-dot brand-dot-w' }),
    el('span', { className: 'brand-dot brand-dot-d' }),
  );
  masthead.append(mark, name, tag, dots);
  const h1 = el('h1', {
    className: 'hero-title',
    text: 'Plan the event. Let the agents argue about it.',
  });
  const note = el('p', {
    className: 'hero-note',
    text: 'Every rupee and date checked until it adds up.',
  });
  const sub = el('p', {
    className: 'hero-subtitle',
    text: "Enter your event details and watch Mastermind, Workhorse, and Devil's Advocate build—and challenge—your schedule, budget, and checklist.",
  });
  header.append(masthead, h1, note, sub);
  return header;
}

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
