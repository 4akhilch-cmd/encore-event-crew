/**
 * @module ui/ag2/hero-vignette
 * Live animated "argument vignette" in the hero: Mastermind, Workhorse, and
 * Devil's Advocate pass a mini plan card, circle a budget error in red, thump
 * "SENT BACK", rewrite the line, and slam "APPROVED". Pure CSS keyframes,
 * pausable via button (aria-pressed) and on hover/focus.
 */
import { el } from '../dom';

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

function buildMiniPlanCard(): HTMLElement {
  const card = el('div', { className: 'vignette-card', attrs: { 'aria-hidden': 'true' } });
  const header = el('div', { className: 'vignette-card-head' });
  header.append(
    el('span', { className: 'vignette-card-title', text: 'Wedding · 150 guests · ₹6,00,000' }),
    el('span', { className: 'vignette-card-round', text: 'Budget draft' }),
  );
  const lines = el('ul', { className: 'vignette-lines' });
  const row1 = el('li', { className: 'vignette-line' });
  row1.append(
    el('span', { text: 'Venue & lighting' }),
    el('span', { className: 'mono', text: '₹1,80,000' }),
  );
  const row2 = el('li', { className: 'vignette-line vignette-line-argued' });
  const valWrap = el('span', { className: 'vignette-val-swap mono' });
  valWrap.append(
    el('span', { className: 'vignette-val-old', text: '₹2,52,000' }),
    el('span', { className: 'vignette-val-new', text: '₹2,10,000' }),
  );
  row2.append(el('span', { text: 'Catering (150 × ₹1,400)' }), valWrap);
  const row3 = el('li', { className: 'vignette-line' });
  row3.append(
    el('span', { text: 'Decor + 6% reserve' }),
    el('span', { className: 'mono', text: '₹2,10,000' }),
  );
  lines.append(row1, row2, row3);

  const note = el('p', {
    className: 'vignette-margin-note',
    text: '₹42,000 over cap — send back!',
  });
  const stamps = el('div', { className: 'vignette-stamps', attrs: { 'aria-hidden': 'true' } });
  stamps.append(
    el('span', { className: 'stamp stamp-reject vignette-stamp-reject', text: 'SENT BACK' }),
    el('span', { className: 'stamp stamp-approve vignette-stamp-approve', text: 'APPROVED' }),
  );
  card.append(header, lines, note, stamps);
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
