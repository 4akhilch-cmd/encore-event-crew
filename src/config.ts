/**
 * @module config
 * Every tunable constant lives here, so no other file has magic numbers.
 */

/** Server-side API, Gemini, cache, rate-limit and sanitisation constants. */
export const API = {
  geminiApiVersion: 'v1beta',
  defaultModel: 'gemini-flash-lite-latest',
  defaultFallbackModel: 'gemini-flash-lite-latest',
  defaultEmbedModel: 'gemini-embedding-001',
  maxBodyBytes: 16 * 1024,
  rateLimitMaxRequests: 60,
  rateLimitWindowMs: 60_000,
  rateLimitMaxIps: 1000,
  geminiTimeoutMs: 10_000,
  retryDelayMs: 250,
  retryableStatuses: [429, 503],
  cacheTtlMs: 3_600_000,
  cacheMaxEntries: 200,
  maxUserInputChars: 500,
  maxLabelChars: 120,
  maxAnswerChars: 600,
  temperature: 0.4,
} as const;

/** App identity shown in the UI. Rename per hackathon. */
export const APP = {
  name: 'Encore',
  tagline: "Three AI agents plan your event and check each other's work",
} as const;

/** Budget share per category (fractions summing to 1) for each event type. */
export const BUDGET_SHARES = {
  wedding: {
    Venue: 0.25,
    Catering: 0.35,
    Decor: 0.12,
    Entertainment: 0.1,
    Photography: 0.08,
    Logistics: 0.04,
    Contingency: 0.06,
  },
  birthday: {
    Venue: 0.2,
    Catering: 0.4,
    Decor: 0.15,
    Entertainment: 0.12,
    Photography: 0.05,
    Contingency: 0.08,
  },
  conference: {
    Venue: 0.3,
    Catering: 0.25,
    'AV & tech': 0.15,
    Marketing: 0.1,
    Speakers: 0.08,
    Logistics: 0.05,
    Contingency: 0.07,
  },
  corporate: {
    Venue: 0.28,
    Catering: 0.32,
    'AV & tech': 0.12,
    Entertainment: 0.1,
    Logistics: 0.08,
    Contingency: 0.1,
  },
  party: { Venue: 0.2, Catering: 0.4, Decor: 0.12, Entertainment: 0.18, Contingency: 0.1 },
  meetup: {
    Venue: 0.25,
    Catering: 0.35,
    'AV & tech': 0.15,
    Marketing: 0.1,
    Swag: 0.07,
    Contingency: 0.08,
  },
  other: {
    Venue: 0.25,
    Catering: 0.35,
    Decor: 0.1,
    Entertainment: 0.1,
    Logistics: 0.1,
    Contingency: 0.1,
  },
} as const;

/** Minimum realistic catering spend per guest, in rupees, per event type. */
export const MIN_CATERING_PER_GUEST = {
  wedding: 800,
  birthday: 300,
  conference: 400,
  corporate: 600,
  party: 350,
  meetup: 150,
  other: 300,
} as const;

/** Event-planning limits and rule thresholds (SPEC section 7). */
export const EVENT = {
  minBudget: 1_000,
  maxBudget: 100_000_000,
  minGuests: 1,
  maxGuests: 10_000,
  maxYearsAhead: 3,
  maxNotesChars: 300,
  maxCityChars: 60,
  maxTextChars: 160,
  maxScheduleItems: 20,
  maxBudgetLines: 12,
  maxChecklistItems: 25,
  minChecklistItems: 10,
  minScheduleItems: 6,
  maxAiIssues: 3,
  maxFeedbackIssues: 20,
  maxRevisionRounds: 2,
  workstreamCount: 3,
  minContingencyShare: 0.05,
  budgetToleranceRupees: 1,
  shortNoticeDays: 14,
  todayClampDays: 1,
  cateringCategory: 'Catering',
  contingencyCategory: 'Contingency',
} as const;

/** UTC calendar arithmetic constants shared across core date and repair modules. */
export const CORE_TIME = {
  msPerSecond: 1_000,
  msPerDay: 86_400_000,
  isoDateLength: 10,
  fallbackToday: '2026-01-01',
} as const;

/** Locale and percentage formatting constants used by core rules and notes. */
export const CORE_FORMAT = {
  locale: 'en-IN',
  percentScale: 100,
  base36Radix: 36,
} as const;

/** Standard HTTP status codes used by API route factories and error classifiers. */
export const HTTP_STATUS = {
  ok: 200,
  badRequest: 400,
  methodNotAllowed: 405,
  payloadTooLarge: 413,
  unsupportedMediaType: 415,
  tooManyRequests: 429,
  internalServerError: 500,
  minValid: 100,
  maxValid: 599,
} as const;

/** Target item-count ranges embedded in Workhorse prompts. */
export const PROMPT_TARGETS = {
  scheduleMin: 6,
  scheduleMax: 8,
  budgetMin: 5,
  budgetMax: 7,
  checklistMin: 10,
  checklistMax: 14,
} as const;

/** Deterministic schedule placement offsets and lead-time fractions for baseline plans. */
export const BASELINE_TIMING = {
  finalWeekDays: 7,
  finalCheckDays: 2,
  fullPreWindowFractions: [0, 0.2, 0.4, 0.6, 0.8, 0.95],
  shortLeadFractions: [0, 0.2, 0.4, 0.65, 0.85, 1],
} as const;

/** Deterministic budget repair slot limits and default fallback weights. */
export const REPAIR_CONFIG = {
  reservedBudgetSlots: 2,
  defaultSlotWeight: 1,
} as const;

/** Twenty major Indian cities (Pune first) offered as quick-pick chips, autocomplete, and parser targets. */
export const INDIAN_CITIES = [
  'Pune',
  'Mumbai',
  'Hyderabad',
  'Bengaluru',
  'Delhi',
  'Chennai',
  'Kolkata',
  'Jaipur',
  'Ahmedabad',
  'Nagpur',
  'Nashik',
  'Goa',
  'Lucknow',
  'Kochi',
  'Chandigarh',
  'Indore',
  'Surat',
  'Aurangabad (Chh. Sambhajinagar)',
  'Kolhapur',
  'Visakhapatnam',
] as const;

/** Optional-field defaults for the one-click example preset. */
export const EXAMPLE_EXTRAS = {
  city: 'Hyderabad',
  venue: 'outdoor' as const,
  startTime: '18:00',
} as const;
