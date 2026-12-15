/**
 * @module ui/ag1/tab-my-plans
 * "My plans" Results tab — lists saved plans (`EN-XXXX-XXXX`) with Open,
 * Rename, Duplicate, Delete (with Undo), and 2-plan side-by-side Compare.
 */
import { comparePlans } from '../../core/ag1/compare';
import type { FinalPlan } from '../../core/types';
import { clear, el } from '../dom';
import { formatEventType, formatRupees } from '../format';
import { createResultsView } from '../results';
import type { ToolTab } from '../tools/types';
import { setActivePlan } from './plan-store';
import {
  deleteSavedPlan,
  duplicateSavedPlan,
  loadSavedPlans,
  renameSavedPlan,
  restoreSavedPlan,
  saveFinishedPlan,
  touchSavedPlan,
  type SavedPlanRecord,
} from './saved-plans';

function openSavedRecord(rec: SavedPlanRecord): void {
  const touched = touchSavedPlan(rec.id) ?? rec;
  setActivePlan(touched.plan);
  const existingPanel = document.querySelector<HTMLElement>('.results-panel');
  if (existingPanel?.parentElement) {
    const next = createResultsView();
    existingPanel.replaceWith(next.section);
    next.show(touched.plan);
  }
}

function buildCompareView(planA: SavedPlanRecord, planB: SavedPlanRecord): HTMLElement {
  const diff = comparePlans(planA.plan, planB.plan);
  const box = el('section', { className: 'ag1-compare-box' });
  box.append(
    el('h4', { className: 'ag1-judge-h4', text: `Compare: ${planA.id} vs ${planB.id}` }),
    el('p', {
      className: 'ag1-audit-meta mono',
      text: `Health: ${String(diff.healthA)} vs ${String(diff.healthB)} · Schedule items: ${String(diff.scheduleCountA)} vs ${String(diff.scheduleCountB)} · Rule errors: ${String(diff.ruleErrorsA)} vs ${String(diff.ruleErrorsB)}`,
    }),
  );
  const table = el('table', { className: 'ag1-ledger-table' });
  const thead = el('thead');
  const hr = el('tr');
  for (const col of ['Category', planA.id, planB.id, 'Delta']) {
    hr.append(el('th', { text: col, attrs: { scope: 'col' } }));
  }
  thead.append(hr);
  const tbody = el('tbody');
  for (const row of diff.budgetRows) {
    const sign = row.delta > 0 ? '+' : '';
    const tr = el('tr');
    tr.append(
      el('td', { text: row.category }),
      el('td', { className: 'mono', text: formatRupees(row.amountA) }),
      el('td', { className: 'mono', text: formatRupees(row.amountB) }),
      el('td', { className: 'mono', text: `${sign}${formatRupees(row.delta)}` }),
    );
    tbody.append(tr);
  }
  table.append(thead, tbody);
  box.append(table);
  return box;
}

interface CardCallbacks {
  readonly isSelected: boolean;
  readonly onToggleCompare: () => void;
  readonly onRefresh: () => void;
  readonly onDelete: (rec: SavedPlanRecord) => void;
}

function makeCardBtn(
  label: string,
  cls: string,
  onClick: () => void,
  pressed?: boolean,
): HTMLElement {
  const btn = el('button', {
    className: `btn ${cls}`,
    text: label,
    attrs: {
      type: 'button',
      ...(pressed !== undefined ? { 'aria-pressed': String(pressed) } : {}),
    },
  });
  btn.addEventListener('click', onClick);
  return btn;
}

function buildCardActions(rec: SavedPlanRecord, cbs: CardCallbacks): HTMLElement {
  const actions = el('div', { className: 'ag1-saved-actions' });
  actions.append(
    makeCardBtn('Open', 'btn-primary', () => {
      openSavedRecord(rec);
    }),
    makeCardBtn(
      cbs.isSelected ? '✓ Compare' : 'Compare',
      'btn-secondary',
      cbs.onToggleCompare,
      cbs.isSelected,
    ),
    makeCardBtn('Rename', 'btn-secondary', () => {
      const next =
        typeof window.prompt === 'function' ? window.prompt('Plan name:', rec.name) : null;
      if (next) {
        renameSavedPlan(rec.id, next);
        cbs.onRefresh();
      }
    }),
    makeCardBtn('Duplicate', 'btn-secondary', () => {
      duplicateSavedPlan(rec.id);
      cbs.onRefresh();
    }),
    makeCardBtn('Delete', 'btn-secondary', () => {
      cbs.onDelete(rec);
    }),
  );
  return actions;
}

