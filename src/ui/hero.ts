/**
 * @module ui/hero
 * Mature Editorial hero: plain-text occasion tabs, Cormorant Garamond 500
 * headline with deep-rani italic emphasis on "argue", calm adult copy,
 * solid kohl & 1px outline buttons, refined audit card with monument skyline.
 */
import { APP } from '../config';
import { startDemo } from './ag1/demo';
import { buildHeroVignette } from './ag2/hero-vignette';
import { buildLandingStory } from './ag2/landing-story';
import { el } from './dom';
import { buildLotusDivider, buildToranLine } from './festive';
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
    badge: 'S',
    badgeClass: 'agent-avatar-mastermind',
    title: 'Sutradhar',
    body: 'Breaks your event into schedule, budget and checklist briefs.',
  },
  {
    badge: 'K',
    badgeClass: 'agent-avatar-workhorse',
    title: 'Karigar',
    body: 'Drafts all three in parallel and revises anything sent back.',
  },
  {
    badge: 'M',
    badgeClass: 'agent-avatar-advocate',
    title: 'Mausi',
    body: 'Checks every rupee and date against deterministic rules.',
  },
];

const HERO_OCCASIONS: readonly string[] = [
  'Wedding',
  'Sangeet',
  'Haldi',
  'Birthday',
  'Office party',
  'Pooja',
];

const TRUST_ITEMS: readonly string[] = ['Every rupee checked by rules', 'No sign-up', 'Free'];

function buildBrandBar(): HTMLElement {
  const bar = el('div', { className: 'brand-bar' });
  bar.append(
    el('span', { className: 'brand-mark', text: 'E', attrs: { 'aria-hidden': 'true' } }),
    el('span', { className: 'brand-name', text: APP.name }),
    el('span', { className: 'brand-tag', text: 'Event Planning Atelier' }),
    createThemeToggle(),
  );
  return bar;
}

function buildOccasionRow(): HTMLElement {
  const row = el('p', {
    className: 'hero-occasion-row',
    text: HERO_OCCASIONS.join('  ·  '),
    attrs: { 'aria-hidden': 'true' },
  });
  return row;
}

function buildHeadline(): HTMLHeadingElement {
  const h1 = el('h1', { className: 'hero-title' });
  h1.append(
    document.createTextNode('Plan the event. Let the agents '),
    el('em', { className: 'hero-argue', text: 'argue' }),
    document.createTextNode(' about it.'),
  );
  return h1;
}

function triggerDemoRun(): void {
  void startDemo();
}

function buildHeroCtas(): HTMLElement {
  const row = el('div', { className: 'hero-actions' });
  const primary = el('a', {
    className: 'btn btn-primary hero-cta-primary btn-has-arrow',
    attrs: { href: '#event-type' },
  });
  primary.append(
    el('span', { className: 'btn-label', text: 'Plan my event' }),
    el('span', { className: 'btn-arrow', text: '→', attrs: { 'aria-hidden': 'true' } }),
  );
  const demoBtn = el('button', {
    className: 'btn btn-secondary hero-cta-demo btn-has-arrow',
    attrs: { type: 'button' },
  });
  demoBtn.append(
    el('span', { className: 'btn-label', text: 'Watch the crew argue (12 s)' }),
    el('span', { className: 'btn-arrow', text: '→', attrs: { 'aria-hidden': 'true' } }),
  );
  demoBtn.addEventListener('click', triggerDemoRun);
  row.append(primary, demoBtn);
  return row;
}

function buildTrustRow(): HTMLElement {
  const row = el('p', {
    className: 'hero-trust-list',
    text: TRUST_ITEMS.join('  ·  '),
  });
  return row;
}

/** Builds the editorial hero header and numbered landing narrative. */
export function buildHero(): HTMLElement {
  const header = el('header', { className: 'hero full-bleed' });
  const toranWrap = el('div', { className: 'festive-toran-wrap' });
  toranWrap.append(buildToranLine());

  const inner = el('div', { className: 'wall-inner hero-inner' });
  const grid = el('div', { className: 'hero-grid' });
  const copy = el('div', { className: 'hero-copy' });
  const sub = el('p', {
    className: 'hero-subtitle',
    text: 'Share the date, guests and budget. Three planning agents draft your schedule, budget and checklist, and challenge each other until every rupee adds up.',
  });
  copy.append(buildOccasionRow(), buildHeadline(), sub, buildHeroCtas(), buildTrustRow());
  grid.append(copy, buildHeroVignette());
  inner.append(buildBrandBar(), grid);
  header.append(toranWrap, inner, buildLotusDivider('hero-lotus-divider'));

  const top = el('div', { className: 'landing-top' });
  top.append(header, buildLandingStory());
  return top;
}
