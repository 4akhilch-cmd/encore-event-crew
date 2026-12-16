/**
 * @module ui/ag2/craft-ornaments
 * Quiet Luxury Mela faint SVG craft details (all ink/antique gold at 6-14% opacity,
 * aria-hidden, drawn in code via createElementNS): jaali corner brackets, lotus
 * hairline divider, kolam dot-grid, fine toran line, paisley watermark, lotus bullet.
 */
import { el } from '../dom';

const SVG_NS = 'http://www.w3.org/2000/svg';

function strokeSvg(
  viewBox: string,
  className: string,
  paths: readonly string[],
  strokeWidth = '1.25',
): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', strokeWidth);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

/** Build thin antique-gold L-shaped jaali lattice corner brackets for a key card. */
export function buildJaaliCorners(className = 'craft-jaali-corners'): HTMLElement {
  const wrap = el('div', { className, attrs: { 'aria-hidden': 'true' } });
  const cornerPaths = ['M2 26 V4 H26', 'M7 22 V9 H22', 'M13 13 L17 9 L21 13 L17 17 Z'];
  for (const pos of ['tl', 'tr', 'bl', 'br']) {
    wrap.appendChild(strokeSvg('0 0 28 28', `craft-jaali-corner craft-jaali-${pos}`, cornerPaths));
  }
  return wrap;
}

/** Build a hairline antique-gold section divider with a small centered lotus & vine. */
export function buildLotusDivider(className = 'craft-lotus-divider'): SVGSVGElement {
  const svg = strokeSvg('0 0 800 28', className, [
    'M0 14 H352',
    'M448 14 H800',
    'M364 14 Q374 8 384 14 Q374 20 364 14 Z',
    'M416 14 Q426 8 436 14 Q426 20 416 14 Z',
    'M400 22 C394 14 394 8 400 4 C406 8 406 14 400 22 Z',
    'M400 22 C390 18 386 12 390 8 C395 10 398 16 400 22 Z',
    'M400 22 C410 18 414 12 410 8 C405 10 402 16 400 22 Z',
  ]);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  return svg;
}

/** Build a faint kolam dot-grid SVG for empty states and subtle chat backdrops. */
export function buildKolamDots(className = 'craft-kolam-dots'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 100');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  for (let y = 14; y < 96; y += 22) {
    for (let x = 14; x < 194; x += 22) {
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('cx', String(x));
      dot.setAttribute('cy', String(y));
      dot.setAttribute('r', '1.6');
      dot.setAttribute('fill', 'currentColor');
      svg.appendChild(dot);
    }
  }
  return svg;
}

/** Build a fine antique-gold hanging mango-leaf toran line along a results header. */
export function buildToranLine(className = 'craft-toran-line'): SVGSVGElement {
  const paths: string[] = ['M0 4 H1200'];
  for (let x = 24; x < 1200; x += 48) {
    paths.push(
      `M${String(x)} 4 Q${String(x - 7)} 13 ${String(x)} 20 Q${String(x + 7)} 13 ${String(x)} 4 Z`,
    );
  }
  const svg = strokeSvg('0 0 1200 24', className, paths, '1.15');
  svg.setAttribute('preserveAspectRatio', 'xMidYMin slice');
  return svg;
}

/** Build a faint single-stroke paisley watermark for form & footer corners. */
export function buildPaisleyWatermark(className = 'craft-paisley'): SVGSVGElement {
  return strokeSvg(
    '0 0 120 120',
    className,
    [
      'M62 16 C92 18 106 46 98 74 C90 100 60 110 38 98 C20 88 18 62 32 48 C44 36 58 40 58 52 C58 62 46 66 42 58',
      'M64 32 C82 36 90 54 84 72 C78 88 58 94 46 86',
      'M68 62 A6 6 0 1 0 67.9 62 Z',
    ],
    '1.3',
  );
}

/** Build a tiny gold lotus bullet icon (14x14) for list items. */
export function buildLotusBullet(className = 'craft-lotus-bullet'): SVGSVGElement {
  const svg = strokeSvg(
    '0 0 16 16',
    className,
    [
      'M8 13 C5.5 9.5 5.5 5.5 8 2.5 C10.5 5.5 10.5 9.5 8 13 Z',
      'M8 13 C4.5 11.5 2.5 8.5 3.5 6 C5.5 7 7 9.5 8 13 Z',
      'M8 13 C11.5 11.5 13.5 8.5 12.5 6 C10.5 7 9 9.5 8 13 Z',
    ],
    '1.2',
  );
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  return svg;
}

/** Build a fine 1px antique-gold mehendi paisley & vine border strip for hero/form cards. */
export function buildMehendiBorder(className = 'craft-mehendi-border'): SVGSVGElement {
  const paths: string[] = ['M0 3 H600', 'M0 15 H600'];
  for (let x = 20; x < 600; x += 40) {
    const sx = String(x);
    paths.push(
      `M${String(x - 16)} 9 Q${String(x - 8)} 3 ${sx} 9 Q${String(x + 8)} 15 ${String(x + 16)} 9`,
      `M${sx} 5 C${String(x + 4)} 6 ${String(x + 4)} 12 ${sx} 13 C${String(x - 3)} 12 ${String(x - 3)} 7 ${sx} 5 Z`,
    );
  }
  const svg = strokeSvg('0 0 600 18', className, paths, '1');
  svg.setAttribute('preserveAspectRatio', 'none');
  return svg;
}

/** Build a small mangal kalash icon (pot, coconut & mango leaves) for primary event CTAs. */
export function buildKalashIcon(size = 18, className = 'craft-kalash-icon'): SVGSVGElement {
  const svg = strokeSvg(
    '0 0 24 24',
    className,
    [
      'M8 10 H16 C18 12.5 18 17.5 15.5 20 H8.5 C6 17.5 6 12.5 8 10 Z',
      'M9 10 C9.5 7.5 14.5 7.5 15 10',
      'M12 7.5 C12 5 12 4 12 3',
      'M9.5 8.5 C7.5 6.5 6 6.5 5 7.5',
      'M14.5 8.5 C16.5 6.5 18 6.5 19 7.5',
      'M9.5 14.5 H14.5',
      'M8 21.5 H16',
    ],
    '1.6',
  );
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  return svg;
}

/** Build a small diya + lotus section-title flourish in antique gold. */
export function buildTitleFlourish(className = 'craft-title-flourish'): SVGSVGElement {
  const svg = strokeSvg(
    '0 0 88 18',
    className,
    [
      'M0 11 H20',
      'M68 11 H88',
      'M26 11 C28 15 36 15 38 11 Z',
      'M32 10 C31 7.5 32 5.5 32 4.5 C33 5.5 33 7.5 32 10 Z',
      'M52 15 C49.5 11.5 49.5 7 52 3.5 C54.5 7 54.5 11.5 52 15 Z',
      'M52 15 C48 13.5 46 10.5 47 8 C49 9 50.5 11.5 52 15 Z',
      'M52 15 C56 13.5 58 10.5 57 8 C55 9 53.5 11.5 52 15 Z',
    ],
    '1.25',
  );
  svg.setAttribute('width', '88');
  svg.setAttribute('height', '18');
  return svg;
}
