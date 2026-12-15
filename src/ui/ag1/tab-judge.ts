/**
 * @module ui/ag1/tab-judge
 * "Judge view" Results tab — red-pen marked exam-paper audit showing the
 * animated 0-100 health stamp, Devil's Advocate objection ledger (CODE vs AI),
 * and Before -> After workstream cards.
 */
import {
  evaluatePlanHealth,
  type ObjectionEntry,
  type PlanHealthReport,
  type WorkstreamAudit,
} from '../../core/ag1/health';
import type { FinalPlan } from '../../core/types';
import { WORKSTREAM_LABELS } from '../constants';
import { el } from '../dom';
import { formatRupees } from '../format';
import type { ToolTab } from '../tools/types';
import { setActivePlan } from './plan-store';

const ANIMATION_MS = 1200;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function animateScore(node: HTMLElement, from: number, to: number): void {
  if (from === to || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
    node.textContent = String(to);
    return;
  }
  const start = performance.now();
  const step = (now: number): void => {
    const progress = Math.min(1, (now - start) / ANIMATION_MS);
    const eased = 1 - Math.pow(1 - progress, 3);
    node.textContent = String(Math.round(from + (to - from) * eased));
    if (progress < 1) requestAnimationFrame(step);
  };
  node.textContent = String(from);
  requestAnimationFrame(step);
}

function buildHealthStamp(report: PlanHealthReport): HTMLElement {
  const header = el('div', { className: 'ag1-judge-hero' });
  const copy = el('div', { className: 'ag1-judge-intro' });
  copy.append(
    el('h3', { className: 'ag1-judge-title', text: 'Plan Audit & Trust Ledger' }),
    el('p', {
      className: 'ag1-judge-sub',
      text: "Every number and date is checked by deterministic rules before approval. Red pen = caught by Devil's Advocate; blue ink = verified fix.",
    }),
    el('p', { className: 'ag1-judge-formula mono', text: report.formulaText }),
  );
  const stamp = el('div', {
    className: 'ag1-score-stamp',
    attrs: { 'aria-label': `Plan health score ${String(report.finalScore)} out of 100` },
  });
  const num = el('span', { className: 'ag1-score-num mono', text: String(report.finalScore) });
  stamp.append(
    el('span', { className: 'ag1-score-kicker', text: 'HEALTH SCORE' }),
    num,
    el('span', { className: 'ag1-score-denom mono', text: '/ 100' }),
  );
  animateScore(num, report.firstDraftScore, report.finalScore);
  header.append(copy, stamp);
  return header;
}

function buildObjectionRow(item: ObjectionEntry): HTMLElement {
  const tr = el('tr');
  const badge = el('span', {
    className: `ag1-origin-badge ag1-badge-${item.origin.toLowerCase()}`,
    text: `${item.origin} · ${item.code}`,
  });
  const badgeTd = el('td');
  badgeTd.append(badge);
  tr.append(
    badgeTd,
    el('td', { text: WORKSTREAM_LABELS[item.workstream] }),
    el('td', { className: 'mono', text: `R${String(item.round)}` }),
    el('td', { className: 'ag1-pen-strike', text: item.message }),
    el('td', { className: 'ag1-blue-ink', text: item.resolution }),
  );
  return tr;
}

function buildObjectionTable(objections: readonly ObjectionEntry[]): HTMLElement {
  const section = el('section', { className: 'ag1-judge-section' });
  section.append(
    el('h4', {
      className: 'ag1-judge-h4',
      text: `Devil's Advocate Objection Ledger (${String(objections.length)})`,
    }),
  );
  if (objections.length === 0) {
    section.append(
      el('p', {
        className: 'ag1-judge-empty',
        text: 'All three workstreams passed on the first draft with zero rejections.',
      }),
    );
    return section;
  }
  const wrap = el('div', { className: 'table-scroll' });
  const table = el('table', { className: 'ag1-ledger-table' });
  const thead = el('thead');
  const hr = el('tr');
  for (const col of ['Source', 'Workstream', 'Rd', 'Objection', 'Resolution']) {
    hr.append(el('th', { text: col, attrs: { scope: 'col' } }));
  }
  thead.append(hr);
  const tbody = el('tbody');
  for (const item of objections) tbody.append(buildObjectionRow(item));
  table.append(thead, tbody);
  wrap.append(table);
  section.append(wrap);
  return section;
}

function buildWorkstreamCard(ws: WorkstreamAudit): HTMLElement {
  const card = el('article', { className: 'ag1-audit-card' });
  const totalNote =
    ws.finalTotalRupees !== undefined ? ` · ${formatRupees(ws.finalTotalRupees)}` : '';
  card.append(
    el('h5', { className: 'ag1-audit-card-title', text: WORKSTREAM_LABELS[ws.workstream] }),
    el('p', {
      className: 'ag1-audit-meta mono',
      text: `Final: ${String(ws.finalItemCount)} items${totalNote} · ${String(ws.roundsUsed)} rev${ws.wasRepaired ? ' · rules repaired' : ''}`,
    }),
    el('p', {
      className: 'ag1-audit-draft',
      text: ws.draftRecorded
        ? `Before (first draft): ${ws.firstDraftNote}`
        : 'Before: first draft not recorded',
    }),
  );
  if (ws.rejectedNotes.length > 0) {
    const list = el('ul', { className: 'ag1-audit-changes' });
    for (const note of ws.rejectedNotes.slice(0, 3)) {
      list.append(el('li', { className: 'ag1-pen-strike', text: note }));
    }
    for (const fix of ws.resolvedNotes.slice(0, 2)) {
      list.append(el('li', { className: 'ag1-blue-ink', text: fix }));
    }
    card.append(list);
  } else {
    card.append(el('p', { className: 'ag1-blue-ink', text: '✓ Approved without changes' }));
  }
  return card;
}

/**
 * Builds the Judge View tab panel for a finished `FinalPlan`.
 * @param plan Completed event plan.
 * @returns Panel element.
 */
export function buildJudgePanel(plan: FinalPlan): HTMLElement {
  setActivePlan(plan);
  const report = evaluatePlanHealth(plan);
  const panel = el('div', { className: 'ag1-judge-panel' });
  const cardsSection = el('section', { className: 'ag1-judge-section' });
  cardsSection.append(
    el('h4', { className: 'ag1-judge-h4', text: 'Before → After by Workstream' }),
  );
  const grid = el('div', { className: 'ag1-audit-grid' });
  for (const ws of report.workstreams) {
    grid.append(buildWorkstreamCard(ws));
  }
  cardsSection.append(grid);
  panel.append(buildHealthStamp(report), buildObjectionTable(report.objections), cardsSection);
  return panel;
}

/** Registered Judge View Results tab. */
export const JUDGE_TAB: ToolTab = {
  key: 'judge',
  label: 'Judge view',
  build: buildJudgePanel,
};
