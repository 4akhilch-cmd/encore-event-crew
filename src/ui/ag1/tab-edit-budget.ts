/**
 * @module ui/ag1/tab-edit-budget
 * "Edit budget" Results tab — lock/unlock rows, paired number + range sliders
 * that rebalance unlocked lines in exact whole rupees, instant rule chips,
 * 20-step Undo/Redo, and Reset to crew plan.
 */
import { checkArtifact } from '../../core/checks';
import {
  createBudgetHistory,
  getCategoryFloor,
  pushBudgetState,
  rebalanceBudget,
  redoBudgetState,
  undoBudgetState,
  type BudgetHistory,
} from '../../core/ag1/rebalance';
import type { BudgetLine, FinalPlan, Issue } from '../../core/types';
import { clear, el } from '../dom';
import { formatRupees } from '../format';
import type { ToolTab } from '../tools/types';

const SLIDER_STEP = 1_000;

interface EditorState {
  history: BudgetHistory;
  readonly locked: Set<number>;
  errorMsg: string;
}

interface RowSpec {
  readonly budget: number;
  readonly line: BudgetLine;
  readonly idx: number;
  readonly floor: number;
  readonly isLocked: boolean;
  readonly onToggleLock: () => void;
  readonly onChange: (val: number) => void;
}

function buildRuleChips(issues: readonly Issue[]): HTMLElement {
  const wrap = el('div', { className: 'ag1-rule-chips', attrs: { 'aria-live': 'polite' } });
  if (issues.length === 0) {
    wrap.append(el('span', { className: 'ag1-chip-pass', text: '✓ All budget rules pass' }));
    return wrap;
  }
  for (const issue of issues) {
    wrap.append(
      el('span', {
        className: `ag1-chip-fail ag1-sev-${issue.severity}`,
        text: `${issue.severity === 'error' ? '✕' : '⚠'} ${issue.code}: ${issue.message}`,
      }),
    );
  }
  return wrap;
}

function buildBoundInput(
  type: 'number' | 'range',
  id: string,
  cls: string,
  spec: RowSpec,
): HTMLInputElement {
  const input = el('input', {
    className: cls,
    id,
    attrs: {
      type,
      min: String(spec.floor),
      max: String(spec.budget),
      step: String(SLIDER_STEP),
      value: String(spec.line.amount),
      ...(spec.isLocked ? { disabled: '' } : {}),
    },
  });
  input.addEventListener('change', () => {
    spec.onChange(Number(input.value));
  });
  return input;
}

function buildRowInputs(spec: RowSpec): HTMLElement {
  const numId = `ag1-edit-num-${String(spec.idx)}`;
  const rngId = `ag1-edit-rng-${String(spec.idx)}`;
  const controls = el('div', { className: 'ag1-edit-controls' });
  controls.append(
    el('label', {
      className: 'sr-only',
      text: `${spec.line.category} amount in rupees`,
      attrs: { for: numId },
    }),
    buildBoundInput('number', numId, 'field-control ag1-edit-num mono', spec),
    el('label', {
      className: 'sr-only',
      text: `${spec.line.category} slider`,
      attrs: { for: rngId },
    }),
    buildBoundInput('range', rngId, 'ag1-edit-range', spec),
  );
  return controls;
}

function buildBudgetRow(spec: RowSpec): HTMLElement {
  const row = el('div', { className: `ag1-edit-row ${spec.isLocked ? 'is-locked' : ''}` });
  const head = el('div', { className: 'ag1-edit-row-head' });
  const lockBtn = el('button', {
    className: 'btn btn-secondary ag1-lock-btn',
    text: spec.isLocked ? '🔒 Locked' : '🔓 Lock',
    attrs: {
      type: 'button',
      'aria-pressed': String(spec.isLocked),
      'aria-label': `${spec.isLocked ? 'Unlock' : 'Lock'} ${spec.line.category}`,
    },
  });
  lockBtn.addEventListener('click', spec.onToggleLock);
  head.append(
    el('span', { className: 'ag1-edit-cat', text: spec.line.category }),
    el('span', {
      className: 'ag1-edit-floor mono',
      text: spec.floor > 0 ? `Min ${formatRupees(spec.floor)}` : 'Flexible',
    }),
    lockBtn,
  );
  row.append(head, buildRowInputs(spec));
  return row;
}

