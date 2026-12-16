/**
 * @module ui/ag1/tab-solo
 * "Solo vs Trio" knockout Results tab — runs the same brief through `/api/solo`,
 * caches the result per input in `sessionStorage`, and renders a split-screen
 * comparison + deterministic scorecard + red-pen winner banner.
 */
import {
  buildNaiveSoloPlan,
  compareSoloVsTrio,
  type PlanScorecard,
} from '../../core/ag1/naive-plan';
import type { EventInput, FinalPlan } from '../../core/types';
import type { SoloResponse } from '../../lib/ag1/solo-schemas';
import { clear, el, scrollRegion } from '../dom';
import { formatRupees, hashEventInput } from '../format';
import type { ToolTab } from '../tools/types';

const SOLO_CACHE_PREFIX = 'encore:solo:';

function readCachedSolo(input: EventInput): SoloResponse | null {
  try {
    const raw = sessionStorage.getItem(`${SOLO_CACHE_PREFIX}${hashEventInput(input)}`);
    if (!raw) return null;
    return JSON.parse(raw) as SoloResponse;
  } catch {
    return null;
  }
}

function writeCachedSolo(input: EventInput, res: SoloResponse): void {
  try {
    sessionStorage.setItem(`${SOLO_CACHE_PREFIX}${hashEventInput(input)}`, JSON.stringify(res));
  } catch {
    // storage unavailable
  }
}

async function fetchSoloPlan(input: EventInput): Promise<SoloResponse> {
  const cached = readCachedSolo(input);
  if (cached) return cached;
  try {
    const res = await fetch('/api/solo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input }),
    });
    if (res.ok) {
      const data = (await res.json()) as SoloResponse;
      writeCachedSolo(input, data);
      return data;
    }
  } catch {
    // fall through to deterministic offline sample
  }
  const fallback: SoloResponse = {
    source: 'fallback',
    label: 'offline sample',
    ...buildNaiveSoloPlan(input),
  };
  writeCachedSolo(input, fallback);
  return fallback;
}

function formatBudgetDiff(diff: number): string {
  if (diff === 0) return 'Exact match (₹0)';
  const sign = diff > 0 ? '+' : '-';
  return `Off by ${sign}${formatRupees(Math.abs(diff))}`;
}

function buildScorecardRows(
  solo: PlanScorecard,
  trio: PlanScorecard,
): readonly (readonly [string, string, string])[] {
  return [
    [
      'Innings score (runs/wickets)',
      `${String(solo.rulesPassed)}/${String(solo.errorCount)}`,
      `${String(trio.rulesPassed)}/${String(trio.errorCount)}`,
    ],
    [
      'Rules passed / failed',
      `${String(solo.rulesPassed)} passed · ${String(solo.rulesFailed)} failed`,
      `${String(trio.rulesPassed)} passed · ${String(trio.rulesFailed)} failed`,
    ],
    ['Total vs budget', formatBudgetDiff(solo.budgetDiff), formatBudgetDiff(trio.budgetDiff)],
    ['Dates out of window', String(solo.badDateCount), String(trio.badDateCount)],
    [
      'Missing essentials',
      solo.missingEssentials.length > 0 ? solo.missingEssentials.join(', ') : 'None',
      trio.missingEssentials.length > 0 ? trio.missingEssentials.join(', ') : 'None',
    ],
    ['Checklist without due date', String(solo.missingDueDates), String(trio.missingDueDates)],
  ];
}

function buildOverBalls(card: PlanScorecard): HTMLElement {
  const over = el('ol', {
    className: 'ag1-over-balls',
    attrs: { 'aria-label': 'Rule-by-rule ball breakdown' },
  });
  for (let i = 0; i < card.rulesPassed; i += 1) {
    over.append(
      el('li', { className: 'ag1-ball ag1-ball-dot', text: '•', attrs: { title: 'Pass' } }),
    );
  }
  for (let i = 0; i < card.errorCount; i += 1) {
    over.append(
      el('li', { className: 'ag1-ball ag1-ball-wicket', text: 'W', attrs: { title: 'Error' } }),
    );
  }
  return over;
}

function buildInningsIssues(card: PlanScorecard): HTMLElement {
  if (card.issues.length === 0) {
    return el('p', { className: 'ag1-blue-ink', text: '✓ Zero rule errors' });
  }
  const ul = el('ul', { className: 'ag1-solo-issues' });
  for (const issue of card.issues.slice(0, 5)) {
    ul.append(el('li', { className: 'ag1-pen-strike', text: `${issue.code}: ${issue.message}` }));
  }
  return ul;
}

