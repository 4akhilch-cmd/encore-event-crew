import { el, setCssVar } from './dom';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BURST_DURATION_MS = 1250;
const PETAL_COUNT = 48;
const PETAL_COLORS = ['var(--marigold)', 'var(--rani)', 'var(--peacock)', 'var(--gold)'];

function svgNode(tag: string, attrs: Readonly<Record<string, string>>): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, v);
  }
  return node;
}

function appendToranFlower(svg: SVGSVGElement, index: number): void {
  const x = index * 40;
  const phase = (x % 200) / 200;
  const y = Math.round(8 + Math.sin(phase * Math.PI) * 18);
  const isRani = index % 5 === 2;
  const fill = isRani ? 'var(--rani)' : index % 2 === 1 ? '#ea580c' : 'var(--marigold)';
  svg.appendChild(
    svgNode('ellipse', {
      cx: String(x - 6),
      cy: String(y - 5),
      rx: '5',
      ry: '2.5',
      fill: 'var(--mehendi)',
      opacity: '0.75',
    }),
  );
  svg.appendChild(svgNode('circle', { cx: String(x), cy: String(y), r: isRani ? '7' : '6', fill }));
}

/** Build a genda-phool marigold toran garland SVG across a header (aria-hidden). */
export function buildToran(className = 'festive-toran'): SVGSVGElement {
  const svg = svgNode('svg', {
    viewBox: '0 0 1200 44',
    class: className,
    'aria-hidden': 'true',
    preserveAspectRatio: 'xMidYMin slice',
  }) as SVGSVGElement;

  svg.appendChild(
    svgNode('path', {
      d: 'M0 4 Q100 32 200 4 Q300 32 400 4 Q500 32 600 4 Q700 32 800 4 Q900 32 1000 4 Q1100 32 1200 4',
      fill: 'none',
      stroke: 'var(--mehendi)',
      'stroke-width': '2',
      opacity: '0.65',
    }),
  );

  for (let i = 0; i <= 30; i += 1) {
    appendToranFlower(svg, i);
  }
  return svg;
}

/** Build an 8-fold symmetric gold rangoli mandala SVG (aria-hidden). */
export function buildRangoliMandala(className = 'festive-mandala'): SVGSVGElement {
  const svg = svgNode('svg', {
    viewBox: '0 0 240 240',
    class: className,
    'aria-hidden': 'true',
  }) as SVGSVGElement;

  const group = svgNode('g', {
    fill: 'none',
    stroke: 'var(--gold)',
    'stroke-width': '1.25',
  });
  for (const r of [24, 54, 86, 108]) {
    group.appendChild(svgNode('circle', { cx: '120', cy: '120', r: String(r) }));
  }
  for (let i = 0; i < 8; i += 1) {
    group.appendChild(
      svgNode('path', {
        d: 'M120 120 Q138 72 120 20 Q102 72 120 120 Z',
        transform: `rotate(${String(i * 45)} 120 120)`,
      }),
    );
  }
  svg.appendChild(group);
  return svg;
}

/** Build a repeating geometric paisley/bootah block-print divider (16px tall). */
export function buildBlockPrintBorder(className = 'festive-block-border'): SVGSVGElement {
  const svg = svgNode('svg', {
    viewBox: '0 0 960 16',
    class: className,
    'aria-hidden': 'true',
    preserveAspectRatio: 'none',
  }) as SVGSVGElement;

  for (let x = 16; x < 960; x += 32) {
    const sx = String(x);
    svg.appendChild(
      svgNode('path', {
        d: `M${sx} 2 L${String(x + 6)} 8 L${sx} 14 L${String(x - 6)} 8 Z`,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.4',
      }),
    );
    svg.appendChild(
      svgNode('circle', {
        cx: String(x + 16),
        cy: '8',
        r: '2',
        fill: 'currentColor',
      }),
    );
  }
  return svg;
}