function makeToolbarBtn(
  label: string,
  cls: string,
  disabled: boolean,
  onClick: () => void,
): HTMLElement {
  const btn = el('button', {
    className: `btn btn-secondary ${cls}`,
    text: label,
    attrs: { type: 'button', ...(disabled ? { disabled: '' } : {}) },
  });
  btn.addEventListener('click', onClick);
  return btn;
}

function buildToolbar(
  state: EditorState,
  onAction: (action: 'undo' | 'redo' | 'reset') => void,
): HTMLElement {
  const bar = el('div', { className: 'ag1-edit-toolbar' });
  const total = state.history.present.reduce((acc, l) => acc + l.amount, 0);
  bar.append(
    el('span', {
      className: 'ag1-edit-total mono',
      text: `Total: ${formatRupees(total)}`,
      attrs: { 'aria-live': 'polite' },
    }),
    makeToolbarBtn('↶ Undo', 'ag1-undo-btn', state.history.past.length === 0, () => {
      onAction('undo');
    }),
    makeToolbarBtn('↷ Redo', 'ag1-redo-btn', state.history.future.length === 0, () => {
      onAction('redo');
    }),
    makeToolbarBtn('Reset to crew plan', 'ag1-reset-btn', false, () => {
      onAction('reset');
    }),
  );
  return bar;
}

function applyToolbarAction(
  state: EditorState,
  plan: FinalPlan,
  action: 'undo' | 'redo' | 'reset',
): void {
  state.errorMsg = '';
  if (action === 'undo') state.history = undoBudgetState(state.history);
  if (action === 'redo') state.history = redoBudgetState(state.history);
  if (action === 'reset') {
    state.locked.clear();
    state.history = createBudgetHistory(plan.budget);
  }
}

function buildRowsList(panel: HTMLElement, plan: FinalPlan, state: EditorState): HTMLElement {
  const list = el('div', { className: 'ag1-edit-list' });
  state.history.present.forEach((line, idx) => {
    list.append(
      buildBudgetRow({
        budget: plan.input.budget,
        line,
        idx,
        floor: getCategoryFloor(plan.input, line.category),
        isLocked: state.locked.has(idx),
        onToggleLock: () => {
          if (state.locked.has(idx)) state.locked.delete(idx);
          else state.locked.add(idx);
          state.errorMsg = '';
          renderEditor(panel, plan, state);
        },
        onChange: (val) => {
          const res = rebalanceBudget({
            input: plan.input,
            lines: state.history.present,
            locked: state.locked,
            index: idx,
            nextAmount: val,
          });
          state.errorMsg = res.ok ? '' : (res.error ?? 'Could not rebalance budget.');
          if (res.ok) state.history = pushBudgetState(state.history, res.lines);
          renderEditor(panel, plan, state);
        },
      }),
    );
  });
  return list;
}

function renderEditor(panel: HTMLElement, plan: FinalPlan, state: EditorState): void {
  clear(panel);
  const issues = checkArtifact(plan.input, { workstream: 'budget', lines: state.history.present });
  const toolbar = buildToolbar(state, (action) => {
    applyToolbarAction(state, plan, action);
    renderEditor(panel, plan, state);
  });
  panel.append(toolbar, buildRuleChips(issues));
  if (state.errorMsg) {
    panel.append(
      el('p', { className: 'ag1-edit-error', text: state.errorMsg, attrs: { role: 'alert' } }),
    );
  }
  panel.append(buildRowsList(panel, plan, state));
}

/**
 * Builds the Lock & Rebalance ("Edit budget") Results tab panel.
 * @param plan Completed event plan.
 * @returns Panel element.
 */
export function buildEditBudgetPanel(plan: FinalPlan): HTMLElement {
  const panel = el('div', { className: 'ag1-edit-panel' });
  const state: EditorState = {
    history: createBudgetHistory(plan.budget),
    locked: new Set<number>(),
    errorMsg: '',
  };
  renderEditor(panel, plan, state);
  return panel;
}

/** Registered Edit Budget Results tab. */
export const EDIT_BUDGET_TAB: ToolTab = {
  key: 'edit-budget',
  label: 'Edit budget',
  build: buildEditBudgetPanel,
};
