/**
 * @module core/event-templates-pro
 * Deterministic milestone and checklist templates for professional, community
 * and general events (`conference`, `corporate`, `meetup`, `other`) plus the
 * unified `EVENT_TEMPLATES` lookup table.
 */
import {
  BIRTHDAY_TEMPLATE,
  makeFullSteps,
  makeShortSteps,
  PARTY_TEMPLATE,
  WEDDING_TEMPLATE,
  type EventTemplate,
} from './event-templates-social';
import type { EventType } from './types';

const CONFERENCE_TEMPLATE: EventTemplate = {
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
};

const CORPORATE_TEMPLATE: EventTemplate = {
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
};

const MEETUP_TEMPLATE: EventTemplate = {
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
};

const OTHER_TEMPLATE: EventTemplate = {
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
};

/** Complete event-type template registry covering all 7 supported event kinds. */
export const EVENT_TEMPLATES: Readonly<Record<EventType, EventTemplate>> = {
  wedding: WEDDING_TEMPLATE,
  birthday: BIRTHDAY_TEMPLATE,
  conference: CONFERENCE_TEMPLATE,
  corporate: CORPORATE_TEMPLATE,
  party: PARTY_TEMPLATE,
  meetup: MEETUP_TEMPLATE,
  other: OTHER_TEMPLATE,
};