/** Build dark-mode Diwali string lights along a curved wire (aria-hidden). */
export function buildStringLights(className = 'festive-string-lights'): SVGSVGElement {
  const svg = svgNode('svg', {
    viewBox: '0 0 1200 32',
    class: className,
    'aria-hidden': 'true',
    preserveAspectRatio: 'xMidYMin slice',
  }) as SVGSVGElement;

  svg.appendChild(
    svgNode('path', {
      d: 'M0 4 Q150 26 300 6 Q450 26 600 6 Q750 26 900 6 Q1050 26 1200 4',
      fill: 'none',
      stroke: 'var(--gold)',
      'stroke-width': '1.2',
      opacity: '0.5',
    }),
  );

  for (let i = 1; i < 24; i += 1) {
    const x = i * 50;
    const phase = (x % 300) / 300;
    const y = Math.round(7 + Math.sin(phase * Math.PI) * 16);
    svg.appendChild(
      svgNode('circle', {
        cx: String(x),
        cy: String(y),
        r: '4',
        fill: i % 3 === 0 ? 'var(--rani)' : 'var(--marigold)',
        class: 'string-bulb',
      }),
    );
  }
  return svg;
}

/** Build three small Diwali diya glyphs beside the Approved verdict (dark mode). */
export function buildDiyas(className = 'festive-diyas'): SVGSVGElement {
  const svg = svgNode('svg', {
    viewBox: '0 0 72 24',
    width: '72',
    height: '24',
    class: className,
    'aria-hidden': 'true',
  }) as SVGSVGElement;

  for (const cx of [12, 36, 60]) {
    const sx = String(cx);
    svg.appendChild(
      svgNode('path', {
        d: `M${String(cx - 8)} 15 Q${sx} 22 ${String(cx + 8)} 15 Z`,
        fill: 'var(--gold)',
      }),
    );
    svg.appendChild(
      svgNode('path', {
        d: `M${sx} 4 Q${String(cx + 4)} 10 ${sx} 14 Q${String(cx - 4)} 10 ${sx} 4 Z`,
        fill: 'var(--marigold)',
      }),
    );
  }
  return svg;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Launch a 1.2s marigold petal + rani/peacock confetti burst from an anchor element.
 * Removed cleanly after completion and skipped when prefers-reduced-motion is active.
 */
export function launchCelebrationBurst(anchor?: HTMLElement | null): boolean {
  if (typeof document === 'undefined' || prefersReducedMotion()) return false;
  const host = el('div', {
    className: 'celebration-burst',
    attrs: { 'aria-hidden': 'true' },
  });
  const rect = anchor?.getBoundingClientRect();
  const originX = rect ? `${String(Math.round(rect.left + rect.width / 2))}px` : '50%';
  const originY = rect ? `${String(Math.round(rect.top + rect.height / 2))}px` : '35%';

  for (let i = 0; i < PETAL_COUNT; i += 1) {
    const angle = (Math.PI * 2 * i) / PETAL_COUNT + ((i % 5) - 2) * 0.08;
    const distance = 90 + (i % 7) * 34;
    const dx = Math.round(Math.cos(angle) * distance);
    const dy = Math.round(Math.sin(angle) * distance - 50);
    const petal = el('span', { className: 'celebration-petal' });
    setCssVar(petal, '--burst-x', originX);
    setCssVar(petal, '--burst-y', originY);
    setCssVar(petal, '--dx', `${String(dx)}px`);
    setCssVar(petal, '--dy', `${String(dy)}px`);
    setCssVar(petal, '--rot', `${String(((i * 47) % 360) - 180)}deg`);
    setCssVar(petal, '--petal-color', PETAL_COLORS[i % PETAL_COLORS.length] ?? 'var(--marigold)');
    host.appendChild(petal);
  }

  document.body.appendChild(host);
  globalThis.setTimeout(() => {
    host.remove();
  }, BURST_DURATION_MS);
  return true;
}
