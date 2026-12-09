/**
 * @module lib/gemini-schemas
 * Structured JSON `Schema` objects passed to Gemini `responseSchema` for
 * Mastermind, Workhorse (schedule, budget, checklist), and Devil's Advocate.
 */
import { Type, type Schema } from '@google/genai';

/** Gemini response schema for Mastermind plan breakdown. */
export const MASTERMIND_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['summary', 'tasks'],
  properties: {
    summary: { type: Type.STRING },
    tasks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['workstream', 'title', 'instructions'],
        properties: {
          workstream: { type: Type.STRING, enum: ['schedule', 'budget', 'checklist'] },
          title: { type: Type.STRING },
          instructions: { type: Type.STRING },
        },
      },
    },
  },
};

/** Gemini response schema for Workhorse schedule milestones. */
export const WORKHORSE_SCHEDULE_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['items'],
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['date', 'title', 'phase'],
        properties: {
          date: { type: Type.STRING },
          title: { type: Type.STRING },
          phase: { type: Type.STRING, enum: ['planning', 'booking', 'final-week', 'event-day'] },
        },
      },
    },
  },
};

/** Gemini response schema for Workhorse budget lines. */
export const WORKHORSE_BUDGET_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['lines'],
  properties: {
    lines: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['category', 'amount', 'note'],
        properties: {
          category: { type: Type.STRING },
          amount: { type: Type.NUMBER },
          note: { type: Type.STRING },
        },
      },
    },
  },
};

/** Gemini response schema for Workhorse checklist items. */
export const WORKHORSE_CHECKLIST_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['items'],
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['text', 'dueDate'],
        properties: {
          text: { type: Type.STRING },
          dueDate: { type: Type.STRING },
        },
      },
    },
  },
};

/** Gemini response schema for Devil's Advocate critic issues. */
export const CRITIC_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['issues'],
  properties: {
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['message', 'blocking'],
        properties: {
          message: { type: Type.STRING },
          blocking: { type: Type.BOOLEAN },
        },
      },
    },
  },
};
