/**
 * @module ui/ag3/tab-guests
 * F14 — "Guests" Results tab: guest list editor, bulk paste, delete with undo,
 * live confirmed/expected/plate counts, diet split bar, catering budget delta,
 * and "Invite all on WhatsApp" action (reusing F12 invite template).
 */
import {
  exportSeatingCsv,
  parseBulkGuestLines,
  summarizeGuests,
  summarizeWeddingFunctions,
  WEDDING_FUNCTIONS,
  type DietPreference,
  type GuestRecord,
  type GuestSide,
  type GuestSummary,
  type RsvpStatus,
  type WeddingFunction,
} from '../../core/ag3/guests';
import { buildGuestInviteMessage } from '../../core/ag3/whatsapp';
import type { FinalPlan } from '../../core/types';
import { clear, el, setCssVar } from '../dom';
import { formatRupees } from '../format';
import type { ToolTab } from '../tools/types';
import {
  buildExternalLink,
  buildMelaTabHeader,
  buildWhatsAppUrl,
  planStorageKey,
  readLocalJson,
  writeLocalJson,
} from './shared';

const PERCENT_SCALE = 100;
const SIDES: readonly GuestSide[] = ['host', 'bride', 'groom', 'other'];
const RSVPS: readonly RsvpStatus[] = ['yes', 'maybe', 'no'];
const DIETS: readonly DietPreference[] = ['veg', 'jain', 'non-veg', 'vegan'];

function makeSelect<T extends string>(
  id: string,
  options: readonly T[],
  value: T,
): HTMLSelectElement {
  const select = el('select', { className: 'ag3-select', id });
  for (const opt of options) {
    const o = el('option', { text: opt, attrs: { value: opt } });
    if (opt === value) o.selected = true;
    select.append(o);
  }
  return select;
}

function buildDietBar(summary: GuestSummary): HTMLElement {
  const wrap = el('div', { className: 'ag3-diet-wrap' });
  const { veg, jain, nonVeg, vegan } = summary.dietCounts;
  const total = Math.max(1, veg + jain + nonVeg + vegan);
  const track = el('div', {
    className: 'ag3-diet-bar',
    attrs: {
      role: 'img',
      'aria-label': `Diet split: ${String(veg)} veg, ${String(jain)} Jain, ${String(nonVeg)} non-veg, ${String(vegan)} vegan`,
    },
  });
  const segments: readonly [string, number][] = [
    ['ag3-diet-veg', veg],
    ['ag3-diet-jain', jain],
    ['ag3-diet-nonveg', nonVeg],
    ['ag3-diet-vegan', vegan],
  ];
  for (const [cls, count] of segments) {
    const seg = el('div', { className: `ag3-diet-seg ${cls}` });
    setCssVar(seg, '--seg-pct', `${String(Math.round((count / total) * PERCENT_SCALE))}%`);
    track.append(seg);
  }
  wrap.append(
    track,
    el('p', {
      className: 'ag3-muted mono',
      text: `Veg: ${String(veg)} · Jain: ${String(jain)} · Non-veg: ${String(nonVeg)} · Vegan: ${String(vegan)}`,
    }),
  );
  return wrap;
}

function buildStatsStrip(summary: GuestSummary): HTMLElement {
  const wrap = el('div', { className: 'ag3-card' });
  const grid = el('dl', {
    className: 'ag3-chip-grid',
    attrs: { 'aria-label': 'Guest headcounts' },
  });
  const deltaText =
    summary.cateringDiff > 0
      ? `Over by ${formatRupees(summary.cateringDiff)}`
      : `Under by ${formatRupees(Math.abs(summary.cateringDiff))}`;
  const chips: readonly [string, string, boolean][] = [
    ['Confirmed heads', String(summary.confirmedHeads), false],
    ['Expected heads', String(summary.expectedHeads), false],
    ['Plates (+5% buffer)', String(summary.plateCount), false],
    [
      `Catering (${formatRupees(summary.perPlateCost)}/plate)`,
      `${formatRupees(summary.cateringEstimate)} (${deltaText})`,
      summary.cateringDiff > 0,
    ],
  ];
  for (const [label, val, isOver] of chips) {
    const chip = el('div', { className: 'ag3-chip' });
    chip.append(
      el('dt', { className: 'ag3-chip-label', text: label }),
      el('dd', {
        className: isOver ? 'ag3-chip-val mono ag3-pen-text' : 'ag3-chip-val mono',
        text: val,
      }),
    );
    grid.append(chip);
  }
  wrap.append(grid, buildDietBar(summary));
  return wrap;
}

