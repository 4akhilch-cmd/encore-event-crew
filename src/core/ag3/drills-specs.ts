/**
 * @module core/ag3/drills-specs
 * Individual Plan B crisis playbook specifications used by {@link module:core/ag3/drills}.
 */
import type { DrillId } from './drills';

/** Extracted plan financial and context metrics for drill calculations. */
export interface PlanMetrics {
  readonly guests: number;
  readonly city: string;
  readonly eventDate: string;
  readonly eventType: string;
  readonly contingency: number;
  readonly perPlate: number;
  readonly venueAmount: number;
  readonly topVendorAmount: number;
}

/** Internal specification for one Plan B drill. */
export interface DrillSpec {
  readonly id: DrillId;
  readonly title: string;
  readonly trigger: string;
  readonly pattern: RegExp;
  readonly steps: readonly [string, string, string];
  readonly moneyToMove: number;
  readonly beforeLabel: string;
  readonly afterLabel: string;
  readonly message: string;
}

const EXTRA_GUEST_RATIO = 0.2;
const NO_SHOW_RATIO = 0.3;
const FOOD_TOPUP_RATIO = 0.15;
const RAIN_COVER_RATIO = 0.25;
const VENDOR_RUSH_RATIO = 0.2;
const MIN_RAIN_COVER_RS = 15000;
const MIN_GENSET_RS = 8000;
const GENSET_PER_GUEST_RS = 60;
const MIN_DELAY_RS = 3000;
const DELAY_PER_GUEST_RS = 25;
const NO_SHOW_REDUCTION_RATIO = 0.15;

function rainSpec(m: PlanMetrics, venue: string | undefined): DrillSpec {
  return {
    id: 'heavy-rain',
    title: 'Heavy rain hits the venue',
    trigger: 'Forecast > 20 mm or sudden downpour',
    pattern: /venue|lawn|tent|decor|rain|outdoor|ceremony|stage/i,
    steps: [
      'Trigger the waterproof shamiana or move seating into the backup indoor hall.',
      'Elevate all power strips, DJ console, and catering chafers off the ground.',
      'Post two volunteers at the entry with umbrellas and dry mats.',
    ],
    moneyToMove: Math.max(MIN_RAIN_COVER_RS, Math.round(m.venueAmount * RAIN_COVER_RATIO)),
    beforeLabel: `${m.city} (${venue ?? 'open'} setup)`,
    afterLabel: 'Covered hall / waterproof tent active',
    message: `Quick weather update for our ${m.eventType} on ${m.eventDate} in ${m.city}: we have shifted to the covered area so everyone stays dry. Valet and umbrellas are ready at the main gate!`,
  };
}

function powerSpec(m: PlanMetrics): DrillSpec {
  return {
    id: 'power-cut',
    title: 'Power cut during peak hours',
    trigger: 'Grid outage or tripping breaker',
    pattern: /power|gen|light|sound|dj|av|stage|venue/i,
    steps: [
      'Switch immediately to the standby silent DG set and isolate heavy AC loads first.',
      'Keep stage mic, emergency aisle lights, and catering warmers on priority circuit.',
      'Have the electrician inspect main phase load before reconnecting full lighting.',
    ],
    moneyToMove: Math.min(m.contingency, Math.max(MIN_GENSET_RS, m.guests * GENSET_PER_GUEST_RS)),
    beforeLabel: 'Single grid feed',
    afterLabel: 'Standby DG + priority lighting live',
    message: `Crew alert (${m.eventType} ${m.eventDate}): please switch to backup generator circuit #1 immediately — keep sound, stage lights, and buffet warmers prioritised.`,
  };
}

function delaySpec(m: PlanMetrics): DrillSpec {
  return {
    id: 'performer-late',
    title: 'Speaker or performer is 45 min late',
    trigger: 'Traffic delay or flight hold',
    pattern: /keynote|speaker|dj|sangeet|ceremony|session|music|sound/i,
    steps: [
      'Swap the next networking/photo/mixer slot forward so guests stay engaged.',
      'Open tea, coffee, or starter counters 30 minutes early to hold the room.',
      'Brief the MC with two quick interactive filler segments until arrival.',
    ],
    moneyToMove: Math.min(m.contingency, Math.max(MIN_DELAY_RS, m.guests * DELAY_PER_GUEST_RS)),
    beforeLabel: 'Original run sheet (0 min slip)',
    afterLabel: 'Main slot +45 min, mixer moved up',
    message: `Hi everyone! We are kicking off refreshments and photos right now at the ${m.eventType} — the main session starts in 35 minutes. Grab a drink and mingle!`,
  };
}

