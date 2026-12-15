/**
 * @module ui/hero
 * Masthead, split hero with animated argument vignette, primary/demo CTAs,
 * trust strip, and landing narrative sections.
 */
import { APP } from '../config';
import { buildHeroVignette } from './ag2/hero-vignette';
import { buildLandingStory } from './ag2/landing-story';
import { el } from './dom';
import { createThemeToggle } from './theme';

/** One step of the crew explainer shown under the headline. */
export interface HeroStep {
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

function buildHeadline(): HTMLHeadingElement {
  const h1 = el('h1', { className: 'hero-title' });
  h1.append(
    document.createTextNode('Plan the event. Let the agents '),
    el('span', { className: 'hero-argue', text: 'argue' }),
    document.createTextNode(' about it.'),
  );
  return h1;
}

function triggerDemoRun(): void {
  const form = document.querySelector('.planner-form');
  if (!form) return;
  const exampleBtn = form.querySelector<HTMLButtonElement>('button[type="button"]');
  const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  exampleBtn?.click();
  submitBtn?.click();
  const room = document.querySelector('.agent-room');
  room?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function buildHeroCtas(): HTMLElement {
  const row = el('div', { className: 'hero-actions' });
  const primary = el('a', {
    className: 'btn btn-primary hero-cta-primary',
    text: 'Plan my event',
    attrs: { href: '#event-type' },
  });
  primary.addEventListener('click', (ev) => {
    const firstField = document.getElementById('event-type');
    const formPanel = document.querySelector('.form-panel');
    if (firstField || formPanel) {
      ev.preventDefault();
      (formPanel ?? firstField)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      firstField?.focus({ preventScroll: true });
    }
  });
  const demoBtn = el('button', {
    className: 'btn btn-secondary hero-cta-demo',
    text: 'Watch the crew argue (30 s demo)',
    attrs: { type: 'button' },
  });
  demoBtn.addEventListener('click', triggerDemoRun);
  row.append(primary, demoBtn);
  return row;
}

/** Builds the page header: brand bar, split hero with vignette, CTAs, and trust strip. */
export function buildHero(): HTMLElement {
  const header = el('header', { className: 'hero' });
  const grid = el('div', { className: 'hero-grid' });
  const copy = el('div', { className: 'hero-copy' });
  const sub = el('p', {
    className: 'hero-subtitle',
    text: 'Enter your event type, date, budget and guest count. Three AI agents build your schedule, budget split and checklist — and check each other in red pen before you see it.',
  });
  const note = el('p', {
    className: 'hero-note',
    text: 'One of them is paid to doubt the other two.',
  });
  const trust = el('p', {
    className: 'hero-trust',
    text: 'Rules check every rupee · Works offline · No sign-up · Open source',
  });
  copy.append(buildHeadline(), sub, note, buildHeroCtas(), trust);
  grid.append(copy, buildHeroVignette());
  header.append(buildBrandBar(), grid);
  const top = el('div', { className: 'landing-top' });
  top.append(header, buildLandingStory());
  return top;
}
