const SVG_NS = 'http://www.w3.org/2000/svg';

/** Simple 1.5px line-art paths for 7 Indian monuments left-to-right + sky kites/diyas. */
export const MONUMENT_PATHS: readonly { readonly id: string; readonly d: string }[] = [
  // 1. Shaniwar Wada gate (Pune): bastion towers + Dilli Darwaza arch
  {
    id: 'shaniwar-wada',
    d: 'M12 190 V132 H34 V120 H44 V132 H96 V120 H106 V132 H128 V190 M46 190 V156 Q70 132 94 156 V190 M22 146 H30 M110 146 H118',
  },
  // 2. Gateway of India (Mumbai): central arch + 4 corner turrets
  {
    id: 'gateway-of-india',
    d: 'M142 190 V126 L150 112 L158 126 V134 H214 V126 L222 112 L230 126 V190 M162 190 V152 Q186 128 210 152 V190 M166 134 Q186 112 206 134',
  },
  // 3. Charminar (Hyderabad): 4 minarets + central arches
  {
    id: 'charminar',
    d: 'M252 190 V96 Q256 84 260 96 V190 M322 190 V96 Q326 84 330 96 V190 M260 132 H322 M260 146 H322 M272 190 V158 Q291 142 310 158 V190 M272 132 V104 Q276 96 280 104 V132 M302 132 V104 Q306 96 310 104 V132',
  },
  // 4. India Gate (Delhi): tall triumphal arch + stepped crown
  {
    id: 'india-gate',
    d: 'M352 190 V112 H360 V102 H412 V112 H420 V190 M368 190 V142 Q386 122 404 142 V190 M360 116 H412',
  },
  // 5. Hawa Mahal (Jaipur): tiered honeycomb jharokha pyramid
  {
    id: 'hawa-mahal',
    d: 'M438 190 V146 H452 V128 H466 V112 H482 V98 L494 86 L506 98 V112 H522 V128 H536 V146 H550 V190 M454 166 Q464 154 474 166 M484 166 Q494 154 504 166 M514 166 Q524 154 534 166 M470 140 Q482 130 494 140 Q506 130 518 140',
  },
  // 6. Temple Gopuram (Chennai): stepped South Indian pyramidal tower
  {
    id: 'temple-gopuram',
    d: 'M566 190 L578 158 H582 L590 130 H594 L602 104 H618 L626 130 H630 L638 158 H642 L654 190 M602 104 Q610 92 618 104 M598 190 V168 Q610 156 622 168 V190 M578 158 H642 M590 130 H630',
  },
  // 7. Howrah Bridge (Kolkata): twin cantilever towers + parabolic truss arc
  {
    id: 'howrah-bridge',
    d: 'M668 190 L692 146 V106 H704 V190 M704 114 Q742 152 780 114 M780 190 V106 H792 V146 L816 190 M668 164 H816 M724 134 V164 M742 140 V164 M760 134 V164',
  },
];

const SKY_ACCENTS: readonly string[] = [
  // Two festive kites + one tiny sky diya
  'M195 42 L205 32 L215 42 L205 52 Z M205 52 Q212 64 202 74',
  'M540 36 L548 28 L556 36 L548 44 Z M548 44 Q554 54 546 62',
  'M374 44 Q382 52 390 44 Z M382 32 Q386 38 382 43 Q378 38 382 32 Z',
];

/**
 * Build a faint 1.5px line-art SVG skyline of 7 Indian monuments (Shaniwar Wada,
 * Gateway of India, Charminar, India Gate, Hawa Mahal, Chennai Gopuram, Howrah Bridge)
 * plus tiny festive kites/diyas in the sky.
 */
export function buildMonumentSkyline(className = 'mela-monument-skyline'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 830 196');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('preserveAspectRatio', 'xMidYMax slice');

  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('fill', 'none');
  g.setAttribute('stroke', 'currentColor');
  g.setAttribute('stroke-width', '1.5');
  g.setAttribute('stroke-linecap', 'round');
  g.setAttribute('stroke-linejoin', 'round');

  for (const m of MONUMENT_PATHS) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', m.d);
    p.setAttribute('data-monument', m.id);
    g.appendChild(p);
  }
  for (const d of SKY_ACCENTS) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    g.appendChild(p);
  }
  svg.appendChild(g);
  return svg;
}