function buildSavedCard(rec: SavedPlanRecord, cbs: CardCallbacks): HTMLElement {
  const card = el('article', { className: 'ag1-audit-card ag1-saved-card' });
  const head = el('div', { className: 'ag1-solo-col-head' });
  head.append(
    el('strong', { className: 'mono', text: rec.id }),
    el('span', {
      className: 'ag1-origin-badge ag1-badge-code',
      text: `Health ${String(rec.healthScore)}`,
    }),
  );
  const meta = `${formatEventType(rec.plan.input.eventType)} · ${rec.plan.input.eventDate} · ${String(rec.plan.input.guests)} guests · ${formatRupees(rec.plan.input.budget)}`;
  const lastOpened = new Date(rec.lastOpenedAt).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  card.append(
    head,
    el('p', { className: 'ag1-saved-name', text: rec.name }),
    el('p', { className: 'ag1-audit-meta mono', text: `${meta} · opened ${lastOpened}` }),
    buildCardActions(rec, cbs),
  );
  return card;
}

interface PlansState {
  readonly selectedIds: string[];
  lastDeleted: SavedPlanRecord | null;
}

function buildUndoBar(panel: HTMLElement, state: PlansState): HTMLElement {
  const undoBar = el('div', { className: 'ag1-edit-toolbar', attrs: { role: 'status' } });
  undoBar.append(
    el('span', { text: `Deleted ${state.lastDeleted?.id ?? ''}` }),
    makeCardBtn('Undo delete', 'btn-secondary', () => {
      if (state.lastDeleted) restoreSavedPlan(state.lastDeleted);
      state.lastDeleted = null;
      renderPlansView(panel, state);
    }),
  );
  return undoBar;
}

function renderCompareIfTwo(
  panel: HTMLElement,
  records: readonly SavedPlanRecord[],
  selectedIds: readonly string[],
): void {
  if (selectedIds.length !== 2) return;
  const a = records.find((r) => r.id === selectedIds[0]);
  const b = records.find((r) => r.id === selectedIds[1]);
  if (a && b) panel.append(buildCompareView(a, b));
}

function renderPlansView(panel: HTMLElement, state: PlansState): void {
  clear(panel);
  const records = loadSavedPlans();
  panel.append(
    el('h3', {
      className: 'ag1-judge-title',
      text: `Saved Plans (${String(records.length)} / 20)`,
    }),
  );
  if (state.lastDeleted) panel.append(buildUndoBar(panel, state));
  const grid = el('div', { className: 'ag1-audit-grid' });
  for (const rec of records) {
    grid.append(
      buildSavedCard(rec, {
        isSelected: state.selectedIds.includes(rec.id),
        onToggleCompare: () => {
          const idx = state.selectedIds.indexOf(rec.id);
          if (idx >= 0) state.selectedIds.splice(idx, 1);
          else {
            if (state.selectedIds.length >= 2) state.selectedIds.shift();
            state.selectedIds.push(rec.id);
          }
          renderPlansView(panel, state);
        },
        onRefresh: () => {
          renderPlansView(panel, state);
        },
        onDelete: (target) => {
          state.lastDeleted = deleteSavedPlan(target.id);
          renderPlansView(panel, state);
        },
      }),
    );
  }
  panel.append(grid);
  renderCompareIfTwo(panel, records, state.selectedIds);
}

/**
 * Builds the "My plans" Results tab panel and auto-saves the active plan.
 * @param plan Completed event plan.
 * @returns Panel element.
 */
export function buildMyPlansPanel(plan: FinalPlan): HTMLElement {
  saveFinishedPlan(plan);
  const panel = el('div', { className: 'ag1-saved-panel' });
  renderPlansView(panel, { selectedIds: [], lastDeleted: null });
  return panel;
}

/** Registered My Plans Results tab. */
export const MY_PLANS_TAB: ToolTab = {
  key: 'my-plans',
  label: 'My plans',
  build: buildMyPlansPanel,
};