function labeledField(label: string, id: string, control: HTMLElement): readonly HTMLElement[] {
  return [el('label', { className: 'ag3-label', text: label, attrs: { for: id } }), control];
}

function createGuestFormInputs(): {
  readonly nameIn: HTMLInputElement;
  readonly phoneIn: HTMLInputElement;
  readonly sideSel: HTMLSelectElement;
  readonly rsvpSel: HTMLSelectElement;
  readonly dietSel: HTMLSelectElement;
  readonly plusIn: HTMLInputElement;
  readonly fields: HTMLElement;
} {
  const nameIn = el('input', {
    className: 'ag3-input',
    id: 'ag3-g-name',
    attrs: { type: 'text', placeholder: 'Guest name', required: 'true', maxlength: '80' },
  });
  const phoneIn = el('input', {
    className: 'ag3-input',
    id: 'ag3-g-phone',
    attrs: { type: 'tel', placeholder: 'Phone (optional)', maxlength: '20' },
  });
  const sideSel = makeSelect('ag3-g-side', SIDES, 'host');
  const rsvpSel = makeSelect('ag3-g-rsvp', RSVPS, 'yes');
  const dietSel = makeSelect('ag3-g-diet', DIETS, 'veg');
  const plusIn = el('input', {
    className: 'ag3-input mono',
    id: 'ag3-g-plus',
    attrs: { type: 'number', min: '0', max: '10', value: '0' },
  });
  const fields = el('div', { className: 'ag3-guest-fields' });
  fields.append(
    ...labeledField('Name', 'ag3-g-name', nameIn),
    ...labeledField('Phone', 'ag3-g-phone', phoneIn),
    ...labeledField('Side', 'ag3-g-side', sideSel),
    ...labeledField('RSVP', 'ag3-g-rsvp', rsvpSel),
    ...labeledField('Diet', 'ag3-g-diet', dietSel),
    ...labeledField('+1s', 'ag3-g-plus', plusIn),
  );
  return { nameIn, phoneIn, sideSel, rsvpSel, dietSel, plusIn, fields };
}

function buildAddGuestForm(onAdd: (guest: Omit<GuestRecord, 'id'>) => void): HTMLFormElement {
  const form = el('form', { className: 'ag3-card ag3-guest-form' });
  const c = createGuestFormInputs();
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = c.nameIn.value.trim();
    if (!name) return;
    onAdd({
      name,
      phone: c.phoneIn.value.trim(),
      side: c.sideSel.value as GuestSide,
      rsvp: c.rsvpSel.value as RsvpStatus,
      diet: c.dietSel.value as DietPreference,
      plusOnes: Math.max(0, Number(c.plusIn.value) || 0),
    });
    c.nameIn.value = '';
    c.phoneIn.value = '';
    c.plusIn.value = '0';
  });
  form.append(
    c.fields,
    el('button', {
      className: 'btn btn-primary btn-compact',
      text: 'Add guest',
      attrs: { type: 'submit' },
    }),
  );
  return form;
}

function buildBulkPasteBox(onBulkAdd: (raw: string) => void): HTMLElement {
  const details = el('details', { className: 'ag3-card ag3-details' });
  details.append(el('summary', { text: 'Bulk paste names, CSV, or WhatsApp lines' }));
  const area = el('textarea', {
    className: 'ag3-textarea',
    id: 'ag3-g-bulk',
    attrs: {
      rows: '4',
      placeholder: 'Aarav Sharma - 9876543210\nMeera Nair,9811122233,bride,yes,jain,1',
    },
  });
  const btn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Add all names',
    attrs: { type: 'button' },
  });
  btn.addEventListener('click', () => {
    if (!area.value.trim()) return;
    onBulkAdd(area.value);
    area.value = '';
  });
  details.append(
    ...labeledField('One per line (Name, Name - Phone, or CSV)', 'ag3-g-bulk', area),
    btn,
  );
  return details;
}

