/**
 * @module ui/ag3/tab-drills
 * F6 — "Plan B" Results tab: index-card crisis drills that flip open to show
 * red-pen BEFORE -> AFTER impact, contingency remaining, affected items,
 * 3 steps, and a copyable / WhatsApp-ready message.
 */
import { buildPlanBDrills, type DrillResult } from '../../core/ag3/drills';
import type { FinalPlan } from '../../core/types';
import { el } from '../dom';
import { formatRupees } from '../format';
import type { ToolTab } from '../tools/types';
import { buildExternalLink, buildWhatsAppUrl, copyTextWithStatus } from './shared';

function buildAffectedList(title: string, items: readonly string[]): HTMLElement | null {
  if (items.length === 0) return null;
  const wrap = el('div', { className: 'ag3-drill-group' });
  wrap.append(el('strong', { text: `${title}: ` }));
  wrap.append(el('span', { text: items.join(' · ') }));
  return wrap;
}

function buildDrillMessageBox(message: string): HTMLElement {
  const msgBox = el('div', { className: 'ag3-msg-box' });
  msgBox.append(el('p', { className: 'ag3-msg-text', text: message }));
  const actions = el('div', { className: 'ag3-btn-row' });
  const status = el('span', {
    className: 'ag3-muted',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const copyBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Copy message',
    attrs: { type: 'button' },
  });
  copyBtn.addEventListener('click', () => {
    copyTextWithStatus(message, status, 'Message copied.');
  });
  const waLink = buildExternalLink(
    'Send on WhatsApp',
    buildWhatsAppUrl(message),
    'btn btn-primary btn-compact',
  );
  actions.append(copyBtn, waLink, status);
  msgBox.append(actions);
  return msgBox;
}

function buildDrillBack(drill: DrillResult): HTMLElement {
  const back = el('div', { className: 'ag3-drill-back', attrs: { hidden: 'true' } });
  const impact = el('div', { className: 'ag3-before-after' });
  impact.append(
    el('span', { className: 'ag3-ba-tag', text: 'BEFORE → AFTER' }),
    el('p', { className: 'mono', text: `${drill.beforeLabel} → ${drill.afterLabel}` }),
    el('p', {
      className: drill.contingencyAfter < 0 ? 'mono ag3-pen-text' : 'mono',
      text: `Move from contingency: ${formatRupees(drill.moneyToMove)} (${formatRupees(drill.contingencyBefore)} → ${formatRupees(drill.contingencyAfter)})`,
    }),
  );
  back.append(impact);
  const groups = [
    buildAffectedList('Schedule', drill.affectedSchedule),
    buildAffectedList('Budget', drill.affectedBudget),
    buildAffectedList('Checklist', drill.affectedChecklist),
  ];
  for (const g of groups) {
    if (g) back.append(g);
  }
  const ol = el('ol', { className: 'ag3-step-list' });
  for (const step of drill.steps) {
    ol.append(el('li', { text: step }));
  }
  back.append(ol, buildDrillMessageBox(drill.message));
  return back;
}

function buildDrillCard(drill: DrillResult): HTMLElement {
  const card = el('article', {
    className: drill.mostLikely
      ? 'ag3-card ag3-drill-card ag3-drill-likely'
      : 'ag3-card ag3-drill-card',
  });
  const head = el('div', { className: 'ag3-drill-head' });
  const titleWrap = el('div');
  if (drill.mostLikely) {
    titleWrap.append(el('span', { className: 'ag3-stamp', text: 'Most likely for your date' }));
  }
  titleWrap.append(
    el('h3', { className: 'ag3-subhead', text: drill.title }),
    el('p', { className: 'ag3-muted', text: drill.trigger }),
  );
  const back = buildDrillBack(drill);
  const toggleBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Run drill',
    attrs: { type: 'button', 'aria-expanded': 'false' },
  });
  let open = false;
  toggleBtn.addEventListener('click', () => {
    open = !open;
    toggleBtn.textContent = open ? 'Hide drill' : 'Run drill';
    toggleBtn.setAttribute('aria-expanded', String(open));
    if (open) back.removeAttribute('hidden');
    else back.setAttribute('hidden', 'true');
  });
  head.append(titleWrap, toggleBtn);
  card.append(head, back);
  return card;
}

/**
 * Builds the "Plan B" Results tab panel.
 *
 * @param plan - Finished event plan.
 * @returns Panel container element.
 */
export function buildDrillsPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'ag3-panel ag3-drills-panel' });
  wrap.append(
    el('p', {
      className: 'ag3-muted',
      text: 'Flip any index card to stress-test your budget, contingency, and crew response.',
    }),
  );
  const grid = el('div', { className: 'ag3-drill-grid' });
  for (const drill of buildPlanBDrills(plan)) {
    grid.append(buildDrillCard(drill));
  }
  wrap.append(grid);
  return wrap;
}

/** Tool tab descriptor for F6 ("Plan B"). */
export const DRILLS_TOOL_TAB: ToolTab = {
  key: 'plan-b',
  label: 'Plan B',
  build: buildDrillsPanel,
};
