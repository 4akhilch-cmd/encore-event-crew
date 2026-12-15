/**
 * @module ui/ag3/tab-whatsapp
 * F12 — "WhatsApp kit" Results tab: English / Hinglish toggle, chat-bubble
 * message previews, character counts, Copy, and "Open in WhatsApp" links.
 */
import { buildWhatsAppKit, type WhatsAppLang, type WhatsAppMessage } from '../../core/ag3/whatsapp';
import type { FinalPlan } from '../../core/types';
import { clear, el } from '../dom';
import type { ToolTab } from '../tools/types';
import { buildExternalLink, buildWhatsAppUrl, copyTextWithStatus } from './shared';

function buildMessageCard(msg: WhatsAppMessage): HTMLElement {
  const card = el('article', { className: 'ag3-card ag3-wa-card' });
  const head = el('div', { className: 'ag3-wa-head' });
  head.append(
    el('h3', { className: 'ag3-subhead', text: msg.title }),
    el('span', { className: 'ag3-badge mono', text: `${String(msg.charCount)} chars` }),
  );
  const bubble = el('div', { className: 'ag3-wa-bubble' });
  bubble.append(el('p', { className: 'ag3-msg-text', text: msg.text }));
  const actions = el('div', { className: 'ag3-btn-row' });
  const status = el('span', {
    className: 'ag3-muted',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const copyBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Copy',
    attrs: { type: 'button' },
  });
  copyBtn.addEventListener('click', () => {
    copyTextWithStatus(msg.text, status, 'Copied.');
  });
  const waLink = buildExternalLink(
    'Open in WhatsApp',
    buildWhatsAppUrl(msg.text),
    'btn btn-primary btn-compact',
  );
  actions.append(copyBtn, waLink, status);
  card.append(head, bubble, actions);
  return card;
}

function makeLangBtn(label: string, active: boolean, onSelect: () => void): HTMLButtonElement {
  const btn = el('button', {
    className: active ? 'btn btn-primary btn-compact' : 'btn btn-secondary btn-compact',
    text: label,
    attrs: { type: 'button', 'aria-pressed': String(active) },
  });
  btn.addEventListener('click', onSelect);
  return btn;
}

/**
 * Builds the "WhatsApp kit" Results tab panel.
 *
 * @param plan - Finished event plan.
 * @returns Panel container element.
 */
export function buildWhatsAppPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'ag3-panel ag3-wa-panel' });
  let lang: WhatsAppLang = 'en';
  const toggleBar = el('div', {
    className: 'ag3-pill-bar',
    attrs: { role: 'group', 'aria-label': 'Message language' },
  });
  const grid = el('div', { className: 'ag3-wa-grid', attrs: { 'aria-live': 'polite' } });

  const render = (): void => {
    clear(toggleBar);
    toggleBar.append(
      makeLangBtn('English', lang === 'en', () => {
        lang = 'en';
        render();
      }),
      makeLangBtn('Hinglish', lang === 'hinglish', () => {
        lang = 'hinglish';
        render();
      }),
    );
    clear(grid);
    for (const msg of buildWhatsAppKit(plan, lang)) {
      grid.append(buildMessageCard(msg));
    }
  };

  wrap.append(toggleBar, grid);
  render();
  return wrap;
}

/** Tool tab descriptor for F12 ("WhatsApp kit"). */
export const WHATSAPP_TOOL_TAB: ToolTab = {
  key: 'whatsapp',
  label: 'WhatsApp kit',
  build: buildWhatsAppPanel,
};
