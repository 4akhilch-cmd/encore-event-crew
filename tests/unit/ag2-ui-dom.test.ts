import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FinalPlan } from '../../src/core/types';
import { buildHeroVignette, VIGNETTE_DATA } from '../../src/ui/ag2/hero-vignette';
import { buildLandingStory, OCCASIONS } from '../../src/ui/ag2/landing-story';
import { createPaperTrail } from '../../src/ui/ag2/paper-trail';
import { buildPosterPanel, POSTER_TOOL_TAB } from '../../src/ui/ag2/poster';
import { drawEventPoster } from '../../src/ui/ag2/poster-draw';
import { POSTER_THEMES } from '../../src/ui/ag2/poster-layout';
import { createWaitingBar, progressForStage, WAITING_NOTES } from '../../src/ui/ag2/waiting-bar';
import { type FakeElement, installDomMock } from './ag2-dom-mock';

const SAMPLE_PLAN: FinalPlan = {
  input: {
    eventType: 'wedding',
    eventDate: '2027-02-22',
    budget: 600_000,
    guests: 150,
    today: '2026-12-09',
    notes: 'Evening outdoor reception with acoustic band',
  },
  mastermind: { summary: 'Three workstreams.', tasks: [] },
  schedule: [
    { id: 's1', date: '2026-12-15', title: 'Book garden venue', phase: 'planning' },
    { id: 's2', date: '2027-01-10', title: 'Lock caterer', phase: 'booking' },
    { id: 's3', date: '2027-02-15', title: 'Confirm rain canopy', phase: 'final-week' },
  ],
  budget: [],
  checklist: [],
  rounds: { schedule: 0, budget: 1, checklist: 0 },
  repaired: [],
  events: [],
  source: 'ai',
};