function noShowSpec(m: PlanMetrics): DrillSpec {
  const noShowGuests = Math.max(1, Math.round(m.guests * (1 - NO_SHOW_RATIO)));
  const savedPlates = Math.round(m.guests * NO_SHOW_REDUCTION_RATIO) * m.perPlate;
  return {
    id: 'no-shows',
    title: '30% guests do not show up',
    trigger: 'Low RSVP turnout or bad traffic',
    pattern: /cater|food|guest|rsvp|seat|buffet|venue/i,
    steps: [
      'Close back rows and tighten seating clusters so the room still feels full and warm.',
      'Hold back 25% of sealed buffet trays and pack surplus safely for local food donation.',
      'Call the caterer 24 h prior if RSVPs dip early to trim plate guarantee.',
    ],
    moneyToMove: 0,
    beforeLabel: `${String(m.guests)} planned guests`,
    afterLabel: `${String(noShowGuests)} attending (~₹${String(savedPlates)} savable if trimmed early)`,
    message: `Hi caterer team, for our ${m.eventDate} ${m.eventType} in ${m.city}, please keep 25% of trays sealed in reserve and arrange clean takeaway containers for surplus food.`,
  };
}

function extraGuestsSpec(m: PlanMetrics): DrillSpec {
  const extraCount = Math.max(1, Math.round(m.guests * EXTRA_GUEST_RATIO));
  return {
    id: 'extra-guests',
    title: '20% extra guests arrive',
    trigger: 'Walk-ins and unannounced +1s',
    pattern: /cater|food|buffet|plate|seat|venue|guest/i,
    steps: [
      `Release the +${String(extraCount)} reserve plates with the caterer at ₹${String(m.perPlate)}/plate.`,
      'Open overflow cocktail tables and move standing bar/starter trays to the perimeter.',
      'Assign one volunteer to greet walk-ins smoothly without bottlenecking check-in.',
    ],
    moneyToMove: extraCount * m.perPlate,
    beforeLabel: `${String(m.guests)} plates planned`,
    afterLabel: `${String(m.guests + extraCount)} plates (+${String(extraCount)} reserve)`,
    message: `Hi caterer team, we have about ${String(extraCount)} extra guests joining our ${m.eventType} on ${m.eventDate}. Please activate our reserve plates immediately.`,
  };
}

function foodOutSpec(m: PlanMetrics): DrillSpec {
  return {
    id: 'food-runs-out',
    title: 'Main dish runs out mid-service',
    trigger: 'Heavy early rush on mains',
    pattern: /cater|food|meal|buffet|din|kitchen/i,
    steps: [
      'Replenish salad, breads, and quick-cook live counter items within 10 minutes.',
      'Place an express bulk order from the pre-shortlisted nearby restaurant backup.',
      'Slow buffet line throughput slightly by refreshing serving spoons and plating neat trays.',
    ],
    moneyToMove: Math.max(1, Math.round(m.guests * FOOD_TOPUP_RATIO)) * m.perPlate,
    beforeLabel: 'Standard buffet stock',
    afterLabel: 'Express backup trays en route',
    message: `Urgent kitchen note (${m.eventType}, ${m.city}): please fire quick-cook mains and confirm our backup restaurant tray pickup within 20 minutes.`,
  };
}

function vendorCancelSpec(m: PlanMetrics): DrillSpec {
  return {
    id: 'vendor-cancels',
    title: 'Key vendor cancels 48 h before',
    trigger: 'Last-minute vendor drop-out',
    pattern: /photo|dj|decor|cater|vendor|book|confirm/i,
    steps: [
      'Call the top two backup vendors from your Vendors tab shortlist immediately.',
      'Release the rush-booking premium from contingency to lock same-week availability.',
      'Send the one-page run sheet and load-in contact so the replacement ramps in 1 hour.',
    ],
    moneyToMove: Math.round(m.topVendorAmount * VENDOR_RUSH_RATIO),
    beforeLabel: 'Primary vendor booked',
    afterLabel: 'Backup vendor locked with rush cover',
    message: `Hi, our primary vendor for a ${String(m.guests)}-guest ${m.eventType} in ${m.city} on ${m.eventDate} had an emergency. Are you available to step in? We can confirm today.`,
  };
}

/**
 * Builds all seven drill specifications for the extracted plan metrics.
 *
 * @param m - Extracted financial and context metrics.
 * @param venue - Optional indoor/outdoor venue preference.
 * @returns Ordered list of seven {@link DrillSpec} entries.
 */
export function buildAllDrillSpecs(
  m: PlanMetrics,
  venue: string | undefined,
): readonly DrillSpec[] {
  return [
    rainSpec(m, venue),
    powerSpec(m),
    delaySpec(m),
    noShowSpec(m),
    extraGuestsSpec(m),
    foodOutSpec(m),
    vendorCancelSpec(m),
  ];
}
