import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCrewChatHandler } from '../../api/crew-chat';
import type { FinalPlan } from '../../src/core/types';
import type { GeminiClient } from '../../src/lib/gemini';
import type { ApiRequest, ApiResponse } from '../../src/lib/http';
import { setActivePlan } from '../../src/ui/ag1/plan-store';
import { createTellCrewBox } from '../../src/ui/ag1/tell-crew';
import { installFakeDom } from './ag1-dom-helper';

function fakeClient(generateJson: GeminiClient['generateJson']): GeminiClient {
  return {
    model: 'm',
    embedModel: 'e',
    generateJson,
    generateGroundedSearch: vi.fn(),
    embedTexts: vi.fn(),
  };
}

function mockReqRes(body: unknown): {
  readonly req: ApiRequest;
  readonly res: ApiResponse;
  readonly getStatus: () => number;
  readonly getJson: () => unknown;
} {
  let payload = '';
  const req: ApiRequest = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    socket: { remoteAddress: '127.0.0.1' },
  };
  const res: ApiResponse = {
    statusCode: 200,
    setHeader: () => undefined,
    end(chunk?: string) {
      if (chunk) payload += chunk;
    },
  };
  return {
    req,
    res,
    getStatus: () => res.statusCode,
    getJson: () => JSON.parse(payload) as unknown,
  };
}

const SAMPLE_PLAN: FinalPlan = {
  input: {
    eventType: 'wedding',
    eventDate: '2027-02-14',
    budget: 800_000,
    guests: 300,
    city: 'Hyderabad',
    venue: 'outdoor',
    today: '2026-12-16',
  },
  mastermind: { summary: 'Wedding plan', tasks: [] },
  schedule: [],
  budget: [
    { category: 'Venue', amount: 200_000, note: 'Lawn' },
    { category: 'Catering', amount: 350_000, note: '300 guests' },
    { category: 'Decor', amount: 200_000, note: 'Stage' },
    { category: 'Contingency', amount: 50_000, note: 'Reserve' },
  ],
  checklist: [],
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'fallback',
};

describe('api/crew-chat', () => {
  it('returns fallback empty fields in extract mode when no Gemini key is configured', async () => {
    const handler = createCrewChatHandler({ getClient: () => null });
    const { req, res, getStatus, getJson } = mockReqRes({
      mode: 'extract',
      text: 'Big wedding in Jaipur',
      today: '2026-12-16',
      alreadyParsed: { eventType: 'wedding' },
    });
    await handler(req, res);
    expect(getStatus()).toBe(200);
    expect(getJson()).toEqual({ source: 'fallback', mode: 'extract', fields: {} });
  });

  it('fills only missing fields from Gemini in extract mode and validates output', async () => {
    const mockClient = fakeClient(
      vi.fn().mockResolvedValue({ eventType: 'birthday', city: 'Jaipur', guests: 120 }),
    );
    const handler = createCrewChatHandler({ getClient: () => mockClient });
    const { req, res, getStatus, getJson } = mockReqRes({
      mode: 'extract',
      text: 'Big wedding in Jaipur for 120',
      today: '2026-12-16',
      alreadyParsed: { eventType: 'wedding' },
    });
    await handler(req, res);
    expect(getStatus()).toBe(200);
    expect(getJson()).toEqual({
      source: 'ai',
      mode: 'extract',
      fields: { city: 'Jaipur', guests: 120 },
    });
  });

  it('returns fallback sentence in explain-whatif mode without key and AI sentence with key', async () => {
    const noKey = createCrewChatHandler({ getClient: () => null });
    const r1 = mockReqRes({
      mode: 'explain-whatif',
      question: 'what if 100 more guests?',
      facts: 'guests 300->400',
      fallbackSentence: 'Fallback explanation.',
    });
    await noKey(r1.req, r1.res);
    expect(r1.getJson()).toEqual({
      source: 'fallback',
      mode: 'explain-whatif',
      sentence: 'Fallback explanation.',
    });

    const mockClient = fakeClient(
      vi.fn().mockResolvedValue({ sentence: 'Adding 100 guests tightens per-guest spend.' }),
    );
    const withKey = createCrewChatHandler({ getClient: () => mockClient });
    const r2 = mockReqRes({
      mode: 'explain-whatif',
      question: 'what if 100 more guests?',
      facts: 'guests 300->400',
      fallbackSentence: 'Fallback explanation.',
    });
    await withKey(r2.req, r2.res);
    expect(r2.getJson()).toEqual({
      source: 'ai',
      mode: 'explain-whatif',
      sentence: 'Adding 100 guests tightens per-guest spend.',
    });
  });

  it('rejects malformed payloads with 400', async () => {
    const handler = createCrewChatHandler({ getClient: () => null });
    const { req, res, getStatus } = mockReqRes({ mode: 'unknown' });
    await handler(req, res);
    expect(getStatus()).toBe(400);
  });

  it('falls back gracefully when Gemini throws or returns out-of-range dates', async () => {
    const throwingClient = fakeClient(vi.fn().mockRejectedValue(new Error('API error')));
    const hErr = createCrewChatHandler({ getClient: () => throwingClient });

    const r1 = mockReqRes({ mode: 'extract', text: 'Wedding in Pune', today: '2026-12-16' });
    await hErr(r1.req, r1.res);
    expect(r1.getJson()).toEqual({ source: 'fallback', mode: 'extract', fields: {} });

    const r2 = mockReqRes({
      mode: 'explain-whatif',
      question: 'what if 50 more guests?',
      facts: 'guests 100->150',
      fallbackSentence: 'Fallback on error.',
    });
    await hErr(r2.req, r2.res);
    expect(r2.getJson()).toEqual({
      source: 'fallback',
      mode: 'explain-whatif',
      sentence: 'Fallback on error.',
    });

    const badDateClient = fakeClient(
      vi.fn().mockResolvedValue({ eventDate: '2020-01-01', city: 'Pune' }),
    );
    const hBad = createCrewChatHandler({ getClient: () => badDateClient });
    const r3 = mockReqRes({ mode: 'extract', text: 'Wedding in Pune', today: '2026-12-16' });
    await hBad(r3.req, r3.res);
    expect(r3.getJson()).toEqual({ source: 'ai', mode: 'extract', fields: { city: 'Pune' } });
  });
});

describe('ui/ag1/tell-crew', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    setActivePlan(null);
    restoreDom?.();
    restoreDom = null;
    vi.restoreAllMocks();
  });

  it('fills form fields from Hinglish sentence and switches to Ask the crew when plan is active', async () => {
    restoreDom = installFakeDom();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ source: 'fallback', mode: 'extract', fields: {} }),
    } as Response);
    const applied = vi.fn();
    const box = createTellCrewBox({ applyParsedFields: applied });
    expect(box.textContent).toContain('Tell the crew about your event');
    expect(box.textContent).toContain('Voice works in Chrome/Edge');

    const textarea = box.querySelector('textarea');
    const btn = box.querySelector('.ag1-crew-go');
    if (!textarea || !btn) throw new Error('Missing crew box controls');
    textarea.value = 'Shaadi in Hyderabad, 300 log, 8 lakh, 14 Feb, garden, 7 pm';
    (btn as HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(applied).toHaveBeenCalledTimes(1);
    });
    expect(box.textContent).toContain('heard: "Hyderabad"');

    setActivePlan(SAMPLE_PLAN);
    expect(box.textContent).toContain('Ask the crew');
    textarea.value = 'what if 100 more guests?';
    (btn as HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(box.textContent).toContain('Re-plan with this');
    });
  });
});
