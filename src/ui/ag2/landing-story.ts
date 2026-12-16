/**
 * @module ui/ag2/landing-story
 * Mature Editorial landing sections sitting calmly on warm ivory:
 * 1. Numbered 3-column "How it works" with Cormorant numerals & hairline rules
 * 2. Left-aligned 3x2 "What the crew checks" with 1.25px lotus bullets
 * 3. Static editorial occasion list separated by thin hairlines
 */
import { el } from '../dom';
import { buildLotusBullet, buildLotusDivider } from '../festive';

interface StoryStep {
  readonly num: string;
  readonly title: string;
  readonly body: string;
}

interface CheckCard {
  readonly title: string;
  readonly body: string;
}

const STORY_STEPS: readonly StoryStep[] = [
  {
    num: '01',
    title: 'Share your event',
    body: 'Enter the occasion, date, rupee budget and guest count. Add city or notes if you have them.',
  },
  {
    num: '02',
    title: 'The crew drafts and audits',
    body: 'Sutradhar briefs, Karigar builds in parallel, and Mausi sends back any line that breaks a rule.',
  },
  {
    num: '03',
    title: 'Receive a verified plan',
    body: 'Leave with an exact-sum budget, dated schedule, checklist, and ready-to-share guest pass.',
  },
];

/** Occasions displayed on the calm editorial occasion bar. */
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
  },
  {
    title: 'Dates before the event',
    body: 'No milestone or checklist task is ever scheduled after your event day.',
  },
  {
    title: 'Contingency at least 5%',
    body: 'A safety buffer is enforced so late vendor quotes never break the budget.',
  },
  {
    title: 'Catering per guest',
    body: 'Food and beverage allocations scale realistically with your headcount.',
  },
  {
    title: 'Realistic lead times',
    body: 'Venues, invitations and vendors are booked with adequate runway.',
  },
  {
    title: 'Weather and Plan B',
    body: 'Outdoor events flag rainfall history, canopy backups and contingency tasks.',
  },
];

function buildStoryStepCard(step: StoryStep): HTMLElement {
  const card = el('li', { className: 'story-card' });
  card.append(
    el('span', { className: 'story-num', text: step.num }),
    el('h3', { className: 'story-card-title', text: step.title }),
    el('p', { className: 'story-card-body', text: step.body }),
  );
  return card;
}

function buildStorySection(): HTMLElement {
  const section = el('section', {
    className: 'story-section',
    attrs: { 'aria-labelledby': 'story-heading' },
  });
  section.append(
    el('p', { className: 'step-kicker', text: 'How it works' }),
    el('h2', {
      className: 'editorial-section-title',
      id: 'story-heading',
      text: 'Four calm steps from brief to event day',
    }),
  );
  const track = el('ol', { className: 'story-panels' });
  for (const step of STORY_STEPS) {
    track.append(buildStoryStepCard(step));
  }
  section.append(track);
  return section;
}

function buildOccasionsStrip(): HTMLElement {
  const section = el('section', {
    className: 'occasions-section',
    attrs: { 'aria-label': 'Supported occasions' },
  });
  const strip = el('div', { className: 'occasion-marquee' });
  const track = el('ul', { className: 'occasion-track' });
  for (const occasion of OCCASIONS) {
    const pill = el('li', { className: 'occasion-pill', text: occasion });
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
    el('p', { className: 'step-kicker', text: 'Deterministic verification' }),
    el('h2', {
      className: 'editorial-section-title',
      id: 'checks-heading',
      text: 'What the crew checks before you see a plan',
    }),
  );
  const grid = el('ul', { className: 'checks-grid' });
  for (const check of CREW_CHECKS) {
    const item = el('li', { className: 'check-card' });
    const textWrap = el('div', { className: 'check-copy' });
    textWrap.append(
      el('h3', { className: 'check-title', text: check.title }),
      el('p', { className: 'check-body', text: check.body }),
    );
    item.append(buildLotusBullet(), textWrap);
    grid.append(item);
  }
  section.append(grid);
  return section;
}

/**
 * Builds the Mature Editorial landing narrative: 3 numbered editorial columns,
 * lotus hairline divider, 3x2 rule verification grid, and static occasion list.
 * @returns Container element mounted below the hero.
 */
export function buildLandingStory(): HTMLElement {
  const wrap = el('div', { className: 'landing-story' });
  wrap.append(
    buildStorySection(),
    buildLotusDivider(),
    buildCrewChecksSection(),
    buildOccasionsStrip(),
  );
  return wrap;
}
