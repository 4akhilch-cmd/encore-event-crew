/**
 * @module core/event-templates-social
 * Deterministic milestone and checklist templates for social celebrations
 * (`wedding`, `birthday`, `party`), re-exporting shared template builders.
 */
import {
  makeFullSteps,
  makeShortSteps,
  type EventTemplate,
  type FullStep,
  type NineTitles,
  type ShortStep,
  type SixTitles,
} from './event-template-builders';

export {
  makeFullSteps,
  makeShortSteps,
  type EventTemplate,
  type FullStep,
  type NineTitles,
  type ShortStep,
  type SixTitles,
};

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
