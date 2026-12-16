/**
 * @module ui/ag3/tab-vendors
 * F13 — "Vendors" Results tab: real nearby OpenStreetMap places by category,
 * WhatsApp quote-request buttons (via F12 templates), and a persistent per-plan
 * Quote Tracker comparing Crew estimates vs real vendor quotes.
 */
import {
  budgetAmountForCategory,
  buildGoogleMapsUrl,
  summarizeQuotes,
  VENDOR_CATEGORIES,
  type QuoteLineStatus,
  type VendorCategory,
  type VendorPlace,
  type VendorsResponse,
} from '../../core/ag3/vendors';
import { buildVendorEnquiryMessage } from '../../core/ag3/whatsapp';
import type { FinalPlan } from '../../core/types';
import { clear, el } from '../dom';
import { formatRupees } from '../format';
import type { ToolTab } from '../tools/types';
import {
  buildCityForm,
  buildExternalLink,
  buildMelaTabHeader,
  buildWhatsAppUrl,
  planStorageKey,
  readLocalJson,
  resolvePlanCity,
  writeLocalJson,
} from './shared';

async function fetchVendors(city: string, category: VendorCategory): Promise<VendorsResponse> {
  const url = `/api/vendors?city=${encodeURIComponent(city)}&category=${encodeURIComponent(category)}`;
  const res = await fetch(url);
  const body = (await res.json()) as Partial<VendorsResponse> & { readonly error?: string };
  if (!res.ok || !Array.isArray(body.vendors)) {
    throw new Error(body.error ?? 'Could not load nearby vendors.');
  }
  return {
    vendors: body.vendors as readonly VendorPlace[],
    ...(Array.isArray(body.unmatchedTerms) ? { unmatchedTerms: body.unmatchedTerms } : {}),
  };
}

function buildVendorCard(
  place: VendorPlace,
  plan: FinalPlan,
  category: VendorCategory,
): HTMLElement {
  const card = el('article', { className: 'ag3-card ag3-vendor-card' });
  const enquiry = buildVendorEnquiryMessage({
    plan,
    category,
    budgetAmount: budgetAmountForCategory(plan, category),
    lang: 'en',
    vendorName: place.name,
  });
  const actions = el('div', { className: 'ag3-btn-row' });
  actions.append(
    buildExternalLink('Open on map', place.osmUrl, 'btn btn-secondary btn-compact'),
    buildExternalLink(
      'Open in Google Maps',
      buildGoogleMapsUrl(place),
      'btn btn-secondary btn-compact',
    ),
    buildExternalLink('Request quote', buildWhatsAppUrl(enquiry), 'btn btn-primary btn-compact'),
  );
  card.append(
    el('h4', { className: 'ag3-subhead', text: place.name }),
    el('p', { className: 'ag3-muted', text: place.area }),
    actions,
  );
  return card;
}

function formatQuoteDiff(line: QuoteLineStatus): string {
  if (line.quoted === null) return `Plan: ${formatRupees(line.planned)}`;
  return line.diff > 0
    ? `+${formatRupees(line.diff)} over`
    : `${formatRupees(Math.abs(line.diff))} under`;
}

function buildQuoteRow(
  line: QuoteLineStatus,
  idx: number,
  onQuoteChange: (category: string, amount: number) => void,
): HTMLElement {
  const row = el('div', { className: 'ag3-quote-row' });
  const inputId = `ag3-quote-${String(idx)}`;
  const badge = el('span', {
    className: line.badge === 'Quoted' ? 'ag3-badge ag3-badge-quoted mono' : 'ag3-badge mono',
    text: line.badge,
  });
  const input = el('input', {
    className: 'ag3-input ag3-quote-input mono',
    id: inputId,
    attrs: {
      type: 'number',
      min: '0',
      step: '500',
      placeholder: String(line.planned),
      value: line.quoted !== null ? String(line.quoted) : '',
    },
  });
  input.addEventListener('change', () => {
    const val = Number(input.value);
    onQuoteChange(line.category, Number.isFinite(val) && val > 0 ? Math.round(val) : 0);
  });
  row.append(
    el('label', { className: 'ag3-label', text: line.category, attrs: { for: inputId } }),
    badge,
    input,
    el('span', {
      className: line.diff > 0 ? 'mono ag3-pen-text' : 'mono ag3-muted',
      text: formatQuoteDiff(line),
    }),
  );
  return row;
}

function formatTrackerSummary(
  plan: FinalPlan,
  quotes: Readonly<Record<string, number>>,
): {
  readonly text: string;
  readonly lines: readonly QuoteLineStatus[];
} {
  const s = summarizeQuotes(plan.budget, quotes);
  const delta =
    s.projectedDiff === 0
      ? 'On budget'
      : s.projectedDiff > 0
        ? `Over by ${formatRupees(s.projectedDiff)}`
        : `Under by ${formatRupees(Math.abs(s.projectedDiff))}`;
  return {
    text: `Quoted so far: ${formatRupees(s.totalQuotedSoFar)} (${String(s.quotedCount)}/${String(s.lines.length)} lines) · Projected: ${formatRupees(s.projectedTotal)} (${delta})`,
    lines: s.lines,
  };
}

