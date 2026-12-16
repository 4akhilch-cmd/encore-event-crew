/**
 * @module ui/ag1/utsav-icons
 * Safe inline SVG icon builders (`createElementNS`, zero `innerHTML`) for
 * Utsav Schedule, Budget, and Market Check components.
 */
import { buildStrokeSvg } from '../icons';

function makeSvg(size: number, paths: readonly string[]): SVGSVGElement {
  return buildStrokeSvg(paths, { size, className: 'ag1-utsav-icon', strokeWidth: '2' });
}

/** Calendar icon for Schedule date chips. */
export function calendarIcon(): SVGSVGElement {
  return makeSvg(14, [
    'M8 2v4',
    'M16 2v4',
    'M3 10h18',
    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  ]);
}

/** Sparkles icon for Event-day celebration card. */
export function sparklesIcon(): SVGSVGElement {
  return makeSvg(16, [
    'M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z',
    'M5 17l.8 1.8L7.6 19.6l-1.8.8L5 22l-.8-1.6-1.8-.8 1.8-.8z',
  ]);
}

/** Stat card icon (`guest`, `shield`, or `pie`). */
export function statIcon(kind: 'guest' | 'shield' | 'pie'): SVGSVGElement {
  if (kind === 'guest') {
    return makeSvg(16, [
      'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
      'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    ]);
  }
  if (kind === 'shield') {
    return makeSvg(16, ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'M9 12l2 2 4-4']);
  }
  return makeSvg(16, ['M21.21 15.89A10 10 0 1 1 8 2.83', 'M22 12A10 10 0 0 0 12 2v10z']);
}

/** External-link icon for Market check source links. */
export function externalLinkIcon(): SVGSVGElement {
  return makeSvg(13, [
    'M15 3h6v6',
    'M10 14L21 3',
    'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  ]);
}
