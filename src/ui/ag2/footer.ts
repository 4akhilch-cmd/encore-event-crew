/**
 * @module ui/ag2/footer
 * Indo-Western poster footer: 3 tidy link columns (Product, For planners, Project),
 * thin truck-art border strip, full-width Rozha One "Encore" wordmark cropped ~15%
 * at the bottom edge, and colophon line.
 */
import { el } from '../dom';
import { buildLotusDivider, buildMonumentSkyline, buildPaisleyWatermark } from '../festive';

interface FooterLink {
  readonly label: string;
  readonly href: string;
  readonly external?: boolean;
}

interface FooterColumn {
  readonly heading: string;
  readonly links: readonly FooterLink[];
}

const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    heading: 'Product',
    links: [
      { label: 'Watch the demo', href: '#demo' },
      { label: 'Judge view', href: '#demo=judge' },
      { label: 'Try an example', href: '#event-type' },
    ],
  },
  {
    heading: 'For planners',
    links: [
      { label: 'Guest pass', href: '#demo' },
      { label: 'Event-day mode', href: '#demo' },
      { label: 'WhatsApp kit', href: '#demo' },
    ],
  },
  {
    heading: 'Project',
    links: [
      { label: 'How it works', href: '#story-heading' },
      { label: 'What the crew checks', href: '#checks-heading' },
      { label: 'Accessibility', href: '#main' },
    ],
  },
];

function buildColumn(col: FooterColumn): HTMLElement {
  const wrap = el('div', { className: 'footer-col' });
  wrap.append(el('h2', { className: 'footer-col-title', text: col.heading }));
  const list = el('ul', { className: 'footer-col-list' });
  for (const item of col.links) {
    const attrs: Record<string, string> = { href: item.href };
    if (item.external) {
      attrs['target'] = '_blank';
      attrs['rel'] = 'noopener noreferrer';
    }
    const li = el('li');
    li.append(el('a', { className: 'footer-link', text: item.label, attrs }));
    list.append(li);
  }
  wrap.append(list);
  return wrap;
}

/** Build the Indo-Western 3-column wordmark poster footer. */
export function buildWordmarkFooter(): HTMLElement {
  const footer = el('footer', { className: 'site-footer mela-footer full-bleed' });
  const inner = el('div', { className: 'wall-inner footer-inner' });
  const nav = el('nav', {
    className: 'footer-columns',
    attrs: { 'aria-label': 'Footer links' },
  });
  for (const col of FOOTER_COLUMNS) {
    nav.append(buildColumn(col));
  }
  const colophon = el('p', {
    className: 'footer-colophon',
    text: 'Made in India for Indian celebrations · Open source',
  });
  const wordmarkWrap = el('div', {
    className: 'footer-wordmark-wrap',
    attrs: { 'aria-hidden': 'true' },
  });
  wordmarkWrap.append(
    buildMonumentSkyline('footer-skyline'),
    el('span', { className: 'footer-wordmark', text: 'Encore' }),
  );

  inner.append(nav, colophon);
  footer.append(
    buildLotusDivider('footer-lotus-divider'),
    buildPaisleyWatermark(),
    inner,
    wordmarkWrap,
  );
  return footer;
}