function buildWeddingFnChips(guests: readonly GuestRecord[]): HTMLElement {
  const card = el('div', { className: 'ag3-card' });
  card.append(
    el('h4', { className: 'ag3-subhead', text: 'Wedding function plate counts (+5% buffer)' }),
  );
  const grid = el('dl', {
    className: 'ag3-chip-grid',
    attrs: { 'aria-label': 'Wedding function counts' },
  });
  for (const row of summarizeWeddingFunctions(guests)) {
    const chip = el('div', { className: 'ag3-chip' });
    chip.append(
      el('dt', { className: 'ag3-chip-label', text: row.fn.toUpperCase() }),
      el('dd', {
        className: 'ag3-chip-val mono',
        text: `${String(row.plateCount)} plates (${String(row.expectedHeads)} exp)`,
      }),
    );
    grid.append(chip);
  }
  card.append(grid);
  return card;
}

function buildFnToggles(
  g: GuestRecord,
  onUpdate: (id: string, patch: Partial<GuestRecord>) => void,
): HTMLElement {
  const wrap = el('div', { className: 'ag3-pill-bar' });
  const active = new Set<WeddingFunction>(g.functions ?? ['wedding', 'reception']);
  for (const fn of WEDDING_FUNCTIONS) {
    const on = active.has(fn);
    const btn = el('button', {
      className: on ? 'btn btn-primary btn-compact' : 'btn btn-secondary btn-compact',
      text: fn.slice(0, 3).toUpperCase(),
      attrs: {
        type: 'button',
        'aria-pressed': String(on),
        'aria-label': `${fn} for ${g.name}`,
      },
    });
    btn.addEventListener('click', () => {
      if (active.has(fn)) active.delete(fn);
      else active.add(fn);
      onUpdate(g.id, { functions: [...active] });
    });
    wrap.append(btn);
  }
  return wrap;
}

function downloadSeatingCsv(guests: readonly GuestRecord[], plan: FinalPlan): void {
  const csv = exportSeatingCsv(guests, plan.input.eventType === 'wedding');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = el('a', {
    attrs: { href: url, download: `encore-guests-${plan.input.eventDate}.csv` },
  });
  document.body.append(a);
  a.click();
  a.remove();
  globalThis.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

function buildGuestRow(
  g: GuestRecord,
  isWedding: boolean,
  onUpdate: (id: string, patch: Partial<GuestRecord>) => void,
  onDelete: (id: string) => void,
): HTMLElement {
  const row = el('li', { className: 'ag3-guest-row' });
  const meta = g.phone ? `${g.side} · ${g.phone}` : g.side;
  const rsvpSel = makeSelect(`ag3-r-${g.id}`, RSVPS, g.rsvp);
  rsvpSel.setAttribute('aria-label', `RSVP for ${g.name}`);
  rsvpSel.addEventListener('change', () => {
    onUpdate(g.id, { rsvp: rsvpSel.value as RsvpStatus });
  });
  const dietSel = makeSelect(`ag3-d-${g.id}`, DIETS, g.diet);
  dietSel.setAttribute('aria-label', `Diet for ${g.name}`);
  dietSel.addEventListener('change', () => {
    onUpdate(g.id, { diet: dietSel.value as DietPreference });
  });
  const delBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Delete',
    attrs: { type: 'button', 'aria-label': `Delete ${g.name}` },
  });
  delBtn.addEventListener('click', () => {
    onDelete(g.id);
  });
  row.append(
    el('div', {
      className: 'ag3-guest-info',
      text: `${g.name}${g.plusOnes > 0 ? ` (+${String(g.plusOnes)})` : ''} — ${meta}`,
    }),
    rsvpSel,
    dietSel,
    delBtn,
  );
  if (isWedding) row.append(buildFnToggles(g, onUpdate));
  return row;
}

