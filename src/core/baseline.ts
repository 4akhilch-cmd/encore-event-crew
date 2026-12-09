/**
 * @module core/baseline
 * Deterministic fallback planner that produces a complete, rule-compliant
 * Mastermind breakdown and Workhorse deliverables without calling Gemini.
 */
import { BUDGET_SHARES, EVENT } from '../config';
import { addDays, daysBetween } from './dates';
import type {
  Artifact,
  BudgetLine,
  ChecklistItem,
  EventInput,
  EventType,
  MastermindPlan,
  ScheduleItem,
  SchedulePhase,
  Workstream,
} from './types';

const INR_FORMATTER = new Intl.NumberFormat('en-IN');
const FINAL_WEEK_DAYS = 7;
const FINAL_CHECK_DAYS = 2;
const PERCENT_SCALE = 100;

type NineStrings = readonly [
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
type SixStrings = readonly [string, string, string, string, string, string];

interface FullStep {
  readonly phase: SchedulePhase;
  readonly title: string;
  readonly offset: (leadDays: number) => number;
}

interface ShortStep {
  readonly fraction: number;
  readonly phase: SchedulePhase;
  readonly title: string;
}

interface EventContent {
  readonly fullSteps: readonly FullStep[];
  readonly shortSteps: readonly ShortStep[];
  readonly checklist: readonly string[];
}

/** Binds 9 event-specific milestone titles to lead-time offsets and schedule phases. */
function makeFullSteps(titles: NineStrings): readonly FullStep[] {
  const pre =
    (fraction: number) =>
    (lead: number): number =>
      Math.round((lead - FINAL_WEEK_DAYS) * fraction);
  return [
    { phase: 'planning', title: titles[0], offset: () => 0 },
    { phase: 'planning', title: titles[1], offset: pre(0.2) },
    { phase: 'booking', title: titles[2], offset: pre(0.4) },
    { phase: 'booking', title: titles[3], offset: pre(0.6) },
    { phase: 'booking', title: titles[4], offset: pre(0.8) },
    { phase: 'booking', title: titles[5], offset: pre(0.95) },
    { phase: 'final-week', title: titles[6], offset: (lead) => lead - FINAL_WEEK_DAYS },
    { phase: 'final-week', title: titles[7], offset: (lead) => lead - FINAL_CHECK_DAYS },
    { phase: 'event-day', title: titles[8], offset: (lead) => lead },
  ];
}

/** Binds 6 compressed milestone titles for short-notice events (< 14 days away). */
function makeShortSteps(titles: SixStrings): readonly ShortStep[] {
  return [
    { fraction: 0, phase: 'planning', title: titles[0] },
    { fraction: 0.2, phase: 'booking', title: titles[1] },
    { fraction: 0.4, phase: 'booking', title: titles[2] },
    { fraction: 0.65, phase: 'booking', title: titles[3] },
    { fraction: 0.85, phase: 'final-week', title: titles[4] },
    { fraction: 1, phase: 'event-day', title: titles[5] },
  ];
}

const EVENT_CONTENT: Readonly<Record<EventType, EventContent>> = {
  wedding: {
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
  },
  birthday: {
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
  },
  conference: {
    fullSteps: makeFullSteps([
      'Define conference tracks, capacity & budget',
      'Book convention venue & breakout rooms',
      'Open speaker CFP & confirm keynote lineup',
      'Contract AV production, stage & live-stream crew',
      'Launch ticket registration & conference website',
      'Confirm catering breaks & sponsor booths',
      'Lock attendee headcount, badges & slide decks',
      'Run on-site AV rehearsal & Wi-Fi load test',
      'Conference day keynotes, tracks & networking',
    ]),
    shortSteps: makeShortSteps([
      'Lock conference agenda, capacity & budget',
      'Secure auditorium venue & catering package',
      'Open speaker CFP & finalize talk schedule',
      'Publish registration page & invite attendees',
      'Collect speaker slides, print badges & test AV',
      'Conference day keynotes, tracks & networking',
    ]),
    checklist: [
      'Sign auditorium and breakout room agreement',
      'Publish speaker CFP and review talk submissions',
      'Confirm keynote speakers and travel logistics',
      'Book stage AV, lapel mics and projector backups',
      'Finalize breakfast, lunch and coffee break menus',
      'Open attendee registration and confirmation emails',
      'Print attendee name badges, lanyards and signage',
      'Verify venue Wi-Fi bandwidth and power strips',
      'Collect final presentation decks from all speakers',
      'Brief registration desk volunteers and track hosts',
      'Share final attendee headcount with catering team',
      'Conduct full stage sound and lighting check',
    ],
  },
  corporate: {
    fullSteps: makeFullSteps([
      'Align executive objectives, attendee list & budget',
      'Reserve corporate venue & boardroom spaces',
      'Confirm catering package & AV production partner',
      'Finalize leadership agenda & keynote speakers',
      'Send calendar invitations & dietary survey',
      'Order branded signage, badges & welcome kits',
      'Lock final attendance & seating arrangement',
      'Complete AV dry-run & security desk briefing',
      'Corporate event execution & networking reception',
    ]),
    shortSteps: makeShortSteps([
      'Align corporate agenda, guest list & budget',
      'Book corporate venue, catering & AV setup',
      'Confirm leadership speakers & run-of-show',
      'Dispatch calendar invites & dietary survey',
      'Verify slide decks, badges & final headcount',
      'Corporate event execution & networking reception',
    ]),
    checklist: [
      'Approve event brief and budget with stakeholders',
      'Book venue with podium, stage and reception area',
      'Contract corporate caterer for meals and refreshments',
      'Test presentation clickers, mics and video playback',
      'Send formal calendar invites and track RSVPs',
      'Collect dietary preferences and accessibility needs',
      'Prepare branded welcome signage and name badges',
      'Submit guest list to building security reception',
      'Compile executive slide decks into one master deck',
      'Arrange transport and parking passes for VIPs',
      'Confirm final catering headcount and service times',
      'Prepare post-event feedback survey link',
    ],
  },
  party: {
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
  },
  meetup: {
    fullSteps: makeFullSteps([
      'Pick meetup topic, capacity & budget plan',
      'Confirm host venue, chairs & projector access',
      'Line up community speakers & lightning talks',
      'Order snacks, beverages & meetup swag stickers',
      'Publish meetup page & open attendee RSVPs',
      'Send reminder message & confirm waitlist',
      'Lock expected turnout & catering quantities',
      'Test projector dongles, mics & check-in sheet',
      'Meetup talks, Q&A & community networking',
    ]),
    shortSteps: makeShortSteps([
      'Pick meetup topic, capacity & budget split',
      'Secure host space & confirm snack catering',
      'Confirm lightning-talk speakers & run order',
      'Publish event page & invite community members',
      'Confirm RSVP turnout, name tags & AV adapters',
      'Meetup talks, Q&A & community networking',
    ]),
    checklist: [
      'Confirm host venue capacity and after-hours access',
      'Line up two or three community talk speakers',
      'Publish RSVP page with venue directions',
      'Order snacks, finger food and cold beverages',
      'Test projector, HDMI/USB-C adapters and microphone',
      'Buy stick-on name tags and thick markers',
      'Order community stickers or small swag items',
      'Share visitor list with building reception desk',
      'Collect speaker slide links before event day',
      'Send 48-hour RSVP reminder to cut no-shows',
      'Arrange chairs and networking snack tables',
      'Prepare quick welcome slide and Wi-Fi sign',
    ],
  },
  other: {
    fullSteps: makeFullSteps([
      'Define event goals, guest list & budget split',
      'Book primary venue & confirm floor layout',
      'Contract catering team & core equipment vendors',
      'Finalize programme agenda & entertainment',
      'Send guest invitations & open RSVP tracking',
      'Arrange decor, signage & guest logistics',
      'Confirm final headcount with caterer & venue',
      'Conduct on-site walkthrough & equipment check',
      'Event-day hosting, execution & closeout',
    ]),
    shortSteps: makeShortSteps([
      'Define event scope, guest count & budget',
      'Confirm venue availability & catering menu',
      'Book audio-visual gear, decor & entertainment',
      'Send invitations & collect guest RSVPs',
      'Confirm final headcount & day-of run-sheet',
      'Event-day hosting, execution & closeout',
    ]),
    checklist: [
      'Sign venue booking agreement and confirm hours',
      'Select catering menu covering vegetarian and allergies',
      'Draft hour-by-hour event programme run-sheet',
      'Book audio, display and lighting equipment',
      'Send invitations and log RSVP confirmations',
      'Plan seating, registration desk and wayfinding signs',
      'Confirm parking, accessibility and restroom access',
      'Assign day-of point people for vendors and guests',
      'Prepare contingency kit with tape, cords and first aid',
      'Reconfirm delivery windows with every vendor',
      'Lock final guest headcount with catering lead',
      'Run pre-opening walkthrough one hour before doors',
    ],
  },
};

/** Formats an integer rupee value using `en-IN` grouping (lakhs/crores). */
function formatInr(amount: number): string {
  return INR_FORMATTER.format(Math.round(amount));
}

/** Produces a short category note mentioning per-guest or percentage context. */
function buildBudgetNote(category: string, amount: number, guests: number, share: number): string {
  const perGuest = Math.round(amount / Math.max(1, guests));
  const pct = String(Math.round(share * PERCENT_SCALE));
  if (category === EVENT.cateringCategory) {
    return `₹${formatInr(perGuest)} per guest`;
  }
  if (category === EVENT.contingencyCategory) {
    return `${pct}% reserve buffer`;
  }
  return `₹${formatInr(perGuest)} per guest (${pct}% share)`;
}

/** Builds the deterministic Mastermind breakdown with real lead-time and per-guest figures. */
export function baselineMastermind(input: EventInput): MastermindPlan {
  const leadDays = Math.max(0, daysBetween(input.today, input.eventDate));
  const perGuest = Math.round(input.budget / Math.max(1, input.guests));
  const daysText = String(leadDays);
  const guestsText = String(input.guests);
  const perGuestText = `₹${formatInr(perGuest)}`;
  return {
    summary: `Plan a ${guestsText}-guest ${input.eventType} in ${daysText} days on ₹${formatInr(input.budget)} (${perGuestText} per guest).`,
    tasks: [
      {
        id: 'task-schedule',
        workstream: 'schedule',
        title: 'Build milestone timeline',
        instructions: `Sequence ${input.eventType} milestones across ${daysText} days (${input.today} to ${input.eventDate}) for ${guestsText} guests at ${perGuestText} per guest.`,
      },
      {
        id: 'task-budget',
        workstream: 'budget',
        title: 'Allocate rupee budget',
        instructions: `Split ₹${formatInr(input.budget)} (${perGuestText} per guest, ${daysText} days lead time) across ${input.eventType} categories with ≥5% contingency.`,
      },
      {
        id: 'task-checklist',
        workstream: 'checklist',
        title: 'Compile action checklist',
        instructions: `Create ${input.eventType} tasks over ${daysText} days for ${guestsText} guests (${perGuestText} per guest), all due by ${input.eventDate}.`,
      },
    ],
  };
}

/** Builds deterministic schedule milestones scaled or compressed to the available lead time. */
function buildBaselineSchedule(input: EventInput): readonly ScheduleItem[] {
  const leadDays = Math.max(0, daysBetween(input.today, input.eventDate));
  const content = EVENT_CONTENT[input.eventType];
  if (leadDays < EVENT.shortNoticeDays) {
    return content.shortSteps.map((step, idx) => ({
      id: `sched-${String(idx + 1)}`,
      date: addDays(input.today, Math.round(leadDays * step.fraction)),
      title: step.title,
      phase: step.phase,
    }));
  }
  return content.fullSteps.map((step, idx) => ({
    id: `sched-${String(idx + 1)}`,
    date: addDays(input.today, step.offset(leadDays)),
    title: step.title,
    phase: step.phase,
  }));
}

/** Builds deterministic integer-rupee budget lines whose sum equals `input.budget` exactly. */
function buildBaselineBudget(input: EventInput): readonly BudgetLine[] {
  const entries = Object.entries(BUDGET_SHARES[input.eventType]);
  let allocated = 0;
  return entries.map(([category, share], idx) => {
    const isLast = idx === entries.length - 1;
    const amount = isLast ? input.budget - allocated : Math.round(input.budget * share);
    allocated += amount;
    return {
      category,
      amount,
      note: buildBudgetNote(category, amount, input.guests, share),
    };
  });
}

/** Builds 12 event-type-specific checklist items with monotonic due dates in `[today, eventDate]`. */
function buildBaselineChecklist(input: EventInput): readonly ChecklistItem[] {
  const leadDays = Math.max(0, daysBetween(input.today, input.eventDate));
  const texts = EVENT_CONTENT[input.eventType].checklist;
  const count = texts.length;
  return texts.map((text, idx) => ({
    id: `check-${String(idx + 1)}`,
    text,
    dueDate: addDays(input.today, Math.round(leadDays * ((idx + 1) / count))),
  }));
}

/** Builds a deterministic Workhorse deliverable (`schedule`, `budget` or `checklist`). */
export function baselineArtifact(input: EventInput, workstream: Workstream): Artifact {
  if (workstream === 'schedule') {
    return { workstream: 'schedule', items: buildBaselineSchedule(input) };
  }
  if (workstream === 'budget') {
    return { workstream: 'budget', lines: buildBaselineBudget(input) };
  }
  return { workstream: 'checklist', items: buildBaselineChecklist(input) };
}
