/**
 * @module core/event-templates-social
 * Deterministic milestone and checklist templates for social celebrations
 * (`wedding`, `birthday`, `party`) plus shared step builders.
 */
import { BASELINE_TIMING } from '../config';
import type { SchedulePhase } from './types';

/** Fixed 9-milestone tuple for standard lead-time schedules (`>= 14` days). */
export type NineTitles = readonly [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

/** Fixed 6-milestone tuple for short-notice compressed schedules (`< 14` days). */
export type SixTitles = readonly [string, string, string, string, string, string];

/** One milestone placement rule for standard-lead events. */
export interface FullStep {
  readonly phase: SchedulePhase;
  readonly title: string;
  readonly offset: (leadDays: number) => number;
}

/** One proportional milestone placement rule for short-notice events. */
export interface ShortStep {
  readonly fraction: number;
  readonly phase: SchedulePhase;
  readonly title: string;
}

/** Event-type template containing full milestones, compressed milestones and checklist tasks. */
export interface EventTemplate {
  readonly fullSteps: readonly FullStep[];
  readonly shortSteps: readonly ShortStep[];
  readonly checklist: readonly string[];
}

/**
 * Binds 9 event-specific milestone titles to lead-time offsets and schedule phases.
 *
 * @param titles - Nine ordered milestone titles for standard lead windows.
 * @returns Ordered `FullStep` descriptors across all four schedule phases.
 */
export function makeFullSteps(titles: NineTitles): readonly FullStep[] {
  const f = BASELINE_TIMING.fullPreWindowFractions;
  const pre =
    (fraction: number) =>
    (lead: number): number =>
      Math.round((lead - BASELINE_TIMING.finalWeekDays) * fraction);
  return [
    { phase: 'planning', title: titles[0], offset: pre(f[0]) },
    { phase: 'planning', title: titles[1], offset: pre(f[1]) },
    { phase: 'booking', title: titles[2], offset: pre(f[2]) },
    { phase: 'booking', title: titles[3], offset: pre(f[3]) },
    { phase: 'booking', title: titles[4], offset: pre(f[4]) },
    { phase: 'booking', title: titles[5], offset: pre(f[5]) },
    {
      phase: 'final-week',
      title: titles[6],
      offset: (lead) => lead - BASELINE_TIMING.finalWeekDays,
    },
    {
      phase: 'final-week',
      title: titles[7],
      offset: (lead) => lead - BASELINE_TIMING.finalCheckDays,
    },
    { phase: 'event-day', title: titles[8], offset: (lead) => lead },
  ];
}

/**
 * Binds 6 compressed milestone titles for short-notice events (`< 14` days away).
 *
 * @param titles - Six ordered rapid-execution milestone titles.
 * @returns Ordered `ShortStep` descriptors spanning `0` to `1` of lead time.
 */
export function makeShortSteps(titles: SixTitles): readonly ShortStep[] {
  const f = BASELINE_TIMING.shortLeadFractions;
  return [
    { fraction: f[0], phase: 'planning', title: titles[0] },
    { fraction: f[1], phase: 'booking', title: titles[1] },
    { fraction: f[2], phase: 'booking', title: titles[2] },
    { fraction: f[3], phase: 'booking', title: titles[3] },
    { fraction: f[4], phase: 'final-week', title: titles[4] },
    { fraction: f[5], phase: 'event-day', title: titles[5] },
  ];
}

/** Deterministic template for Indian and destination weddings. */
export const WEDDING_TEMPLATE: EventTemplate = {
  fullSteps: makeFullSteps([
    'Lock wedding vision, guest list & budget split',
    'Book wedding venue & ceremonial hall',
    'Confirm wedding caterer & tasting menu',
    'Book mehendi artist & sangeet performers',
    'Finalize floral decor, mandap & photography crew',
    'Send wedding invitations & open RSVP tracker',
    'Lock final guest headcount & seating chart',
    'Run rehearsal walkthrough & vendor arrival check',
    'Wedding day ceremonies & reception execution',
  ]),
  shortSteps: makeShortSteps([
    'Lock rapid wedding guest list & budget split',
    'Confirm wedding venue & catering contract',
    'Book mehendi artist, decor & photographer',
    'Dispatch digital wedding invites & collect RSVPs',
    'Confirm final headcount & ceremony run-sheet',
    'Wedding day ceremonies & reception execution',
  ]),
  checklist: [
    'Sign venue contract and pay booking deposit',
    'Complete catering tasting and lock dietary menu',
    'Book mehendi artist and confirm bridal slot',
    'Approve stage, mandap and table floral layout',
    'Share must-have shot list with photographer',
    'Book sangeet DJ, sound system and microphones',
    'Send invitations with venue map and dress code',
    'Arrange out-of-town guest rooms and shuttle',
    'Confirm bridal and family outfit fittings',
    'Prepare vendor payment envelopes and emergency kit',
    'Share final headcount with caterer and venue',
    'Distribute hour-by-hour wedding day cue sheet',
  ],
};

/** Deterministic template for birthday celebrations. */
export const BIRTHDAY_TEMPLATE: EventTemplate = {
  fullSteps: makeFullSteps([
    'Set birthday theme, guest list & budget plan',
    'Reserve party venue & private dining space',
    'Order custom birthday cake & catering menu',
    'Book DJ, games host & photographer',
    'Send birthday invitations & dietary poll',
    'Order return gifts, balloons & table decor',
    'Confirm final RSVP headcount with caterer',
    'Verify cake delivery, playlist & AV check',
    'Birthday celebration & cake-cutting day',
  ]),
  shortSteps: makeShortSteps([
    'Set birthday theme, guest count & budget',
    'Book party venue & confirm catering menu',
    'Order custom birthday cake & table decor',
    'Send digital invites & gather quick RSVPs',
    'Confirm headcount, playlist & return gifts',
    'Birthday celebration & cake-cutting day',
  ]),
  checklist: [
    'Confirm venue reservation and setup window',
    'Order custom birthday cake with flavour and topper',
    'Finalize finger-food and main catering menu',
    'Curate party music playlist and test speakers',
    'Send invitations and track guest RSVPs',
    'Purchase balloons, backdrop and table centrepieces',
    'Assemble return-gift bags for guests',
    'Book photographer or designate photo corner',
    'Note allergies and kids menu counts for caterer',
    'Pack candles, lighter, cake knife and napkins',
    'Confirm final headcount and delivery times',
    'Arrive early for decor setup and sound check',
  ],
};

/** Deterministic template for social parties. */
export const PARTY_TEMPLATE: EventTemplate = {
  fullSteps: makeFullSteps([
    'Lock party vibe, guest list & rupee budget',
    'Book party venue & confirm sound curfew rules',
    'Hire caterer, beverage bar & service staff',
    'Book DJ, lighting rig & dance-floor setup',
    'Send party invites & track RSVP responses',
    'Order lounge decor, props & photo-booth kit',
    'Confirm final guest headcount & menu quantities',
    'Run sound check, lighting test & bar stock check',
    'Party night hosting & wrap-up',
  ]),
  shortSteps: makeShortSteps([
    'Set party guest count, vibe & budget split',
    'Book venue & confirm food and beverage menu',
    'Book DJ, speakers & party lighting setup',
    'Blast digital invites & collect quick RSVPs',
    'Lock final headcount, ice & bar supplies',
    'Party night hosting & wrap-up',
  ]),
  checklist: [
    'Reserve venue and verify music curfew timing',
    'Confirm appetiser, dinner and mocktail/bar menu',
    'Book DJ and share genre preferences',
    'Arrange mood lighting and photo-booth backdrop',
    'Send invitations with entry and parking details',
    'Check dietary restrictions among attending guests',
    'Order ice, glassware, napkins and serving trays',
    'Set up coat/bag drop and welcome check-in table',
    'Confirm late-night cab pickup zone for guests',
    'Verify backup playlist on offline phone or laptop',
    'Give final guest count to catering team',
    'Complete pre-doors sound and lighting check',
  ],
};
