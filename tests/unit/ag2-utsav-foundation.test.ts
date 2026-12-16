import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildWordmarkFooter } from '../../src/ui/ag2/footer';
import {
  attachPointerTilt,
  attachSkylineParallax,
  buildBlockPrintBorder,
  buildDiyas,
  buildJaaliCorners,
  buildKalashIcon,
  buildKolamDots,
  buildLotusBullet,
  buildLotusDivider,
  buildMehendiBorder,
  buildMonumentSkyline,
  buildPaisleyWatermark,
  buildRangoliMandala,
  buildStringLights,
  buildTitleFlourish,
  buildToran,
  buildToranLine,
  buildTruckArtBorder,
  buildWaxSeal,
  launchCelebrationBurst,
  MONUMENT_PATHS,
  startDriftingPetals,
} from '../../src/ui/festive';
import { buildAgentAvatar, buildIcon, occasionIconName } from '../../src/ui/icons';
import {
  applyOccasionTheme,
  bindOccasionThemeToForm,
  normalizeOccasionTheme,
} from '../../src/ui/occasion-theme';
import { installDomMock } from './ag2-dom-mock';

describe('Utsav icons, festive SVGs, and occasion themes', () => {
  let restore: () => void;

  beforeEach(() => {
    restore = installDomMock();
  });

  afterEach(() => {
    vi.useRealTimers();
    restore();
  });

  it('builds 1.75px stroke line icons and circular agent avatars via createElementNS', () => {
    const icon = buildIcon('calendar', 18, 'extra');
    expect(icon.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(icon.getAttribute('stroke-width')).toBe('1.75');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.children.length).toBeGreaterThanOrEqual(1);

    const avatar = buildAgentAvatar('mastermind');
    expect(avatar.className).toContain('utsav-avatar-mastermind');
    expect(avatar.children.length).toBe(1);

    expect(occasionIconName('wedding')).toBe('rings');
    expect(occasionIconName('birthday')).toBe('cake');
    expect(occasionIconName('corporate')).toBe('briefcase');
    expect(occasionIconName('conference')).toBe('mic');
    expect(occasionIconName('party')).toBe('music');
    expect(occasionIconName('meetup')).toBe('sparkles');
  });

  it('builds aria-hidden festive SVG patterns (toran, mandala, block-print, lights, diyas)', () => {
    for (const svg of [
      buildToran(),
      buildRangoliMandala(),
      buildBlockPrintBorder(),
      buildTruckArtBorder(),
      buildWaxSeal(),
      buildMonumentSkyline(),
      buildLotusDivider(),
      buildKolamDots(),
      buildToranLine(),
      buildPaisleyWatermark(),
      buildLotusBullet(),
      buildMehendiBorder(),
      buildKalashIcon(),
      buildTitleFlourish(),
      buildStringLights(),
      buildDiyas(),
    ]) {
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.children.length).toBeGreaterThan(0);
    }
    const corners = buildJaaliCorners();
    expect(corners.getAttribute('aria-hidden')).toBe('true');
    expect(corners.children).toHaveLength(4);
    expect(MONUMENT_PATHS).toHaveLength(7);
    const tile = document.createElement('div');
    attachPointerTilt(tile)();
    attachSkylineParallax(tile)();
    const canvas = document.createElement('canvas');
    startDriftingPetals(canvas)();
  });

  it('launches celebration burst and cleans up after 1.25s, skipping on reduced motion', () => {
    vi.useFakeTimers();
    const launched = launchCelebrationBurst();
    expect(launched).toBe(true);
    expect(document.body.children.length).toBe(1);
    vi.advanceTimersByTime(1300);
    expect(document.body.children.length).toBe(0);

    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: {
        setTimeout: globalThis.setTimeout.bind(globalThis),
        matchMedia: () => ({ matches: true }),
      },
      configurable: true,
    });
    expect(launchCelebrationBurst()).toBe(false);
    Object.defineProperty(globalThis, 'window', { value: prevWindow, configurable: true });
  });

  it('normalizes and applies data-occasion on <html> and listens to select changes', () => {
    expect(normalizeOccasionTheme('wedding')).toBe('wedding');
    expect(normalizeOccasionTheme('birthday')).toBe('birthday');
    expect(normalizeOccasionTheme('corporate')).toBe('corporate');
    expect(normalizeOccasionTheme('conference')).toBe('conference');
    expect(normalizeOccasionTheme('party')).toBe('party');
    expect(normalizeOccasionTheme('meetup')).toBe('meetup');
    expect(normalizeOccasionTheme('unknown')).toBe('wedding');

    expect(applyOccasionTheme('birthday')).toBe('birthday');
    expect(document.documentElement.dataset['occasion']).toBe('birthday');

    const select = document.createElement('select');
    select.value = 'corporate';
    const unbind = bindOccasionThemeToForm(select);
    expect(document.documentElement.dataset['occasion']).toBe('corporate');
    select.value = 'party';
    select.dispatchEvent({ type: 'change' } as Event);
    expect(document.documentElement.dataset['occasion']).toBe('party');
    unbind();
    const footer = buildWordmarkFooter();
    expect(footer.tagName).toBe('FOOTER');
    expect(footer.children.length).toBe(4);
  });
});
