/**
 * @module ui/ag2/landing-story
 * Encore Mela colour-blocked landing sections:
 * 1. "How it works" on a full-bleed rani pink Jaipur wall with 3 Mughal arch tiles (01/02/03)
 * 2. "What the crew checks" on a cream section as an asymmetric bento (tall marigold arch + 5 tiles)
 * 3. Occasion marquee in huge Rozha One poster type on a full-bleed peacock wall
 */
import { el } from '../dom';
import {
  attachPointerTilt,
  buildJaaliCorners,
  buildLotusBullet,
  buildLotusDivider,
  buildTitleFlourish,
} from '../festive';
import { buildIcon, type IconName } from '../icons';

interface StoryStep {
  readonly num: string;
  readonly title: string;
  readonly body: string;
  readonly icon: IconName;
  readonly accentClass: string;
}

interface CheckCard {
  readonly title: string;
  readonly body: string;
  readonly icon: IconName;
}

const STORY_STEPS: readonly StoryStep[] = [
  {
    num: '01',
    title: 'Tell us the event',
    body: 'Pick your celebration, date, budget in rupees, and guest count. Add optional notes.',
    icon: 'sparkles',
    accentClass: 'story-card-rani',
  },
  {
    num: '02',
    title: 'Watch them argue',
    body: 'Karigar builds in parallel while Mausi, the critic, audits every line against hard rules.',
    icon: 'magnifier',
    accentClass: 'story-card-marigold',
  },
  {
    num: '03',
    title: 'Get a plan that adds up',
    body: 'Walk away with an exact-sum budget, dated timeline, checklist, and shareable event kit.',
    icon: 'shield-check',
    accentClass: 'story-card-peacock',
  },
];

/** Occasions displayed on the peacock-wall marquee strip. */
export const OCCASIONS: readonly string[] = [
  'Wedding',
  'Haldi',
  'Sangeet',
  'College fest',
  'Birthday',
  'Product launch',
  'Office party',
  'Meetup',
  'Anniversary',
  'Hackathon',
];

const CREW_CHECKS: readonly CheckCard[] = [
  {
    title: 'Budget adds up to the rupee',
    body: 'Every category sum is verified deterministically against your exact cap — zero hallucinated totals.',
    icon: 'rupee',
  },
  {
    title: 'Dates before the event',
    body: 'No milestone or checklist item is ever scheduled after your celebration day.',
    icon: 'calendar',
  },
  {
    title: 'Contingency >= 5%',
    body: 'A safety buffer is enforced so surprise vendor quotes never sink the plan.',
    icon: 'shield-check',
  },
  {
    title: 'Catering per guest',
    body: 'Food & beverage allocations scale realistically with your headcount.',
    icon: 'utensils',
  },
  {
    title: 'Realistic lead times',
    body: 'Venues, invites, and vendors are booked with enough runway before event day.',
    icon: 'clock',
  },
  {
    title: 'Weather and Plan B',
    body: 'Outdoor celebrations flag rain odds, canopy backups, and contingency tasks automatically.',
    icon: 'cloud-rain',
  },
];

function buildStoryStepCard(step: StoryStep): HTMLElement {
  const card = el('li', { className: `story-card arch ${step.accentClass}` });
  const iconWrap = el('span', { className: 'story-icon-badge', attrs: { 'aria-hidden': 'true' } });
  iconWrap.appendChild(buildIcon(step.icon, 22));
  const num = el('span', { className: 'story-num', text: step.num });
  const title = el('h3', { className: 'story-card-title', text: step.title });
  const body = el('p', { className: 'story-card-body', text: step.body });
  card.append(iconWrap, num, title, body);
  attachPointerTilt(card, 5);
  return card;
}

function buildStorySection(): HTMLElement {
  const section = el('section', {
    className: 'story-section wall-rani full-bleed',
    attrs: { 'aria-labelledby': 'story-heading' },
  });
  const inner = el('div', { className: 'wall-inner' });
  const headingRow = el('div', { className: 'section-title-flourish-row wall-heading-row' });
  headingRow.append(
    el('h2', { className: 'wall-heading', id: 'story-heading', text: 'How it works' }),
    buildTitleFlourish(),
  );
  inner.append(headingRow);
  const track = el('ol', { className: 'story-panels' });
  for (const step of STORY_STEPS) {
    track.append(buildStoryStepCard(step));
  }
  inner.append(track);
  section.append(inner);
  return section;
}

function buildOccasionsMarquee(): HTMLElement {
  const section = el('section', {
    className: 'occasions-section band-sandalwood full-bleed',
    attrs: { 'aria-label': 'Supported occasions' },
  });
  const strip = el('div', { className: 'occasion-marquee', attrs: { tabindex: '0' } });
  const track = el('ul', { className: 'occasion-track' });
  for (const occasion of OCCASIONS) {
    const pill = el('li', { className: 'occasion-pill' });
    pill.append(buildLotusBullet(), el('span', { text: occasion }));
    track.append(pill);
  }
  const clone = track.cloneNode(true) as HTMLUListElement;
  clone.classList.add('occasion-track-clone');
  clone.setAttribute('aria-hidden', 'true');
  strip.append(track, clone);
  section.append(strip);
  return section;
}

function buildCrewChecksSection(): HTMLElement {
  const section = el('section', {
    className: 'checks-section wall-mehfil full-bleed',
    attrs: { 'aria-labelledby': 'checks-heading' },
  });
  const inner = el('div', { className: 'wall-inner' });
  const headingRow = el('div', { className: 'section-title-flourish-row checks-heading-row' });
  headingRow.append(
    el('h2', { className: 'checks-heading', id: 'checks-heading', text: 'What the crew checks' }),
    buildTitleFlourish(),
  );
  inner.append(headingRow);
  const grid = el('ul', { className: 'checks-grid' });
  CREW_CHECKS.forEach((check, idx) => {
    const isHero = idx === 0;
    const item = el('li', {
      className: isHero ? 'check-card check-card-hero arch' : 'check-card',
    });
    if (isHero) item.append(buildJaaliCorners());
    const iconBadge = el('span', {
      className: 'check-icon-badge',
      attrs: { 'aria-hidden': 'true' },
    });
    iconBadge.appendChild(isHero ? buildIcon(check.icon, 24) : buildLotusBullet());
    const textWrap = el('div', { className: 'check-copy' });
    textWrap.append(
      el('h3', { className: 'check-title', text: check.title }),
      el('p', { className: 'check-body', text: check.body }),
    );
    item.append(iconBadge, textWrap);
    attachPointerTilt(item, 4);
    grid.append(item);
  });
  inner.append(grid);
  section.append(inner);
  return section;
}

/**
 * Builds the Quiet Luxury Mela landing: one deep-rani wall for "How it works",
 * cream asymmetric bento for rule checks, lotus hairline dividers, and ivory occasion strip.
 * @returns Container element mounted below the hero.
 */
export function buildLandingStory(): HTMLElement {
  const wrap = el('div', { className: 'landing-story' });
  wrap.append(
    buildStorySection(),
    buildCrewChecksSection(),
    buildLotusDivider(),
    buildOccasionsMarquee(),
  );
  return wrap;
}