function buildSideCard(
  title: string,
  badge: string,
  card: PlanScorecard,
  isWinner: boolean,
): HTMLElement {
  const box = el('article', {
    className: `ag1-solo-col ag1-cricket-innings ${isWinner ? 'ag1-solo-winner-col' : ''}`,
  });
  const head = el('div', { className: 'ag1-solo-col-head' });
  head.append(
    el('h4', { className: 'ag1-solo-col-title', text: title }),
    el('span', { className: 'ag1-chip-badge', text: badge }),
  );
  if (isWinner) {
    head.append(
      el('span', {
        className: 'ag1-trio-ribbon',
        text: title === 'ENCORE TRIO' ? 'Trio wins' : 'Winner',
      }),
    );
  }
  const score = el('p', {
    className: 'ag1-cricket-score ag1-poster-num',
    text: `${String(card.rulesPassed)}/${String(card.errorCount)}`,
    attrs: {
      'aria-label': `${String(card.rulesPassed)} runs for ${String(card.errorCount)} wickets`,
    },
  });
  const summary = el('p', {
    className: 'ag1-solo-col-stat mono',
    text: `${String(card.rulesPassed)}/${String(card.totalRules)} rules passed · ${String(card.errorCount)} errors`,
  });
  box.append(head, score, buildOverBalls(card), summary, buildInningsIssues(card));
  return box;
}

function buildScorecardTable(solo: PlanScorecard, trio: PlanScorecard): HTMLElement {
  const tableWrap = scrollRegion('Solo vs Trio scorecard');
  const table = el('table', { className: 'ag1-ledger-table' });
  const thead = el('thead');
  const hr = el('tr');
  for (const h of ['Check', 'SOLO AI', 'ENCORE TRIO']) {
    hr.append(el('th', { text: h, attrs: { scope: 'col' } }));
  }
  thead.append(hr);
  const tbody = el('tbody');
  for (const [metric, left, right] of buildScorecardRows(solo, trio)) {
    const tr = el('tr');
    tr.append(
      el('td', { text: metric }),
      el('td', { className: 'mono', text: left }),
      el('td', { className: 'mono ag1-blue-ink', text: right }),
    );
    tbody.append(tr);
  }
  table.append(thead, tbody);
  tableWrap.append(table);
  return tableWrap;
}

function renderComparison(container: HTMLElement, plan: FinalPlan, solo: SoloResponse): void {
  clear(container);
  const cmp = compareSoloVsTrio(plan.input, solo, {
    schedule: plan.schedule,
    budget: plan.budget,
    checklist: plan.checklist,
  });
  const banner = el('div', { className: 'ag1-winner-banner', attrs: { role: 'status' } });
  const wicketDiff = Math.max(1, cmp.solo.errorCount - cmp.trio.errorCount);
  const resultText =
    cmp.winner === 'trio'
      ? `Trio won by ${String(wicketDiff)} wicket${wicketDiff === 1 ? '' : 's'}`
      : cmp.headline;
  banner.append(
    el('strong', { className: 'ag1-cricket-result', text: resultText }),
    el('span', { className: 'ag1-cricket-sub mono', text: cmp.headline }),
  );
  const split = el('div', { className: 'ag1-solo-split' });
  split.append(
    buildSideCard('SOLO AI', solo.label, cmp.solo, cmp.winner === 'solo'),
    buildSideCard('ENCORE TRIO', '3 agents + rules', cmp.trio, cmp.winner === 'trio'),
  );
  container.append(banner, split, buildScorecardTable(cmp.solo, cmp.trio));
}

/**
 * Builds the Solo vs Trio knockout Results tab panel.
 * @param plan Completed Encore Trio plan.
 * @returns Panel element.
 */
export function buildSoloPanel(plan: FinalPlan): HTMLElement {
  const panel = el('div', { className: 'ag1-solo-panel' });
  const intro = el('div', { className: 'ag1-solo-intro' });
  const runBtn = el('button', {
    className: 'btn btn-primary ag1-solo-run',
    text: 'Run the same brief through a single AI',
    attrs: { type: 'button' },
  });
  intro.append(
    el('h3', { className: 'ag1-judge-title', text: 'Solo AI vs Encore Trio Knockout' }),
    el('p', {
      className: 'ag1-judge-sub',
      text: 'Test whether one plain Gemini call matches three arguing agents + deterministic rules, scored on the exact same rule engine.',
    }),
    runBtn,
  );
  const results = el('div', { className: 'ag1-solo-results', attrs: { 'aria-live': 'polite' } });

  const cached = readCachedSolo(plan.input);
  if (cached) renderComparison(results, plan, cached);

  runBtn.addEventListener('click', () => {
    runBtn.disabled = true;
    clear(results);
    const spinner = el('div', { className: 'ag1-sketch-spinner', attrs: { role: 'status' } });
    spinner.append(
      el('span', { className: 'ag1-spinner-ring', attrs: { 'aria-hidden': 'true' } }),
      el('span', { text: 'Running single-shot AI and scoring both plans…' }),
    );
    results.append(spinner);
    void fetchSoloPlan(plan.input)
      .then((solo) => {
        renderComparison(results, plan, solo);
      })
      .finally(() => {
        runBtn.disabled = false;
      });
  });

  panel.append(intro, results);
  return panel;
}

/** Registered Solo vs Trio Results tab. */
export const SOLO_TAB: ToolTab = {
  key: 'solo',
  label: 'Solo vs Trio',
  build: buildSoloPanel,
};
