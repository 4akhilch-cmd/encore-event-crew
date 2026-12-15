/**
 * @module lib/ag1/crew-chat-schemas
 * Strict Zod request/response schemas and Gemini JSON schemas for `/api/crew-chat`.
 */
import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { API, EVENT } from '../../config';
import { EventTypeSchema, VenueTypeSchema } from '../domain-schemas';
import { IsoDateSchema } from '../model-schemas';
import type { ResponseSource } from '../schemas';

const CITY_PATTERN = /^[A-Za-z ]+$/;
const TIME_24H_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Partial fields accepted from either the deterministic parser or Gemini. */
export const PartialBriefFieldsSchema = z.strictObject({
  eventType: EventTypeSchema.optional(),
  eventDate: IsoDateSchema.optional(),
  budget: z.number().int().min(EVENT.minBudget).max(EVENT.maxBudget).optional(),
  guests: z.number().int().min(EVENT.minGuests).max(EVENT.maxGuests).optional(),
  city: z.string().trim().min(1).max(EVENT.maxCityChars).regex(CITY_PATTERN).optional(),
  venue: VenueTypeSchema.optional(),
  startTime: z.string().trim().regex(TIME_24H_PATTERN).optional(),
});

/** Validated partial brief fields. */
export type ValidatedBriefFields = z.infer<typeof PartialBriefFieldsSchema>;

/** Request schema for `/api/crew-chat`. */
export const CrewChatRequestSchema = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('extract'),
    text: z.string().trim().min(1).max(API.maxUserInputChars),
    today: IsoDateSchema,
    alreadyParsed: PartialBriefFieldsSchema.optional(),
  }),
  z.strictObject({
    mode: z.literal('explain-whatif'),
    question: z.string().trim().min(1).max(API.maxUserInputChars),
    facts: z.string().trim().min(1).max(API.maxAnswerChars),
    fallbackSentence: z.string().trim().min(1).max(API.maxAnswerChars),
  }),
]);

/** Parsed `/api/crew-chat` request payload. */
export type CrewChatRequest = z.infer<typeof CrewChatRequestSchema>;

/** Raw Gemini output schema for missing-field extraction. */
export const ExtractModelOutputSchema = z.object({
  eventType: z.string().optional(),
  eventDate: z.string().optional(),
  budget: z.number().optional(),
  guests: z.number().optional(),
  city: z.string().optional(),
  venue: z.string().optional(),
  startTime: z.string().optional(),
});

/** Raw Gemini output schema for a one-sentence what-if explanation. */
export const ExplainModelOutputSchema = z.object({
  sentence: z.string().trim().min(1).max(API.maxAnswerChars),
});

/** Gemini responseSchema for extracting missing brief fields. */
export const EXTRACT_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    eventType: {
      type: Type.STRING,
      enum: ['wedding', 'birthday', 'conference', 'corporate', 'party', 'meetup', 'other'],
    },
    eventDate: { type: Type.STRING },
    budget: { type: Type.INTEGER },
    guests: { type: Type.INTEGER },
    city: { type: Type.STRING },
    venue: { type: Type.STRING, enum: ['indoor', 'outdoor'] },
    startTime: { type: Type.STRING },
  },
};

/** Gemini responseSchema for one-sentence what-if explanation. */
export const EXPLAIN_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    sentence: { type: Type.STRING },
  },
  required: ['sentence'],
};

/** Response payload returned by `/api/crew-chat`. */
export interface CrewChatResponse {
  readonly source: ResponseSource;
  readonly mode: 'extract' | 'explain-whatif';
  readonly fields?: ValidatedBriefFields;
  readonly sentence?: string;
}
