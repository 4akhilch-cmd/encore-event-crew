/**
 * @module ui/hero
 * Masthead and hero: brand bar with theme toggle, headline, handwritten
 * annotation and a three-step "how the crew works" strip.
 */
import { APP } from '../config';
import { el } from './dom';
import { createThemeToggle } from './theme';

/** One step of the crew explainer shown under the headline. */
interface HeroStep {
  readonly badge: string;
  readonly badgeClass: string;
  readonly title: string;
  readonly body: string;
}

/** The three agents, in the order they work. */
export const HERO_STEPS: readonly HeroStep[] = [
  {
    badge: 'M',
    badgeClass: 'agent-avatar-mastermind',
    title: 'Mastermind',
    body: 'Breaks your event into schedule, budget and checklist briefs.',
  },
  {
    badge: 'W',
    badgeClass: 'agent-avatar-workhorse',
    title: 'Workhorse',
    body: 'Drafts all three in parallel and fixes anything sent back.',
  },
  {
    badge: 'D',
    badgeClass: 'agent-avatar-advocate',
    title: "Devil's Advocate",
    body: 'Checks every rupee and date in red pen. Wrong work goes back.',
  },
];

function buildBrandBar(): HTMLElement {
  const bar = el('div', { className: 'brand-bar' });
  bar.append(
    el('span', { className: 'brand-mark', text: 'E', attrs: { 'aria-hidden': 'true' } }),
    el('span', { className: 'brand-name', text: APP.name }),
    el('span', { className: 'brand-tag', text: 'Multi-Agent Event Planner' }),
    createThemeToggle(),
  );
  return bar;
}

function buildSteps(): HTMLElement {
  const list = el('ol', { className: 'hero-steps', attrs: { 'aria-label': 'How the crew works' } });
  for (const step of HERO_STEPS) {
    const item = el('li', { className: 'hero-step' });
    const badge = el('span', {
      className: `agent-avatar ${step.badgeClass}`,
      text: step.badge,
      attrs: { 'aria-hidden': 'true' },
    });
    const text = el('p', { className: 'hero-step-text' });
    text.append(el('strong', { text: step.title }), document.createTextNode(step.body));
    item.append(badge, text);
    list.append(item);
  }
  return list;
}

/** Builds the page header: brand bar, headline, annotation and crew steps. */
export function buildHero(): HTMLElement {
  const header = el('header', { className: 'hero' });
  const h1 = el('h1', { className: 'hero-title', text: 'Plan the event. ' });
  h1.append(el('span', { className: 'pen-underline', text: 'Let the agents argue about it.' }));
  const sub = el('p', {
    className: 'hero-subtitle',
    text: 'Enter your event type, date, budget and guest count. Three AI agents build your schedule, budget split and checklist, and check each other before you see it.',
  });
  const note = el('p', {
    className: 'hero-note',
    text: 'One of them is paid to doubt the other two.',
  });
  header.append(buildBrandBar(), h1, sub, note, buildSteps());
  return header;
}