function renderGuestListSection(options: {
  readonly host: HTMLElement;
  readonly plan: FinalPlan;
  readonly guests: readonly GuestRecord[];
  readonly lastDeleted: GuestRecord | null;
  readonly onUndo: () => void;
  readonly onUpdate: (id: string, patch: Partial<GuestRecord>) => void;
  readonly onDelete: (id: string) => void;
}): void {
  const isWedding = options.plan.input.eventType === 'wedding';
  clear(options.host);
  options.host.append(buildStatsStrip(summarizeGuests(options.guests, options.plan)));
  if (isWedding) options.host.append(buildWeddingFnChips(options.guests));
  if (options.lastDeleted) {
    const undoBar = el('div', { className: 'ag3-btn-row ag3-undo-bar' });
    const undoBtn = el('button', {
      className: 'btn btn-secondary btn-compact',
      text: `Undo delete "${options.lastDeleted.name}"`,
      attrs: { type: 'button' },
    });
    undoBtn.addEventListener('click', options.onUndo);
    undoBar.append(undoBtn);
    options.host.append(undoBar);
  }
  const list = el('ul', { className: 'ag3-guest-list' });
  if (options.guests.length === 0) {
    list.append(
      el('li', {
        className: 'ag3-muted',
        text: 'No guests added yet — add one above or bulk paste your list.',
      }),
    );
  } else {
    for (const g of options.guests) {
      list.append(buildGuestRow(g, isWedding, options.onUpdate, options.onDelete));
    }
  }
  options.host.append(list);
}

class GuestStore {
  private readonly key: string;
  private guests: GuestRecord[];
  private lastDeleted: GuestRecord | null = null;
  private idSeq: number;

  constructor(
    private readonly plan: FinalPlan,
    private readonly liveHost: HTMLElement,
  ) {
    this.key = planStorageKey('guests', plan);
    this.guests = [...readLocalJson<GuestRecord[]>(this.key, [])];
    this.idSeq = this.guests.length + 1;
  }

  private nextId = (): string => `g-${String(Date.now())}-${String(++this.idSeq)}`;

  addOne = (entry: Omit<GuestRecord, 'id'>): void => {
    this.commit([{ id: this.nextId(), ...entry }, ...this.guests]);
  };

  addBulk = (raw: string): void => {
    this.commit([...parseBulkGuestLines(raw, this.nextId), ...this.guests]);
  };

  exportCsv = (): void => {
    downloadSeatingCsv(this.guests, this.plan);
  };

  render = (): void => {
    this.commit(this.guests);
  };

  private commit(next: GuestRecord[], deleted: GuestRecord | null = this.lastDeleted): void {
    this.guests = next;
    this.lastDeleted = deleted;
    writeLocalJson(this.key, this.guests);
    renderGuestListSection({
      host: this.liveHost,
      plan: this.plan,
      guests: this.guests,
      lastDeleted: this.lastDeleted,
      onUndo: () => {
        if (this.lastDeleted) this.commit([this.lastDeleted, ...this.guests], null);
      },
      onUpdate: (id, patch) => {
        this.commit(this.guests.map((item) => (item.id === id ? { ...item, ...patch } : item)));
      },
      onDelete: (id) => {
        const removed = this.guests.find((item) => item.id === id) ?? null;
        this.commit(
          this.guests.filter((item) => item.id !== id),
          removed,
        );
      },
    });
  }
}

/**
 * Builds the "Guests" Results tab panel.
 *
 * @param plan - Finished event plan.
 * @returns Panel container element.
 */
export function buildGuestsPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'ag3-panel ag3-guests-panel' });
  const liveHost = el('div', { className: 'ag3-guests-live', attrs: { 'aria-live': 'polite' } });
  const inviteBar = el('div', { className: 'ag3-btn-row' });
  const store = new GuestStore(plan, liveHost);
  const csvBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Export seating CSV',
    attrs: { type: 'button' },
  });
  csvBtn.addEventListener('click', store.exportCsv);
  inviteBar.append(
    buildExternalLink(
      'Invite all on WhatsApp',
      buildWhatsAppUrl(buildGuestInviteMessage(plan, 'en')),
      'btn btn-primary btn-compact',
    ),
    csvBtn,
  );
  wrap.append(
    buildMelaTabHeader({
      title: 'Guests, RSVPs & plate counts',
      subtitle: 'Track confirmed heads, diet splits, wedding functions & catering impact',
      icon: 'users',
      accent: 'rani',
    }),
    inviteBar,
    buildAddGuestForm(store.addOne),
    buildBulkPasteBox(store.addBulk),
    liveHost,
  );
  store.render();
  return wrap;
}

/** Tool tab descriptor for F14 ("Guests"). */
export const GUESTS_TOOL_TAB: ToolTab = {
  key: 'guests',
  label: 'Guests',
  build: buildGuestsPanel,
};
