export {
  buildJaaliCorners,
  buildKalashIcon,
  buildKolamDots,
  buildLotusBullet,
  buildLotusDivider,
  buildMehendiBorder,
  buildPaisleyWatermark,
  buildTitleFlourish,
  buildToranLine,
} from './ag2/craft-ornaments';
export {
  attachPointerTilt,
  attachSkylineParallax,
  launchCelebrationBurst,
  startDriftingPetals,
} from './ag2/mela-motion';
export { buildMonumentSkyline, MONUMENT_PATHS } from './ag2/monuments';

const SVG_NS = 'http://www.w3.org/2000/svg';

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
  const y = Math.round(8 + Math.sin(phase * Math.PI) * 20);
  const isRani = index % 5 === 2;
  const fill = isRani ? 'var(--rani)' : index % 2 === 1 ? '#d97706' : 'var(--marigold)';
  svg.appendChild(
    svgNode('path', {
      d: `M${String(x - 10)} ${String(y - 2)} Q${String(x - 14)} ${String(y + 10)} ${String(x - 6)} ${String(y + 16)} Q${String(x - 2)} ${String(y + 6)} ${String(x - 10)} ${String(y - 2)} Z`,
      fill: 'var(--mehendi)',
      opacity: '0.82',
    }),
  );
  svg.appendChild(
    svgNode('circle', {
      cx: String(x),
      cy: String(y),
      r: isRani ? '6.5' : '5.5',
      fill,
      stroke: 'var(--gold-ornament)',
      'stroke-width': '0.9',
    }),
  );
  if (index % 5 === 0) {
    svg.appendChild(
      svgNode('path', {
        d: `M${String(x)} ${String(y + 6)} V${String(y + 22)}`,
        stroke: 'var(--gold-ornament)',
        'stroke-width': '1',
      }),
    );
    svg.appendChild(
      svgNode('circle', { cx: String(x), cy: String(y + 24), r: '3.2', fill: 'var(--marigold)' }),
    );
  }
}

/** Build a full mango-leaf & marigold-string toran garland SVG across a header (aria-hidden). */
export function buildToran(className = 'festive-toran'): SVGSVGElement {
  const svg = svgNode('svg', {
    viewBox: '0 0 1200 48',
    class: className,
    'aria-hidden': 'true',
    preserveAspectRatio: 'xMidYMin slice',
  }) as SVGSVGElement;

  svg.appendChild(
    svgNode('path', {
      d: 'M0 4 Q100 34 200 4 Q300 34 400 4 Q500 34 600 4 Q700 34 800 4 Q900 34 1000 4 Q1100 34 1200 4',
      fill: 'none',
      stroke: 'var(--gold-ornament)',
      'stroke-width': '1.6',
      opacity: '0.85',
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
    stroke: 'var(--gold-ornament)',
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
      svgNode('circle', { cx: String(x + 16), cy: '8', r: '2', fill: 'currentColor' }),
    );
  }
  return svg;
}

/** Build a hand-painted Indian truck-art border strip (chevrons, dots, tiny flowers). */
export function buildTruckArtBorder(className = 'festive-truck-border'): SVGSVGElement {
  const svg = svgNode('svg', {
    viewBox: '0 0 1200 24',
    class: className,
    'aria-hidden': 'true',
    preserveAspectRatio: 'none',
  }) as SVGSVGElement;

  svg.appendChild(
    svgNode('rect', { x: '0', y: '0', width: '1200', height: '24', fill: '#1e0f0a' }),
  );
  svg.appendChild(svgNode('rect', { x: '0', y: '2', width: '1200', height: '2', fill: '#e8c15a' }));
  svg.appendChild(
    svgNode('rect', { x: '0', y: '20', width: '1200', height: '2', fill: '#e8c15a' }),
  );

  for (let x = 0; x < 1200; x += 48) {
    svg.appendChild(
      svgNode('path', {
        d: `M${String(x + 4)} 17 L${String(x + 14)} 7 L${String(x + 24)} 17`,
        fill: 'none',
        stroke: '#ffb23f',
        'stroke-width': '2.4',
        'stroke-linecap': 'round',
      }),
    );
    svg.appendChild(
      svgNode('circle', {
        cx: String(x + 36),
        cy: '12',
        r: '4',
        fill: x % 96 === 0 ? '#ff5c9a' : '#2ec4b6',
      }),
    );
    svg.appendChild(svgNode('circle', { cx: String(x + 36), cy: '12', r: '1.5', fill: '#fff6ec' }));
  }
  return svg;
}

function appendWaxScallops(svg: SVGSVGElement): void {
  for (let i = 0; i < 12; i += 1) {
    const rad = (i * Math.PI) / 6;
    svg.appendChild(
      svgNode('circle', {
        cx: String(Math.round(48 + Math.cos(rad) * 34)),
        cy: String(Math.round(48 + Math.sin(rad) * 34)),
        r: '11',
        fill: '#9f1212',
      }),
    );
  }
}

const WAX_RING_ATTRS: Readonly<Record<string, string>> = {
  cx: '48',
  cy: '48',
  r: '30',
  fill: 'none',
  stroke: '#e8c15a',
  'stroke-width': '1.8',
  'stroke-dasharray': '3 2',
};

const WAX_TEXT_ATTRS: Readonly<Record<string, string>> = {
  x: '48',
  y: '50',
  'text-anchor': 'middle',
  fill: '#fff3e6',
  'font-family': "'Rozha One', serif",
  'font-size': '22',
};

const WAX_CHECK_ATTRS: Readonly<Record<string, string>> = {
  d: 'M39 62 L45 68 L58 55',
  fill: 'none',
  stroke: '#e8c15a',
  'stroke-width': '2.6',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
};

/** Build a 3D sindoor scalloped wax seal SVG with embossed "शुभ" and check mark. */
export function buildWaxSeal(className = 'mela-wax-seal'): SVGSVGElement {
  const svg = svgNode('svg', {
    viewBox: '0 0 96 96',
    width: '76',
    height: '76',
    class: className,
    'aria-hidden': 'true',
  }) as SVGSVGElement;
  appendWaxScallops(svg);
  svg.appendChild(svgNode('circle', { cx: '48', cy: '48', r: '36', fill: '#c62828' }));
  svg.appendChild(svgNode('circle', WAX_RING_ATTRS));
  const text = svgNode('text', WAX_TEXT_ATTRS);
  text.textContent = 'शुभ';
  svg.appendChild(text);
  svg.appendChild(svgNode('path', WAX_CHECK_ATTRS));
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
      stroke: 'var(--gold-ornament)',
      'stroke-width': '1.2',
      opacity: '0.55',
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
        fill: 'var(--gold-ornament)',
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
