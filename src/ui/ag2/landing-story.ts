/**
 * @module ui/ag2/landing-story
 * Encore Utsav landing sections: "How it works" 3 numbered steps with icons
 * and occasion accent colours, block-print dividers, slow marquee of occasion
 * pills with icons, and the 3x2 "What the crew checks" feature grid.
 */
import { el } from '../dom';
import { buildBlockPrintBorder } from '../festive';
import { buildIcon, type IconName, occasionIconName } from '../icons';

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
    body: "Workhorse drafts in parallel while Devil's Advocate audits every line against hard rules.",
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

/** Occasions displayed on the celebration marquee strip. */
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
    body: 'Every category sum is verified deterministically against your exact cap.',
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
  const card = el('li', { className: `story-card ${step.accentClass}` });
  const head = el('div', { className: 'story-card-head' });
  const iconWrap = el('span', { className: 'story-icon-badge', attrs: { 'aria-hidden': 'true' } });
  iconWrap.appendChild(buildIcon(step.icon, 22));
  head.append(el('span', { className: 'story-num', text: step.num }), iconWrap);
  const title = el('h3', { className: 'story-card-title', text: step.title });
  const body = el('p', { className: 'story-card-body', text: step.body });
  card.append(head, title, body);
  return card;
}

function buildStorySection(): HTMLElement {
  const section = el('section', {
    className: 'story-section',
    attrs: { 'aria-labelledby': 'story-heading' },
  });
  section.append(
    el('h2', { className: 'section-eyebrow', id: 'story-heading', text: 'How it works' }),
  );
  const track = el('ol', { className: 'story-panels' });
  for (const step of STORY_STEPS) {
    track.append(buildStoryStepCard(step));
  }
  section.append(track);
  return section;
}

function buildOccasionsMarquee(): HTMLElement {
  const section = el('section', {
    className: 'occasions-section',
    attrs: { 'aria-label': 'Supported occasions' },
  });
  const strip = el('div', { className: 'occasion-marquee', attrs: { tabindex: '0' } });
  const track = el('ul', { className: 'occasion-track' });
  for (const occasion of OCCASIONS) {
    const pill = el('li', { className: 'occasion-pill' });
    pill.append(buildIcon(occasionIconName(occasion), 16), el('span', { text: occasion }));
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
    className: 'checks-section',
    attrs: { 'aria-labelledby': 'checks-heading' },
  });
  section.append(
    el('h2', { className: 'section-eyebrow', id: 'checks-heading', text: 'What the crew checks' }),
  );
  const grid = el('ul', { className: 'checks-grid' });
  for (const check of CREW_CHECKS) {
    const item = el('li', { className: 'check-card' });
    const iconBadge = el('span', {
      className: 'check-icon-badge',
      attrs: { 'aria-hidden': 'true' },
    });
    iconBadge.appendChild(buildIcon(check.icon, 20));
    const textWrap = el('div', { className: 'check-copy' });
    textWrap.append(
      el('h3', { className: 'check-title', text: check.title }),
      el('p', { className: 'check-body', text: check.body }),
    );
    item.append(iconBadge, textWrap);
    grid.append(item);
  }
  section.append(grid);
  return section;
}

/**
 * Builds the Utsav landing narrative: 3 numbered steps, block-print dividers,
 * occasion pill marquee, and the 3x2 "What the crew checks" feature grid.
 * @returns Container element mounted below the hero.
 */
export function buildLandingStory(): HTMLElement {
  const wrap = el('div', { className: 'landing-story' });
  wrap.append(
    buildStorySection(),
    buildBlockPrintBorder(),
    buildOccasionsMarquee(),
    buildBlockPrintBorder(),
    buildCrewChecksSection(),
  );
  return wrap;
}
