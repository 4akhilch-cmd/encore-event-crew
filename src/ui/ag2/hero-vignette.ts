/**
 * @module ui/ag2/hero-vignette
 * Live animated "argument vignette" in the hero: Mastermind, Workhorse, and
 * Devil's Advocate pass a mini plan card whose draft total genuinely exceeds
 * the ₹6,00,000 cap (₹6,42,000), gets circled in red + stamped SENT BACK,
 * rewritten to ₹6,00,000 (incl. 6% reserve), and stamped APPROVED.
 */
import { el } from '../dom';
import { formatRupees } from '../format';

/** One budget line displayed in the hero argument vignette. */
export interface VignetteLine {
  readonly label: string;
  readonly draftAmount: number;
  readonly finalAmount: number;
  readonly argued?: boolean;
}

/** Single source of truth for the hero vignette numbers (verified by unit test). */
export const VIGNETTE_DATA: {
  readonly guests: number;
  readonly cap: number;
  readonly lines: readonly VignetteLine[];
} = {
  guests: 150,
  cap: 600_000,
  lines: [
    { label: 'Venue & lighting', draftAmount: 180_000, finalAmount: 180_000 },
    { label: 'Catering (150 × ₹1,400)', draftAmount: 210_000, finalAmount: 210_000 },
    { label: 'Decor + 6% reserve', draftAmount: 252_000, finalAmount: 210_000, argued: true },
  ],
};

const AGENT_BADGES: readonly {
  readonly code: string;
  readonly name: string;
  readonly role: string;
  readonly cls: string;
}[] = [
  { code: 'M', name: 'Mastermind', role: 'Blue ink', cls: 'vignette-agent-mastermind' },
  { code: 'W', name: 'Workhorse', role: 'Pencil', cls: 'vignette-agent-workhorse' },
  { code: 'D', name: "Devil's Advocate", role: 'Red pen', cls: 'vignette-agent-advocate' },
];

function buildAgentStrip(): HTMLElement {
  const row = el('div', { className: 'vignette-agents', attrs: { 'aria-hidden': 'true' } });
  for (const agent of AGENT_BADGES) {
    const chip = el('div', { className: `vignette-agent ${agent.cls}` });
    chip.append(
      el('span', { className: 'vignette-monogram', text: agent.code }),
      el('span', { className: 'vignette-agent-name', text: agent.name }),
      el('span', { className: 'vignette-agent-ink', text: agent.role }),
    );
    row.append(chip);
  }
  return row;
}

function buildSwappingValue(oldAmount: number, newAmount: number): HTMLElement {
  const wrap = el('span', { className: 'vignette-val-swap mono' });
  wrap.append(
    el('span', { className: 'vignette-val-old', text: formatRupees(oldAmount) }),
    el('span', { className: 'vignette-val-new', text: formatRupees(newAmount) }),
  );
  return wrap;
}

function buildVignetteLinesList(draftTotal: number, finalTotal: number): HTMLUListElement {
  const list = el('ul', { className: 'vignette-lines' });
  for (const line of VIGNETTE_DATA.lines) {
    const li = el('li', {
      className: line.argued ? 'vignette-line vignette-line-argued' : 'vignette-line',
    });
    li.append(
      el('span', { text: line.label }),
      line.argued
        ? buildSwappingValue(line.draftAmount, line.finalAmount)
        : el('span', { className: 'mono', text: formatRupees(line.finalAmount) }),
    );
    list.append(li);
  }
  const totalRow = el('li', { className: 'vignette-line vignette-total-row' });
  totalRow.append(el('strong', { text: 'Total' }), buildSwappingValue(draftTotal, finalTotal));
  list.append(totalRow);
  return list;
}

function buildMiniPlanCard(): HTMLElement {
  const draftTotal = VIGNETTE_DATA.lines.reduce((s, l) => s + l.draftAmount, 0);
  const finalTotal = VIGNETTE_DATA.lines.reduce((s, l) => s + l.finalAmount, 0);
  const overrun = draftTotal - VIGNETTE_DATA.cap;
  const card = el('div', { className: 'vignette-card', attrs: { 'aria-hidden': 'true' } });
  const header = el('div', { className: 'vignette-card-head' });
  header.append(
    el('span', {
      className: 'vignette-card-title',
      text: `Wedding · ${String(VIGNETTE_DATA.guests)} guests · ${formatRupees(VIGNETTE_DATA.cap)} cap`,
    }),
    el('span', { className: 'vignette-card-round', text: 'Budget draft' }),
  );
  const note = el('p', {
    className: 'vignette-margin-note',
    text: `${formatRupees(overrun)} over cap — sent back!`,
  });
  const stamps = el('div', { className: 'vignette-stamps', attrs: { 'aria-hidden': 'true' } });
  stamps.append(
    el('span', { className: 'stamp stamp-reject vignette-stamp-reject', text: 'SENT BACK' }),
    el('span', { className: 'stamp stamp-approve vignette-stamp-approve', text: 'APPROVED' }),
  );
  card.append(header, buildVignetteLinesList(draftTotal, finalTotal), note, stamps);
  return card;
}

/**
 * Builds the live hero argument vignette with a pause/resume toggle.
 * @returns Vignette container element.
 */
export function buildHeroVignette(): HTMLElement {
  const wrap = el('aside', {
    className: 'hero-vignette',
    attrs: { 'aria-label': 'Live preview of the three agents arguing over a budget' },
  });
  const topBar = el('div', { className: 'vignette-topbar' });
  topBar.append(el('span', { className: 'vignette-eyebrow', text: 'Live margin check · 8s loop' }));
  const pauseBtn = el('button', {
    className: 'vignette-pause-btn',
    text: 'Pause',
    attrs: { type: 'button', 'aria-pressed': 'false', 'aria-label': 'Pause argument animation' },
  });
  pauseBtn.addEventListener('click', () => {
    const paused = wrap.classList.toggle('is-paused');
    pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseBtn.textContent = paused ? 'Play' : 'Pause';
    pauseBtn.setAttribute(
      'aria-label',
      paused ? 'Play argument animation' : 'Pause argument animation',
    );
  });
  topBar.append(pauseBtn);
  wrap.append(topBar, buildAgentStrip(), buildMiniPlanCard());
  return wrap;
}
