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

  const openBtn = el('button', {
    className: 'btn btn-primary',
    text: 'Open',
    attrs: { type: 'button' },
  });
  const renBtn = el('button', {
    className: 'btn btn-secondary',
    text: 'Rename',
    attrs: { type: 'button' },
  });
  const dupBtn = el('button', {
    className: 'btn btn-secondary',
    text: 'Duplicate',
    attrs: { type: 'button' },
  });
  const delBtn = el('button', {
    className: 'btn btn-secondary',
    text: 'Delete',
    attrs: { type: 'button' },
  });
  const cmpBtn = el('button', {
    className: 'btn btn-secondary',
    text: cbs.isSelected ? '✓ Compare' : 'Compare',
    attrs: { type: 'button', 'aria-pressed': String(cbs.isSelected) },
  });

  openBtn.addEventListener('click', () => {
    openSavedRecord(rec);
  });
  renBtn.addEventListener('click', () => {
    const next = typeof window.prompt === 'function' ? window.prompt('Plan name:', rec.name) : null;
    if (next) {
      renameSavedPlan(rec.id, next);
      cbs.onRefresh();
    }
  });
  dupBtn.addEventListener('click', () => {
    duplicateSavedPlan(rec.id);
    cbs.onRefresh();
  });
  delBtn.addEventListener('click', () => {
    cbs.onDelete(rec);
  });
  cmpBtn.addEventListener('click', cbs.onToggleCompare);

  const actions = el('div', { className: 'ag1-saved-actions' });
  actions.append(openBtn, cmpBtn, renBtn, dupBtn, delBtn);
  card.append(
    head,
    el('p', { className: 'ag1-saved-name', text: rec.name }),
    el('p', { className: 'ag1-audit-meta mono', text: `${meta} · opened ${lastOpened}` }),
    actions,
  );
  return card;
}

/**
 * Builds the "My plans" Results tab panel and auto-saves the active plan.
 * @param plan Completed event plan.
 * @returns Panel element.
 */
export function buildMyPlansPanel(plan: FinalPlan): HTMLElement {
  saveFinishedPlan(plan);
  const panel = el('div', { className: 'ag1-saved-panel' });
  const selectedIds: string[] = [];
  let lastDeleted: SavedPlanRecord | null = null;

  const render = (): void => {
    clear(panel);
    const records = loadSavedPlans();
    panel.append(
      el('h3', {
        className: 'ag1-judge-title',
        text: `Saved Plans (${String(records.length)} / 20)`,
      }),
    );
    if (lastDeleted) {
      const undoBar = el('div', { className: 'ag1-edit-toolbar', attrs: { role: 'status' } });
      const undoBtn = el('button', {
        className: 'btn btn-secondary',
        text: 'Undo delete',
        attrs: { type: 'button' },
      });
      undoBtn.addEventListener('click', () => {
        if (lastDeleted) restoreSavedPlan(lastDeleted);
        lastDeleted = null;
        render();
      });
      undoBar.append(el('span', { text: `Deleted ${lastDeleted.id}` }), undoBtn);
      panel.append(undoBar);
    }
    const grid = el('div', { className: 'ag1-audit-grid' });
    for (const rec of records) {
      grid.append(
        buildSavedCard(rec, {
          isSelected: selectedIds.includes(rec.id),
          onToggleCompare: () => {
            const idx = selectedIds.indexOf(rec.id);
            if (idx >= 0) selectedIds.splice(idx, 1);
            else {
              if (selectedIds.length >= 2) selectedIds.shift();
              selectedIds.push(rec.id);
            }
            render();
          },
          onRefresh: render,
          onDelete: (target) => {
            lastDeleted = deleteSavedPlan(target.id);
            render();
          },
        }),
      );
    }
    panel.append(grid);
    if (selectedIds.length === 2) {
      const a = records.find((r) => r.id === selectedIds[0]);
      const b = records.find((r) => r.id === selectedIds[1]);
      if (a && b) panel.append(buildCompareView(a, b));
    }
  };

  render();
  return panel;
}

/** Registered My Plans Results tab. */
export const MY_PLANS_TAB: ToolTab = {
  key: 'my-plans',
  label: 'My plans',
  build: buildMyPlansPanel,
};
