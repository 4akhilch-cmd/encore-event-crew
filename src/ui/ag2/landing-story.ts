/**
 * @module ui/ag2/landing-story
 * Below-the-hero narrative sections: 3-step notebook story panels with
 * hand-drawn illustrations, a washi-tape occasions marquee (DOM-cloned track),
 * and a 6-card "What the crew checks" grid.
 */
import { el } from '../dom';

interface StoryStep {
  readonly num: string;
  readonly title: string;
  readonly body: string;
  readonly img: string;
}

interface CheckCard {
  readonly title: string;
  readonly body: string;
  readonly icon: string;
}

const STORY_STEPS: readonly StoryStep[] = [
  {
    num: '1',
    title: 'Tell us the event',
    body: 'Pick your occasion, date, budget in rupees and guest count. Add optional notes.',
    img: '/illustrations/step-brief.svg',
  },
  {
    num: '2',
    title: 'Watch them argue',
    body: "Workhorse drafts in parallel while Devil's Advocate circles every mistake in red pen.",
    img: '/illustrations/step-argue.svg',
  },
  {
    num: '3',
    title: 'Get a plan that adds up',
    body: 'Walk away with an exact-sum budget, dated timeline, checklist and shareable kit.',
    img: '/illustrations/step-plan.svg',
  },
];

/** Occasions displayed on the washi-tape marquee strip. */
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
    icon: '/illustrations/check-rupee.svg',
  },
  {
    title: 'Dates before the event',
    body: 'No milestone or checklist item is ever scheduled after your event day.',
    icon: '/illustrations/check-calendar.svg',
  },
  {
    title: 'Contingency >= 5%',
    body: 'A safety buffer is enforced so surprise vendor quotes never sink the plan.',
    icon: '/illustrations/check-shield.svg',
  },
  {
    title: 'Catering per guest',
    body: 'Food & beverage allocations scale realistically with your headcount.',
    icon: '/illustrations/check-plate.svg',
  },
  {
    title: 'Realistic lead times',
    body: 'Venues, invites and vendors are booked with enough runway before event day.',
    icon: '/illustrations/check-clock.svg',
  },
  {
    title: 'Weather and Plan B',
    body: 'Outdoor events flag canopy backups and contingency tasks automatically.',
    icon: '/illustrations/check-umbrella.svg',
  },
];

function buildStoryStepCard(step: StoryStep): HTMLElement {
  const card = el('li', { className: 'story-card' });
  const img = el('img', {
    className: 'story-illus',
    attrs: { src: step.img, alt: '', width: '80', height: '64', loading: 'lazy' },
  });
  const title = el('h3', { className: 'story-card-title', text: `${step.num}. ${step.title}` });
  const body = el('p', { className: 'story-card-body', text: step.body });
  card.append(img, title, body);
  return card;
}

function buildStorySection(): HTMLElement {
  const section = el('section', {
    className: 'story-section',
    attrs: { 'aria-labelledby': 'story-heading' },
  });
  section.append(
    el('h2', { className: 'section-eyebrow', id: 'story-heading', text: 'How the notebook works' }),
  );
  const track = el('ol', { className: 'story-panels' });
  STORY_STEPS.forEach((step, idx) => {
    track.append(buildStoryStepCard(step));
    if (idx < STORY_STEPS.length - 1) {
      const arrowWrap = el('li', {
        className: 'story-arrow-wrap',
        attrs: { 'aria-hidden': 'true' },
      });
      arrowWrap.append(
        el('img', {
          className: 'story-arrow',
          attrs: { src: '/illustrations/hand-arrow.svg', alt: '', width: '44', height: '24' },
        }),
      );
      track.append(arrowWrap);
    }
  });
  section.append(track);
  return section;
}

function buildOccasionsMarquee(): HTMLElement {
  const section = el('section', {
    className: 'occasions-section',
    attrs: { 'aria-label': 'Supported occasions' },
  });
  const tape = el('div', { className: 'washi-marquee', attrs: { tabindex: '0' } });
  const track = el('ul', { className: 'washi-track' });
  for (const occasion of OCCASIONS) {
    track.append(el('li', { className: 'washi-item', text: occasion }));
  }
  const clone = track.cloneNode(true) as HTMLUListElement;
  clone.classList.add('washi-track-clone');
  clone.setAttribute('aria-hidden', 'true');
  tape.append(track, clone);
  section.append(tape);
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
    const icon = el('img', {
      className: 'check-icon',
      attrs: { src: check.icon, alt: '', width: '36', height: '36', loading: 'lazy' },
    });
    const textWrap = el('div', { className: 'check-copy' });
    textWrap.append(
      el('h3', { className: 'check-title', text: check.title }),
      el('p', { className: 'check-body', text: check.body }),
    );
    item.append(icon, textWrap);
    grid.append(item);
  }
  section.append(grid);
  return section;
}

/**
 * Builds the U2 landing narrative strip: 3 notebook panels, washi-tape
 * occasions marquee, and the 6-card "What the crew checks" grid.
 * @returns Container element mounted below the hero.
 */
export function buildLandingStory(): HTMLElement {
  const wrap = el('div', { className: 'landing-story' });
  wrap.append(buildStorySection(), buildOccasionsMarquee(), buildCrewChecksSection());
  return wrap;
}
