/**
 * @module ui/ag3/icons
 * Crisp, CSP-safe inline SVG icons (`createElementNS`, zero `innerHTML`) for
 * Encore Utsav: Agent room, Cockpit KPIs, Tool tabs, and Guest invitations.
 */

import { buildStrokeSvg } from '../icons';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Supported icon keys for `buildUtsavIcon`. */
export type UtsavIconName =
  | 'arrow-right'
  | 'calendar'
  | 'check'
  | 'checklist'
  | 'clock'
  | 'cloud-rain'
  | 'compass'
  | 'heart-pulse'
  | 'map-pin'
  | 'message-circle'
  | 'shield'
  | 'sparkles'
  | 'store'
  | 'users'
  | 'volume'
  | 'wallet'
  | 'wrench';

const ICON_PATHS: Readonly<Record<UtsavIconName, readonly string[]>> = {
  'arrow-right': ['M5 12h14', 'm13 6 6 6-6 6'],
  calendar: [
    'M8 2v4',
    'M16 2v4',
    'M3 10h18',
    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  ],
  check: ['M20 6 9 17l-5-5'],
  checklist: [
    'M9 6h11',
    'M9 12h11',
    'M9 18h11',
    'm3 6 1.5 1.5L7 5',
    'm3 12 1.5 1.5L7 11',
    'm3 18 1.5 1.5L7 17',
  ],
  clock: ['M12 6v6l4 2', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z'],
  'cloud-rain': [
    'M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2',
    'M8 19v2',
    'M12 19v3',
    'M16 19v2',
  ],
  compass: [
    'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z',
    'm16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3 6.3-2.1Z',
  ],
  'heart-pulse': [
    'M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7 7-7Z',
    'M3.2 12H9l2-3 2 6 2-3h5.8',
  ],
  'map-pin': [
    'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z',
    'M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  ],
  'message-circle': ['M7.9 20A9 9 0 1 0 4 16.1L2 22Z'],
  shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z'],
  sparkles: ['M12 3 9.8 9.8 3 12l6.8 2.2L12 21l2.2-6.8L21 12l-6.8-2.2Z'],
  store: [
    'm2 7 4.4-4.4A2 2 0 0 1 7.8 2h8.4a2 2 0 0 1 1.4.6L22 7',
    'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8',
    'M2 7h20v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Z',
  ],
  users: [
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
    'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    'M22 21v-2a4 4 0 0 0-3-3.9',
    'M16 3.1a4 4 0 0 1 0 7.8',
  ],
  volume: ['M11 5 6 9H2v6h4l5 4V5Z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M19 5a9 9 0 0 1 0 14'],
  wallet: [
    'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1',
    'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4',
  ],
  wrench: [
    'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.7-3.7a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.7 3.7Z',
  ],
};

/**
 * Builds a decorative 24x24 stroke SVG icon using `createElementNS`.
 *
 * @param name - Icon key from `UtsavIconName`.
 * @param className - Optional CSS class for sizing/colouring.
 * @returns Inline SVG element marked `aria-hidden="true"`.
 */
export function buildUtsavIcon(name: UtsavIconName, className = 'utsav-icon'): SVGSVGElement {
  return buildStrokeSvg(ICON_PATHS[name], { className, strokeWidth: '2' });
}

/**
 * Builds a miniature clay diya SVG for the 5-stage Panchayat progress string.
 * CSS lights up `.mela-diya-flame` when the stage is active or completed.
 *
 * @param lit - Whether the diya flame is lit.
 * @returns Decorative SVG element marked `aria-hidden="true"`.
 */
export function buildDiyaSvg(lit: boolean): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', lit ? 'mela-diya mela-diya-lit' : 'mela-diya');
  const flame = document.createElementNS(SVG_NS, 'path');
  flame.setAttribute('class', 'mela-diya-flame');
  flame.setAttribute('d', 'M12 3c2 2.8 3 4.8 3 6.6a3 3 0 0 1-6 0C9 7.8 10 5.8 12 3Z');
  const bowl = document.createElementNS(SVG_NS, 'path');
  bowl.setAttribute('class', 'mela-diya-bowl');
  bowl.setAttribute('d', 'M4 14h16c-.6 3.5-3.8 6-8 6s-7.4-2.5-8-6Z');
  svg.append(flame, bowl);
  return svg;
}

/**
 * Builds an arch-framed decorative icon badge for Mela tool tab headers.
 *
 * @param name - Icon key from `UtsavIconName`.
 * @param accentClass - Colour modifier class (e.g. `mela-arch-peacock`).
 * @returns Span wrapping the icon in a cusped arch frame.
 */
export function buildArchIconBadge(name: UtsavIconName, accentClass: string): HTMLSpanElement {
  const badge = document.createElement('span');
  badge.className = `mela-arch-badge ${accentClass}`;
  badge.setAttribute('aria-hidden', 'true');
  if (typeof document.createElementNS === 'function') {
    badge.append(buildUtsavIcon(name, 'utsav-icon utsav-icon-sm'));
  }
  return badge;
}

/**
 * Builds a delicate gold mandala corner ornament SVG for Indian invitation cards.
 *
 * @param corner - Corner position class suffix (`tl`, `tr`, `bl`, `br`).
 * @returns Decorative SVG element marked `aria-hidden="true"`.
 */
export function buildMandalaCorner(corner: 'tl' | 'tr' | 'bl' | 'br'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `ag3-mandala-corner ag3-mandala-${corner}`);
  const curves = [
    'M4 4h40',
    'M4 4v40',
    'M4 4c10 0 18 8 18 18',
    'M4 12c6 0 12 6 12 12',
    'M12 4c0 6 6 12 12 12',
    'M8 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0',
  ];
  for (const d of curves) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
