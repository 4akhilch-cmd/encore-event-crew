/**
 * @module ui/ag1/market-check
 * Additive "Market check" card for the Budget tab showing each budget line
 * against sourced Indian market ranges, status badges, and verified https://
 * source links.
 */
import {
  buildVendorQuoteMessage,
  checkBudgetAgainstMarket,
  type MarketCheckStatus,
  type MarketLineCheck,
} from '../../core/ag1/market-rates';
import type { FinalPlan } from '../../core/types';
import { el, scrollRegion } from '../dom';
import { formatRupees } from '../format';
import { externalLinkIcon } from './utsav-icons';

const STATUS_LABELS: Readonly<Record<MarketCheckStatus, string>> = {
  within: 'Within range',
  below: 'Below market',
  above: 'Above market',
  'no-data': 'No published rate',
};

function buildSourceCell(line: MarketLineCheck): HTMLElement {
  const sourceTd = el('td');
  if (line.sourceUrl && line.sourceName) {
    const anchor = el('a', {
      className: 'ag1-fix-link ag1-source-link',
      attrs: {
        href: line.sourceUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        'aria-label': `${line.sourceName} (opens in new tab)`,
      },
    });
    anchor.append(el('span', { text: 'source' }), externalLinkIcon());
    sourceTd.append(anchor);
  } else {
    sourceTd.textContent = '—';
  }
  return sourceTd;
}

function buildQuoteButton(plan: FinalPlan, line: MarketLineCheck): HTMLElement {
  const btn = el('button', {
    className: 'btn btn-secondary ag1-quote-btn',
    text: 'Ask for a quote',
    attrs: { type: 'button' },
  });
  btn.addEventListener('click', () => {
    const msg = buildVendorQuoteMessage(plan, line);
    if (typeof navigator !== 'undefined' && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(msg).catch(() => undefined);
    }
    btn.textContent = 'Copied!';
  });
  return btn;
}

function buildMarketRow(plan: FinalPlan, line: MarketLineCheck): HTMLElement {
  const tr = el('tr');
  const badge = el('span', {
    className: `ag1-origin-badge ag1-mkt-${line.status}`,
    text: STATUS_LABELS[line.status],
  });
  const statusTd = el('td');
  statusTd.append(badge);
  if (line.status === 'below') {
    statusTd.append(
      el('p', {
        className: 'ag1-mkt-warn',
        text: 'Below the published range: confirm what is included.',
      }),
    );
  }
  if (line.status === 'above') {
    statusTd.append(buildQuoteButton(plan, line));
  }
  const rangeText =
    line.scaledLow !== undefined && line.scaledHigh !== undefined
      ? `${formatRupees(line.scaledLow)} – ${formatRupees(line.scaledHigh)}`
      : '—';
  tr.append(
    el('td', { className: 'cell-strong', text: line.category }),
    el('td', { className: 'mono', text: formatRupees(line.amount) }),
    el('td', { className: 'mono', text: rangeText }),
    statusTd,
    buildSourceCell(line),
  );
  return tr;
}

/**
 * Builds the "Market check" card comparing a plan's budget against published
 * Indian market ranges. Designed to mount under the Budget tab table.
 * @param plan Completed event plan.
 * @returns Card section element.
 */
export function buildMarketCheckCard(plan: FinalPlan): HTMLElement {
  const report = checkBudgetAgainstMarket(plan);
  const card = el('section', {
    className: 'ag1-market-card',
    attrs: { 'aria-label': 'Market check' },
  });
  card.append(
    el('h3', { className: 'ag1-judge-h4', text: `Market check (${report.cityUsed})` }),
    ...(report.fallbackNotice
      ? [el('p', { className: 'ag1-crew-note', text: report.fallbackNotice })]
      : []),
    el('p', { className: 'ag1-audit-meta mono', text: report.summaryText }),
  );
  const wrap = scrollRegion('Market rate comparison');
  const table = el('table', { className: 'ag1-ledger-table' });
  const thead = el('thead');
  const hr = el('tr');
  for (const col of ['Category', 'Planned', 'Market range', 'Status', 'Source']) {
    hr.append(el('th', { text: col, attrs: { scope: 'col' } }));
  }
  thead.append(hr);
  const tbody = el('tbody');
  for (const line of report.lines) {
    tbody.append(buildMarketRow(plan, line));
  }
  table.append(thead, tbody);
  wrap.append(table);
  card.append(wrap);
  return card;
}
