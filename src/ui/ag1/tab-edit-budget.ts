/**
 * @module ui/ag1/tab-edit-budget
 * "Edit budget" Results tab — lock/unlock rows, paired number + range sliders
 * with published market-rate bands and live Within/Below/Above badges,
 * exact whole-rupee rebalancing, instant rule chips, 20-step Undo/Redo, and Reset.
 */
import {
  computeMarketBand,
  findMarketRateRow,
  mapBudgetCategory,
} from '../../core/ag1/market-rates';
import {
  createBudgetHistory,
  getCategoryFloor,
  pushBudgetState,
  rebalanceBudget,
  redoBudgetState,
  undoBudgetState,
  type BudgetHistory,
} from '../../core/ag1/rebalance';
import { checkArtifact } from '../../core/checks';
import type { BudgetLine, FinalPlan, Issue } from '../../core/types';
import { clear, el, setCssVar } from '../dom';
import { formatRupees } from '../format';
import type { ToolTab } from '../tools/types';

const SLIDER_STEP = 1_000;

interface EditorState {
  history: BudgetHistory;
  readonly locked: Set<number>;
  errorMsg: string;
}

interface MarketBandInfo {
  readonly scaledLow: number;
  readonly scaledHigh: number;
  readonly labelText: string;
}

interface RowSpec {
  readonly budget: number;
  readonly line: BudgetLine;
  readonly idx: number;
  readonly floor: number;
  readonly isLocked: boolean;
  readonly market: MarketBandInfo | null;
  readonly onToggleLock: () => void;
  readonly onChange: (val: number) => void;
}

const LIVE_BADGE_TEXT: Readonly<Record<'within' | 'below' | 'above', string>> = {
  within: 'Within',
  below: 'Below',
  above: 'Above',
};