function buildQuoteTracker(plan: FinalPlan): HTMLElement {
  const key = planStorageKey('quotes', plan);
  const quotes: Record<string, number> = { ...readLocalJson<Record<string, number>>(key, {}) };
  const section = el('section', { className: 'ag3-card ag3-quote-tracker' });
  const summaryEl = el('p', {
    className: 'mono ag3-quote-summary',
    attrs: { 'aria-live': 'polite' },
  });
  const list = el('div', { className: 'ag3-quote-list' });
  const renderTracker = (): void => {
    const { text, lines } = formatTrackerSummary(plan, quotes);
    summaryEl.textContent = text;
    clear(list);
    lines.forEach((line, idx) => {
      list.append(
        buildQuoteRow(line, idx, (cat, amount) => {
          quotes[cat] = amount;
          writeLocalJson(key, quotes);
          renderTracker();
        }),
      );
    });
  };
  section.append(
    el('h3', { className: 'ag3-headline', text: 'Quote tracker' }),
    el('p', {
      className: 'ag3-muted',
      text: 'Type real quotes (₹) as vendors reply to flip Crew estimates into Quoted lines.',
    }),
    summaryEl,
    list,
  );
  renderTracker();
  return section;
}

/** Empty state: OpenStreetMap is thin in many Indian cities, so offer a map search. */
function buildNoVendorsState(category: string, city: string): readonly HTMLElement[] {
  return [
    el('p', {
      className: 'ag3-muted',
      text: `OpenStreetMap has no ${category} listings for ${city} yet.`,
    }),
    buildExternalLink(
      `Search ${category}s in ${city} on Google Maps`,
      `https://www.google.com/maps/search/${encodeURIComponent(`${category} in ${city}`)}`,
      'btn btn-compact',
    ),
  ];
}

function loadVendorResults(options: {
  readonly host: HTMLElement;
  readonly plan: FinalPlan;
  readonly city: string;
  readonly category: VendorCategory;
  readonly isCurrent: () => boolean;
}): void {
  clear(options.host);
  options.host.append(
    el('p', { className: 'ag3-muted', text: `Searching ${options.category}s in ${options.city}…` }),
  );
  void fetchVendors(options.city, options.category)
    .then(({ vendors: places, unmatchedTerms }) => {
      if (!options.isCurrent()) return;
      clear(options.host);
      if (unmatchedTerms && unmatchedTerms.length > 0) {
        options.host.append(
          el('p', {
            className: 'ag3-muted',
            text: `No OpenStreetMap matches for "${unmatchedTerms.join('", "')}" in ${options.city}.`,
          }),
        );
      }
      if (places.length === 0) {
        options.host.append(...buildNoVendorsState(options.category, options.city));
        return;
      }
      const grid = el('div', { className: 'ag3-vendor-grid' });
      for (const place of places)
        grid.append(buildVendorCard(place, options.plan, options.category));
      options.host.append(grid);
    })
    .catch((error: unknown) => {
      if (!options.isCurrent()) return;
      const msg = error instanceof Error ? error.message : 'Unable to load vendors.';
      clear(options.host);
      options.host.append(el('p', { className: 'ag3-pen-text', text: msg }));
    });
}

function renderCategoryPills(
  host: HTMLElement,
  active: VendorCategory,
  onPick: (cat: VendorCategory) => void,
): void {
  clear(host);
  for (const cat of VENDOR_CATEGORIES) {
    const btn = el('button', {
      className: cat === active ? 'btn btn-primary btn-compact' : 'btn btn-secondary btn-compact',
      text: cat,
      attrs: { type: 'button', 'aria-pressed': String(cat === active) },
    });
    btn.addEventListener('click', () => {
      onPick(cat);
    });
    host.append(btn);
  }
}

function buildOsmCredit(): HTMLElement {
  const credit = el('p', { className: 'ag3-credit' });
  credit.append(
    buildExternalLink(
      '© OpenStreetMap contributors',
      'https://www.openstreetmap.org/copyright',
      'ag3-link',
    ),
  );
  return credit;
}

const VENDORS_HEADER = {
  title: 'Nearby vendors & quote tracker',
  subtitle: 'Real OpenStreetMap venues, caterers & decorators plus live quote tracking',
  icon: 'store' as const,
  accent: 'marigold' as const,
};

/**
 * Builds the "Vendors" Results tab panel.
 *
 * @param plan - Finished event plan.
 * @returns Panel container element.
 */
export function buildVendorsPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'ag3-panel ag3-vendors-panel' });
  let city = resolvePlanCity(plan);
  let category: VendorCategory = 'caterer';
  let seq = 0;
  const pills = el('div', {
    className: 'ag3-pill-bar',
    attrs: { role: 'group', 'aria-label': 'Vendor categories' },
  });
  const results = el('div', { className: 'ag3-vendor-results', attrs: { 'aria-live': 'polite' } });
  const refresh = (): void => {
    seq += 1;
    const token = seq;
    renderCategoryPills(pills, category, (next) => {
      category = next;
      refresh();
    });
    loadVendorResults({ host: results, plan, city, category, isCurrent: () => token === seq });
  };
  const cityForm = buildCityForm({
    id: 'ag3-vendor-city',
    initialCity: city,
    buttonLabel: 'Find vendors',
    onSubmit: (next) => {
      city = next;
      refresh();
    },
  });
  wrap.append(
    buildMelaTabHeader(VENDORS_HEADER),
    cityForm,
    pills,
    results,
    buildOsmCredit(),
    buildQuoteTracker(plan),
  );
  refresh();
  return wrap;
}

/** Tool tab descriptor for F13 ("Vendors"). */
export const VENDORS_TOOL_TAB: ToolTab = {
  key: 'vendors',
  label: 'Vendors',
  build: buildVendorsPanel,
};