describe('ui/ag2 DOM modules', () => {
  let restoreDom: () => void;

  beforeEach(() => {
    restoreDom = installDomMock();
  });

  afterEach(() => {
    restoreDom();
  });

  it('builds hero vignette with exact budget maths and toggles pause/play state', () => {
    const draftTotal = VIGNETTE_DATA.lines.reduce((sum, l) => sum + l.draftAmount, 0);
    const finalTotal = VIGNETTE_DATA.lines.reduce((sum, l) => sum + l.finalAmount, 0);
    expect(draftTotal).toBe(VIGNETTE_DATA.cap + 42_000);
    expect(finalTotal).toBe(VIGNETTE_DATA.cap);

    const vignette = buildHeroVignette() as unknown as FakeElement;
    const btn = vignette.findAll((el) => el.tagName === 'BUTTON')[0];
    expect(btn?.getAttribute('aria-pressed')).toBe('false');
    btn?.click();
    expect(vignette.classList.contains('is-paused')).toBe(true);
    expect(btn?.getAttribute('aria-pressed')).toBe('true');
    expect(btn?.textContent).toBe('Play');
    btn?.click();
    expect(vignette.classList.contains('is-paused')).toBe(false);
    expect(btn?.textContent).toBe('Pause');
  });

  it('builds landing story with 3 panels, cloned marquee track, and 6 check cards', () => {
    const story = buildLandingStory() as unknown as FakeElement;
    expect(story.findAll((el) => el.classList.contains('story-card'))).toHaveLength(3);
    expect(story.findAll((el) => el.classList.contains('occasion-track-clone'))).toHaveLength(1);
    expect(story.findAll((el) => el.classList.contains('occasion-pill'))).toHaveLength(
      OCCASIONS.length,
    );
    expect(story.findAll((el) => el.classList.contains('check-card'))).toHaveLength(6);
  });

  it('updates paper trail stages and workstream round badges across events', () => {
    const trail = createPaperTrail();
    const root = trail.element as unknown as FakeElement;
    trail.update({ agent: 'mastermind', kind: 'plan', message: 'Planned' });
    trail.update({
      agent: 'devils-advocate',
      kind: 'reject',
      workstream: 'budget',
      round: 1,
      message: 'Over budget',
    });
    trail.update({
      agent: 'devils-advocate',
      kind: 'approve',
      workstream: 'schedule',
      round: 1,
      message: 'OK',
    });
    trail.update({
      agent: 'devils-advocate',
      kind: 'repair',
      workstream: 'checklist',
      round: 2,
      message: 'Repaired',
    });
    const badges = root.findAll((el) => el.classList.contains('round-badge'));
    expect(badges[0]?.classList.contains('is-approved')).toBe(true);
    expect(badges[1]?.classList.contains('is-rejected')).toBe(true);
    expect(badges[2]?.classList.contains('is-repaired')).toBe(true);
    trail.finish();
    trail.reset();
    expect(badges[1]?.classList.contains('is-rejected')).toBe(false);
  });

  it('draws event poster on canvas across all 3 themes and handles panel controls', async () => {
    const prevUrl = globalThis.URL;
    const createObjectURL = vi.fn(() => 'blob:poster');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(globalThis, 'URL', {
      value: { createObjectURL, revokeObjectURL },
      configurable: true,
    });
    try {
      expect(POSTER_TOOL_TAB.key).toBe('poster');
      const panel = buildPosterPanel(SAMPLE_PLAN) as unknown as FakeElement;
      const canvas = panel.findAll(
        (el) => el.tagName === 'CANVAS',
      )[0] as unknown as HTMLCanvasElement;
      for (const theme of POSTER_THEMES) {
        drawEventPoster(canvas, SAMPLE_PLAN, { theme, city: 'Hyderabad', startTime: '18:00' });
      }
      const themeBtns = panel.findAll((el) => el.classList.contains('poster-theme-btn'));
      expect(themeBtns).toHaveLength(3);
      themeBtns[1]?.click();
      expect(themeBtns[1]?.getAttribute('aria-pressed')).toBe('true');

      const actionBtns = panel.findAll(
        (el) => el.tagName === 'BUTTON' && !el.classList.contains('poster-theme-btn'),
      );
      actionBtns[0]?.click();
      actionBtns[1]?.click();
      await new Promise((r) => setTimeout(r, 10));
      expect(createObjectURL).toHaveBeenCalled();

      // Test Web Share API path (success + cancelled)
      const prevShare = Object.getOwnPropertyDescriptor(navigator, 'share');
      const prevCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(navigator, 'share', {
        value: vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('abort')),
        configurable: true,
      });
      actionBtns[1]?.click();
      await new Promise((r) => setTimeout(r, 10));
      actionBtns[1]?.click();
      await new Promise((r) => setTimeout(r, 10));
      if (prevShare) Object.defineProperty(navigator, 'share', prevShare);
      else Reflect.deleteProperty(navigator, 'share');
      if (prevCanShare) Object.defineProperty(navigator, 'canShare', prevCanShare);
      else Reflect.deleteProperty(navigator, 'canShare');
    } finally {
      Object.defineProperty(globalThis, 'URL', { value: prevUrl, configurable: true });
    }
  });

  it('runs waiting bar stage progress, skip link, and timer cleanup', () => {
    expect(progressForStage(0, false)).toBe(15);
    expect(progressForStage(3, false)).toBe(85);
    expect(progressForStage(4, false)).toBe(95);
    expect(progressForStage(4, true)).toBe(100);
    expect(WAITING_NOTES.length).toBeGreaterThanOrEqual(4);
    const onSkip = vi.fn();
    const bar = createWaitingBar(onSkip);
    const root = bar.element as unknown as FakeElement;
    bar.start();
    expect(root.classList.contains('is-hidden')).toBe(false);
    bar.setStage(2);
    const skip = root.findAll((el) => el.tagName === 'A')[0];
    skip?.click();
    expect(onSkip).toHaveBeenCalledTimes(1);
    bar.finish();
    expect(root.classList.contains('is-hidden')).toBe(true);
  });
});
