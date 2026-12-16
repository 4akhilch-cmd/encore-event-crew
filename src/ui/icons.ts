import { el } from './dom';

/** Agent identifiers for Utsav circular avatars. */
export type AgentKey = 'mastermind' | 'workhorse' | 'advocate';

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEFAULT_ICON_SIZE = 20;

/** All supported 1.75px-stroke line icon names. */
export type IconName =
  | 'calendar'
  | 'rupee'
  | 'users'
  | 'map-pin'
  | 'cloud-rain'
  | 'shield-check'
  | 'sparkles'
  | 'clock'
  | 'music'
  | 'camera'
  | 'utensils'
  | 'cake'
  | 'rings'
  | 'briefcase'
  | 'mic'
  | 'check'
  | 'compass'
  | 'hammer'
  | 'magnifier';

const ICON_PATHS: Readonly<Record<IconName, readonly string[]>> = {
  calendar: [
    'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6Z',
    'M8 2v4',
    'M16 2v4',
    'M4 10h16',
  ],
  rupee: ['M6 4h12', 'M6 9h12', 'M9 4c3 0 5 1.8 5 5s-2 5-5 5H6l8.5 7'],
  users: [
    'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20',
    'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
    'M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35',
    'M15.5 4.2a3.5 3.5 0 0 1 0 6.6',
  ],
  'map-pin': [
    'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z',
    'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  ],
  'cloud-rain': [
    'M6.5 15h11a3.5 3.5 0 0 0 .5-6.96A5.5 5.5 0 0 0 7.2 6.8 4 4 0 0 0 6.5 15Z',
    'M9 18l-1 3',
    'M13 18l-1 3',
    'M17 18l-1 3',
  ],
  'shield-check': ['M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6l7-3Z', 'M9 12.2l2 2 4.2-4.4'],
  sparkles: [
    'M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3Z',
    'M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z',
  ],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3.5 2'],
  music: [
    'M9 18V6l11-2v12',
    'M6.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
    'M17.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  ],
  camera: [
    'M4 8a2 2 0 0 1 2-2h2.2l1.3-2h5l1.3 2H18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z',
    'M12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
  ],
  utensils: ['M6 3v7a2.5 2.5 0 0 0 5 0V3', 'M8.5 3v18', 'M17 3v18', 'M17 3c2 1.5 2.5 4.5 2.5 7H17'],
  cake: [
    'M4 13h16v7H4v-7Z',
    'M6 13V9h12v4',
    'M12 9V6',
    'M12 4a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
    'M4 16.5c2 1 4-1 6 0s4-1 6 0 2 0 4 0',
  ],
  rings: [
    'M9.5 17.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
    'M14.5 17.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
    'M12 4l1.5 2h-3L12 4Z',
  ],
  briefcase: [
    'M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z',
    'M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6',
    'M4 12h16',
  ],
  mic: [
    'M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3Z',
    'M6 11a6 6 0 0 0 12 0',
    'M12 17v4',
    'M9 21h6',
  ],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  compass: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3 5.3-2.3Z'],
  hammer: [
    'M14.5 5.5l4 4-2 2-4-4 2-2Z',
    'M13 7l-1.5-1.5a2 2 0 0 0-2.8 0L7 7.2',
    'M12.5 9.5L4.5 17.5a1.4 1.4 0 0 0 2 2l8-8',
  ],
  magnifier: ['M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15Z', 'M16 16l4.5 4.5'],
};

const AGENT_ICON: Readonly<Record<AgentKey, IconName>> = {
  mastermind: 'compass',
  workhorse: 'hammer',
  advocate: 'magnifier',
};

/** Options for {@link buildStrokeSvg}. */
export interface StrokeSvgOptions {
  readonly className: string;
  readonly size?: number;
  readonly strokeWidth?: string;
}

/**
 * Builds a decorative 24x24 line-icon SVG from path data (createElementNS, no innerHTML).
 * Shared by every icon module so the SVG boilerplate lives in one place.
 */
export function buildStrokeSvg(paths: readonly string[], opts: StrokeSvgOptions): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  if (opts.size !== undefined) {
    svg.setAttribute('width', String(opts.size));
    svg.setAttribute('height', String(opts.size));
  }
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', opts.strokeWidth ?? '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', opts.className);
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/** Create a CSP-safe 1.75px-stroke inline SVG icon via createElementNS. */
export function buildIcon(name: IconName, size = DEFAULT_ICON_SIZE, className = ''): SVGSVGElement {
  return buildStrokeSvg(ICON_PATHS[name], {
    size,
    className: className ? `ui-icon ${className}` : 'ui-icon',
  });
}

/** Map an event type string to its festive line icon. */
export function occasionIconName(eventType: string): IconName {
  const key = eventType.toLowerCase();
  if (key.includes('wedding') || key.includes('anniversary') || key.includes('sangeet')) {
    return 'rings';
  }
  if (key.includes('birthday')) return 'cake';
  if (key.includes('corporate') || key.includes('launch')) return 'briefcase';
  if (key.includes('conference') || key.includes('hackathon')) return 'mic';
  if (key.includes('party') || key.includes('fest')) return 'music';
  return 'sparkles';
}

/** Build a 44px circular Utsav avatar for Mastermind, Workhorse, or Devil's Advocate. */
export function buildAgentAvatar(agent: AgentKey, iconSize = 20): HTMLSpanElement {
  const wrap = el('span', {
    className: `utsav-avatar utsav-avatar-${agent}`,
    attrs: { 'aria-hidden': 'true' },
  });
  wrap.appendChild(buildIcon(AGENT_ICON[agent], iconSize));
  return wrap;
}
