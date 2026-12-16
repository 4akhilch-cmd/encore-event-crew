/**
 * @module ui/ag2/hero-vignette
 * Encore Mela 3D hero showcase: a cusped marigold Mughal arch with drifting
 * petals canvas behind a 3D fanning stack of three invitation cards (Schedule,
 * Checklist, and the live Budget audit card on top with ₹42,000 overrun → Approved).
 */
import { el } from '../dom';
import {
  attachPointerTilt,
  attachSkylineParallax,
  buildMehendiBorder,
  buildMonumentSkyline,
  buildRangoliMandala,
  startDriftingPetals,
} from '../festive';
import { formatRupees } from '../format';
import { type AgentKey, buildAgentAvatar, buildIcon } from '../icons';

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
  readonly id: AgentKey;
  readonly name: string;
  readonly role: string;
  readonly cls: string;
}[] = [
  { id: 'mastermind', name: 'Sutradhar', role: 'Plans', cls: 'vignette-agent-mastermind' },
  { id: 'workhorse', name: 'Karigar', role: 'Builds', cls: 'vignette-agent-workhorse' },
  { id: 'advocate', name: 'Mausi', role: 'Critiques', cls: 'vignette-agent-advocate' },
];

function buildAgentStrip(): HTMLElement {
  const row = el('div', { className: 'vignette-agents', attrs: { 'aria-hidden': 'true' } });
  for (const agent of AGENT_BADGES) {
    const chip = el('div', { className: `vignette-agent ${agent.cls}` });
    const meta = el('div', { className: 'vignette-agent-meta' });
    meta.append(
      el('span', { className: 'vignette-agent-name', text: agent.name }),
      el('span', { className: 'vignette-agent-role', text: agent.role }),
    );
    chip.append(buildAgentAvatar(agent.id, 18), meta);
    row.append(chip);
  }
  return row;
}

function buildSwappingValue(oldAmount: number, newAmount: number): HTMLElement {
  const wrap = el('span', { className: 'vignette-val-swap' });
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
        : el('span', { className: 'vignette-val-fixed', text: formatRupees(line.finalAmount) }),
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
    el('span', { className: 'chip vignette-card-round', text: 'Budget audit' }),
  );
  const stamps = el('div', { className: 'vignette-stamps', attrs: { 'aria-hidden': 'true' } });
  const rejectPill = el('span', {
    className: 'stamp stamp-reject vignette-stamp-reject',
    text: `${formatRupees(overrun)} over → sent back`,
  });
  const approvePill = el('span', { className: 'stamp stamp-approve vignette-stamp-approve' });
  approvePill.append(buildIcon('check', 14), el('span', { text: 'Approved' }));
  stamps.append(rejectPill, approvePill);
  card.append(header, buildVignetteLinesList(draftTotal, finalTotal), stamps);
  return card;
}

function buildBackCard(cls: string, label: string, sub: string): HTMLElement {
  const card = el('div', {
    className: `mela-stack-back ${cls}`,
    attrs: { 'aria-hidden': 'true' },
  });
  card.append(
    el('span', { className: 'mela-stack-tag', text: label }),
    el('span', { className: 'mela-stack-sub', text: sub }),
  );
  return card;
}

function buildArchBackdrop(): HTMLElement {
  const archBackdrop = el('div', {
    className: 'mela-hero-arch arch-cusped',
    attrs: { 'aria-hidden': 'true' },
  });
  const petalCanvas = el('canvas', {
    className: 'mela-petal-canvas',
    attrs: { width: '560', height: '420', 'aria-hidden': 'true' },
  });
  archBackdrop.append(buildRangoliMandala('vignette-mandala'), petalCanvas);
  startDriftingPetals(petalCanvas);
  return archBackdrop;
}

/**
 * Builds the Mela 3D hero invitation-card stack inside a cusped marigold arch with drifting petals.
 * @returns Vignette container element.
 */
export function buildHeroVignette(): HTMLElement {
  const wrap = el('aside', {
    className: 'hero-vignette',
    attrs: { 'aria-label': 'Live preview of the three agents arguing over a budget' },
  });
  const topBar = el('div', { className: 'vignette-topbar' });
  topBar.append(el('span', { className: 'vignette-eyebrow', text: 'Live budget audit · 8s loop' }));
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
  const stack = el('div', { className: 'mela-card-stack' });
  const frontCard = el('div', { className: 'vignette-stage' });
  frontCard.append(buildMehendiBorder(), topBar, buildAgentStrip(), buildMiniPlanCard());
  stack.append(
    buildBackCard('mela-stack-schedule', 'Schedule', 'Haldi · Sangeet · Pheras'),
    buildBackCard('mela-stack-checklist', 'Checklist', '18 dated tasks · Plan B'),
    frontCard,
  );
  attachPointerTilt(stack, 5);
  const skylineWrap = el('div', {
    className: 'mela-skyline-wrap',
    attrs: { 'aria-hidden': 'true' },
  });
  skylineWrap.append(buildMonumentSkyline());
  attachSkylineParallax(skylineWrap);
  wrap.append(skylineWrap, buildArchBackdrop(), stack);
  return wrap;
}