function getMarketBandInfo(plan: FinalPlan, category: string): MarketBandInfo | null {
  const cat = mapBudgetCategory(category);
  const row = cat ? findMarketRateRow(plan.input.city, cat) : null;
  if (!row) return null;
  const mult = row.unit === 'per plate' ? Math.max(1, plan.input.guests) : 1;
  const scaledLow = row.low * mult;
  const scaledHigh = row.high * mult;
  return {
    scaledLow,
    scaledHigh,
    labelText: `Market ${formatRupees(scaledLow)}–${formatRupees(scaledHigh)} (WedMeGood)`,
  };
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

function updateLiveBadge(badge: HTMLElement | null, spec: RowSpec, amount: number): void {
  if (!badge || !spec.market) return;
  const { status } = computeMarketBand({
    floor: spec.floor,
    budget: spec.budget,
    amount,
    scaledLow: spec.market.scaledLow,
    scaledHigh: spec.market.scaledHigh,
  });
  badge.className = `ag1-origin-badge ag1-mkt-${status} ag1-live-mkt-badge`;
  badge.textContent = LIVE_BADGE_TEXT[status];
}

function buildBandEl(spec: RowSpec): HTMLElement | null {
  if (!spec.market) return null;
  const band = computeMarketBand({
    floor: spec.floor,
    budget: spec.budget,
    amount: spec.line.amount,
    scaledLow: spec.market.scaledLow,
    scaledHigh: spec.market.scaledHigh,
  });
  const bandEl = el('div', { className: 'ag1-market-band', attrs: { 'aria-hidden': 'true' } });
  setCssVar(bandEl, '--band-left', `${String(band.leftPct)}%`);
  setCssVar(bandEl, '--band-width', `${String(band.widthPct)}%`);
  return bandEl;
}

/** Shared attributes for a line's slider and number box (same bounds, step and state). */
function amountInputAttrs(
  type: 'range' | 'number',
  spec: RowSpec,
  descId: string | undefined,
): Record<string, string> {
  return {
    type,
    min: String(spec.floor),
    max: String(spec.budget),
    step: String(SLIDER_STEP),
    value: String(spec.line.amount),
    ...(descId ? { 'aria-describedby': descId } : {}),
    ...(spec.isLocked ? { disabled: '' } : {}),
  };
}

function buildSliderWithBand(
  rngId: string,
  descId: string | undefined,
  spec: RowSpec,
  badge: HTMLElement | null,
): HTMLElement {
  const trackWrap = el('div', { className: 'ag1-slider-track-wrap' });
  const bandEl = buildBandEl(spec);
  if (bandEl) trackWrap.append(bandEl);
  const rng = el('input', {
    className: 'ag1-edit-range',
    id: rngId,
    attrs: amountInputAttrs('range', spec, descId),
  });
  rng.addEventListener('input', () => {
    updateLiveBadge(badge, spec, Number(rng.value));
  });
  rng.addEventListener('change', () => {
    spec.onChange(Number(rng.value));
  });
  trackWrap.append(rng);
  return trackWrap;
}

function buildRowInputs(spec: RowSpec, badge: HTMLElement | null): HTMLElement {
  const numId = `ag1-edit-num-${String(spec.idx)}`;
  const rngId = `ag1-edit-rng-${String(spec.idx)}`;
  const descId = spec.market ? `ag1-mkt-band-${String(spec.idx)}` : undefined;
  const num = el('input', {
    className: 'field-control ag1-edit-num mono',
    id: numId,
    attrs: amountInputAttrs('number', spec, descId),
  });
  num.addEventListener('change', () => {
    spec.onChange(Number(num.value));
  });
  const controls = el('div', { className: 'ag1-edit-controls' });
  controls.append(
    el('label', {
      className: 'sr-only',
      text: `${spec.line.category} amount in rupees`,
      attrs: { for: numId },
    }),
    num,
    el('label', {
      className: 'sr-only',
      text: `${spec.line.category} slider`,
      attrs: { for: rngId },
    }),
    buildSliderWithBand(rngId, descId, spec, badge),
  );
  return controls;
}

function buildBudgetRow(spec: RowSpec): HTMLElement {
  const row = el('div', { className: `ag1-edit-row ${spec.isLocked ? 'is-locked' : ''}` });
  const head = el('div', { className: 'ag1-edit-row-head' });
  const lockBtn = makeToolbarBtn(
    spec.isLocked ? '🔒 Locked' : '🔓 Lock',
    'ag1-lock-btn',
    false,
    spec.onToggleLock,
  );
  lockBtn.setAttribute('aria-pressed', String(spec.isLocked));
  lockBtn.setAttribute('aria-label', `${spec.isLocked ? 'Unlock' : 'Lock'} ${spec.line.category}`);
  let badge: HTMLElement | null = null;
  if (spec.market) {
    badge = el('span', {
      className: 'ag1-origin-badge ag1-live-mkt-badge',
      attrs: { 'aria-live': 'polite' },
    });
    updateLiveBadge(badge, spec, spec.line.amount);
  }
  head.append(
    el('span', { className: 'ag1-edit-cat', text: spec.line.category }),
    el('span', {
      className: 'ag1-edit-floor mono',
      text: spec.floor > 0 ? `Min ${formatRupees(spec.floor)}` : 'Flexible',
    }),
    ...(badge ? [badge] : []),
    lockBtn,
  );
  row.append(head, buildRowInputs(spec, badge));
  if (spec.market) {
    row.append(
      el('p', {
        className: 'ag1-market-band-label mono',
        id: `ag1-mkt-band-${String(spec.idx)}`,
        text: spec.market.labelText,
      }),
    );
  }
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
        market: getMarketBandInfo(plan, line.category),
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
  renderEditor(panel, plan, {
    history: createBudgetHistory(plan.budget),
    locked: new Set<number>(),
    errorMsg: '',
  });
  return panel;
}

/** Registered Edit Budget Results tab. */
export const EDIT_BUDGET_TAB: ToolTab = {
  key: 'edit-budget',
  label: 'Edit budget',
  build: buildEditBudgetPanel,
};
