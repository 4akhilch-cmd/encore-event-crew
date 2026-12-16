/**
 * @module ui/hero
 * Encore Mela full-bleed 55/45 hero: genda-phool toran, Jaipur Night string lights,
 * faint "उत्सव" Devanagari backdrop, huge Rozha One poster headline, signboard CTAs,
 * 3D invitation-card stack inside a cusped marigold arch, and truck-art bottom border.
 */
import { APP } from '../config';
import { startDemo } from './ag1/demo';
import { buildHeroVignette } from './ag2/hero-vignette';
import { buildLandingStory } from './ag2/landing-story';
import { el } from './dom';
import {
  buildKalashIcon,
  buildLotusDivider,
  buildRangoliMandala,
  buildStringLights,
  buildToran,
} from './festive';
import { buildIcon, type IconName } from './icons';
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
    title: 'Sutradhar · the planner',
    body: 'Breaks your celebration into schedule, budget and checklist briefs.',
  },
  {
    badge: 'K',
    badgeClass: 'agent-avatar-workhorse',
    title: 'Karigar · the builder',
    body: 'Drafts all three in parallel and fixes anything sent back.',
  },
  {
    badge: 'M',
    badgeClass: 'agent-avatar-advocate',
    title: 'Mausi · the critic',
    body: 'Checks every rupee and date against hard rules. Wrong work goes back.',
  },
];

const HERO_OCCASIONS: readonly { readonly label: string; readonly icon: IconName }[] = [
  { label: 'Shaadi', icon: 'rings' },
  { label: 'Sangeet', icon: 'music' },
  { label: 'Birthday', icon: 'cake' },
  { label: 'Office party', icon: 'briefcase' },
  { label: 'Pooja', icon: 'sparkles' },
];

const TRUST_ITEMS: readonly { readonly label: string; readonly icon: IconName }[] = [
  { label: 'Every rupee checked by rules', icon: 'rupee' },
  { label: 'No sign-up', icon: 'shield-check' },
  { label: 'Free', icon: 'sparkles' },
];

function buildBrandBar(): HTMLElement {
  const bar = el('div', { className: 'brand-bar' });
  bar.append(
    el('span', { className: 'brand-mark', text: 'E', attrs: { 'aria-hidden': 'true' } }),
    el('span', { className: 'brand-name', text: APP.name }),
    el('span', { className: 'brand-tag', text: 'AI Celebration Crew' }),
    createThemeToggle(),
  );
  return bar;
}

function buildOccasionRow(): HTMLElement {
  const row = el('div', { className: 'hero-occasion-row', attrs: { 'aria-hidden': 'true' } });
  for (const item of HERO_OCCASIONS) {
    const chip = el('span', { className: 'chip hero-occasion-chip' });
    chip.append(buildIcon(item.icon, 14), document.createTextNode(item.label));
    row.append(chip);
  }
  return row;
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
  void startDemo();
  const room = document.querySelector('.agent-room');
  room?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function buildHeroCtas(): HTMLElement {
  const row = el('div', { className: 'hero-actions' });
  const primary = el('a', {
    className: 'btn btn-primary hero-cta-primary btn-has-arrow',
    attrs: { href: '#event-type' },
  });
  primary.append(
    buildKalashIcon(18),
    el('span', { className: 'btn-label', text: 'Plan my event' }),
    el('span', { className: 'btn-arrow', text: '→', attrs: { 'aria-hidden': 'true' } }),
  );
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
  const row = el('ul', { className: 'hero-trust-list' });
  for (const item of TRUST_ITEMS) {
    const li = el('li', { className: 'hero-trust-item' });
    li.append(buildIcon(item.icon, 16), el('span', { text: item.label }));
    row.append(li);
  }
  return row;
}

/** Builds the full-bleed Mela hero header and colour-blocked landing sections. */
export function buildHero(): HTMLElement {
  const header = el('header', { className: 'hero full-bleed' });
  const toranWrap = el('div', { className: 'festive-toran-wrap' });
  toranWrap.append(buildToran(), buildStringLights());

  const watermark = el('span', {
    className: 'hero-devanagari-bg',
    text: 'उत्सव',
    attrs: { 'aria-hidden': 'true' },
  });
  const srTwin = el('span', { className: 'sr-only', text: 'Utsav celebration planner' });

  const inner = el('div', { className: 'wall-inner hero-inner' });
  const grid = el('div', { className: 'hero-grid' });
  const copy = el('div', { className: 'hero-copy' });
  const sub = el('p', {
    className: 'hero-subtitle',
    text: 'Share your celebration, date, budget, and guest count. Three AI planners draft your schedule, exact-sum rupee budget, and checklist — and send bad drafts back before you see them.',
  });
  copy.append(
    buildRangoliMandala('hero-rangoli-medallion'),
    buildOccasionRow(),
    buildHeadline(),
    sub,
    buildHeroCtas(),
    buildTrustRow(),
  );
  grid.append(copy, buildHeroVignette());
  inner.append(buildBrandBar(), grid);
  header.append(toranWrap, watermark, srTwin, inner, buildLotusDivider('hero-lotus-divider'));

  const top = el('div', { className: 'landing-top' });
  top.append(header, buildLandingStory());
  return top;
}
