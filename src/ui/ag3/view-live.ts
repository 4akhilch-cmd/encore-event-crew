/**
 * @module ui/ag3/view-live
 * F9 — Full-screen, high-contrast Event-Day Live Mode (`#live=<payload>`).
 * Displays a live 1-second clock, NOW/NEXT cards with progress bar and mm:ss
 * countdown, delay shifting (+10 min / -5 min / Undo), Mark done, simulate-time
 * slider for demos, localStorage persistence, and Space/L keyboard shortcuts.
 */
import {
  computeLiveSnapshot,
  formatClockMin,
  formatCountdown,
  generateRunSheet,
  shiftRunSheet,
  type LiveSnapshot,
  type RunSheetItem,
} from '../../core/ag3/run-sheet';
import { decodeHashPayload, LivePayloadSchema, type LivePayload } from '../../lib/ag3/hash-payload';
import { clear, el, setCssVar } from '../dom';
import type { AppView } from '../tools/types';
import {
  buildCopyCurrentLink,
  readLocalJson,
  renderInvalidViewError,
  setViewTitle,
  writeLocalJson,
} from './shared';

const TICK_MS = 1000;
const LATE_SHIFT_MIN = 10;
const EARLY_SHIFT_MIN = -5;
const SECONDS_PER_MIN = 60;
const MINUTES_PER_HOUR = 60;
const SIM_PAD_MIN = 15;

interface PersistedLiveState {
  readonly doneIds: readonly string[];
  readonly items: readonly RunSheetItem[];
}

interface LiveController {
  items: readonly RunSheetItem[];
  doneIds: Set<string>;
  undoStack: { readonly items: readonly RunSheetItem[]; readonly doneIds: readonly string[] }[];
  simEnabled: boolean;
  simMin: number;
}

function currentClockMin(): number {
  const now = new Date();
  return now.getHours() * MINUTES_PER_HOUR + now.getMinutes() + now.getSeconds() / SECONDS_PER_MIN;
}

function formatLiveClock(minOfDay: number): string {
  const whole = Math.floor(minOfDay);
  const secs = Math.floor((minOfDay - whole) * SECONDS_PER_MIN);
  const base = formatClockMin(whole);
  const parts = base.split(' ');
  return `${parts[0] ?? base}:${String(secs).padStart(2, '0')} ${parts[1] ?? ''}`.trim();
}

function buildNowCard(snap: LiveSnapshot): HTMLElement {
  const nowCard = el('section', { className: 'ag3-live-now' });
  nowCard.append(el('span', { className: 'ag3-live-badge', text: 'NOW' }));
  if (!snap.activeItem) {
    nowCard.append(el('h2', { className: 'ag3-live-title', text: 'All cues complete!' }));
    return nowCard;
  }
  const ring = el('div', { className: 'ag3-progress-ring', attrs: { 'aria-hidden': 'true' } });
  setCssVar(ring, '--progress-pct', `${String(snap.progressPct)}%`);
  ring.append(
    el('span', { className: 'ag3-progress-ring-val mono', text: `${String(snap.progressPct)}%` }),
  );
  const nowRow = el('div', { className: 'ag3-live-now-row' });
  const nowInfo = el('div');
  nowInfo.append(
    el('h2', { className: 'ag3-live-title', text: snap.activeItem.title }),
    el('p', {
      className: 'ag3-live-meta',
      text: `Owner: ${snap.activeItem.owner.toUpperCase()} · ${String(snap.minutesLeft)} min left`,
    }),
    el('p', { className: 'ag3-live-cue', text: snap.activeItem.cue }),
  );
  nowRow.append(ring, nowInfo);
  nowCard.append(nowRow);
  return nowCard;
}

function buildNowNextCards(snap: LiveSnapshot): HTMLElement {
  const grid = el('div', { className: 'ag3-live-cards' });
  const nextCard = el('section', { className: 'ag3-live-next' });
  nextCard.append(el('span', { className: 'ag3-live-badge', text: 'NEXT' }));
  if (snap.nextItem) {
    nextCard.append(
      el('h3', { className: 'ag3-live-next-title', text: snap.nextItem.title }),
      el('p', {
        className: 'mono ag3-live-countdown',
        text: `Starts in ${formatCountdown(snap.nextStartsInSec)} (${formatClockMin(snap.nextItem.startMin)})`,
      }),
      el('p', { className: 'ag3-live-meta', text: `Owner: ${snap.nextItem.owner.toUpperCase()}` }),
    );
  } else {
    nextCard.append(
      el('p', { className: 'ag3-live-meta', text: 'No further items on run sheet.' }),
    );
  }
  grid.append(buildNowCard(snap), nextCard);
  return grid;
}

function buildRunSheetList(items: readonly RunSheetItem[], snap: LiveSnapshot): HTMLElement {
  const list = el('ol', { className: 'ag3-live-list' });
  items.forEach((item, idx) => {
    const status = snap.statuses[idx] ?? 'upcoming';
    const li = el('li', { className: `ag3-live-row ag3-live-${status}` });
    li.append(
      el('span', { className: 'mono ag3-live-time', text: formatClockMin(item.startMin) }),
      el('span', { className: 'ag3-live-row-title', text: item.title }),
      el('span', { className: 'ag3-live-owner mono', text: item.owner }),
      el('span', { className: 'ag3-live-state mono', text: status.toUpperCase() }),
    );
    list.append(li);
  });
  return list;
}

function buildSimControls(ctrl: LiveController, onChange: () => void): HTMLElement {
  const first = ctrl.items[0]?.startMin ?? 1080;
  const last = ctrl.items[ctrl.items.length - 1];
  const minVal = String(first - SIM_PAD_MIN);
  const maxVal = String((last ? last.startMin + last.durationMin : first + 180) + SIM_PAD_MIN);
  const wrap = el('div', { className: 'ag3-live-sim' });
  const check = el('input', { id: 'ag3-sim-toggle', attrs: { type: 'checkbox' } });
  const checkLabel = el('label', {
    className: 'ag3-label',
    text: 'Simulate event time',
    attrs: { for: 'ag3-sim-toggle' },
  });
  const slider = el('input', {
    id: 'ag3-sim-slider',
    attrs: { type: 'range', min: minVal, max: maxVal, value: String(Math.round(ctrl.simMin)) },
  });
  const sliderLabel = el('label', {
    className: 'mono ag3-live-sim-readout',
    text: formatClockMin(ctrl.simMin),
    attrs: { for: 'ag3-sim-slider' },
  });
  check.addEventListener('change', () => {
    ctrl.simEnabled = check.checked;
    onChange();
  });
  slider.addEventListener('input', () => {
    ctrl.simEnabled = true;
    check.checked = true;
    ctrl.simMin = Number(slider.value);
    sliderLabel.textContent = formatClockMin(ctrl.simMin);
    onChange();
  });
  wrap.append(check, checkLabel, slider, sliderLabel);
  return wrap;
}

function speakNextCue(snap: LiveSnapshot): void {
  const synth = globalThis.speechSynthesis as SpeechSynthesis | undefined;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
  const line = snap.nextItem
    ? `Next up at ${formatClockMin(snap.nextItem.startMin)}: ${snap.nextItem.title}, owner ${snap.nextItem.owner}.`
    : 'All scheduled cues are complete.';
  synth.cancel();
  synth.speak(new SpeechSynthesisUtterance(line));
}

function toggleFullscreen(): void {
  const doc = document as Document & {
    readonly fullscreenElement?: Element | null;
    exitFullscreen?: () => Promise<void>;
  };
  const rootEl = document.documentElement as HTMLElement & {
    requestFullscreen?: () => Promise<void>;
  };
  if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') {
    void doc.exitFullscreen().catch(() => undefined);
  } else if (typeof rootEl.requestFullscreen === 'function') {
    void rootEl.requestFullscreen().catch(() => undefined);
  }
}

function requestScreenWakeLock(statusEl: HTMLElement): void {
  const nav = globalThis.navigator as {
    readonly wakeLock?: { request?: (type: 'screen') => Promise<unknown> };
  };
  const req = nav.wakeLock?.request;
  if (typeof req !== 'function') return;
  void req
    .call(nav.wakeLock, 'screen')
    .then(() => {
      statusEl.textContent = 'Screen awake';
    })
    .catch(() => undefined);
}

function buildTickerForm(onShow: (msg: string) => void, onClear: () => void): HTMLFormElement {
  const form = el('form', { className: 'ag3-city-bar' });
  const input = el('input', {
    className: 'ag3-input',
    id: 'ag3-live-ticker-input',
    attrs: { type: 'text', placeholder: 'Type announcement for big screen…', maxlength: '120' },
  });
  const clearBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Clear',
    attrs: { type: 'button' },
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const msg = input.value.trim();
    if (msg) onShow(msg);
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    onClear();
  });
  form.append(
    el('label', {
      className: 'ag3-label',
      text: 'Ticker',
      attrs: { for: 'ag3-live-ticker-input' },
    }),
    input,
    el('button', {
      className: 'btn btn-secondary btn-compact',
      text: 'Show ticker',
      attrs: { type: 'submit' },
    }),
    clearBtn,
  );
  return form;
}

function buildTickerBar(): HTMLElement {
  const wrap = el('div', { className: 'ag3-ticker-wrap' });
  const banner = el('div', {
    className: 'ag3-ticker-banner',
    attrs: { role: 'status', 'aria-live': 'polite', hidden: 'true' },
  });
  const bannerText = el('span', { className: 'ag3-ticker-text' });
  banner.append(bannerText);
  wrap.append(
    banner,
    buildTickerForm(
      (msg) => {
        bannerText.textContent = msg;
        banner.removeAttribute('hidden');
      },
      () => {
        bannerText.textContent = '';
        banner.setAttribute('hidden', 'true');
      },
    ),
  );
  return wrap;
}

function buildLiveActions(options: {
  readonly onDone: () => void;
  readonly onLate: () => void;
  readonly onEarly: () => void;
  readonly onUndo: () => void;
  readonly onCallNext: () => void;
}): HTMLElement {
  const bar = el('div', { className: 'ag3-btn-row ag3-live-actions' });
  const specs: readonly [string, string, () => void][] = [
    ['Mark done (Space)', 'btn btn-primary', options.onDone],
    ["We're running late +10 min (L)", 'btn btn-secondary', options.onLate],
    ['-5 min', 'btn btn-secondary', options.onEarly],
    ['Undo', 'btn btn-secondary', options.onUndo],
    ['Call next (voice)', 'btn btn-secondary', options.onCallNext],
    ['Fullscreen', 'btn btn-secondary', toggleFullscreen],
  ];
  for (const [text, className, handler] of specs) {
    const btn = el('button', { className, text, attrs: { type: 'button' } });
    btn.addEventListener('click', handler);
    bar.append(btn);
  }
  return bar;
}

function wireLiveRuntime(options: {
  readonly onTick: () => void;
  readonly onDone: () => void;
  readonly onLate: () => void;
}): void {
  const timer = globalThis.setInterval(options.onTick, TICK_MS);
  if (typeof globalThis.addEventListener !== 'function') return;
  globalThis.addEventListener('keydown', (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (event.code === 'Space') {
      event.preventDefault();
      options.onDone();
    } else if (event.key.toLowerCase() === 'l') {
      options.onLate();
    }
  });
  globalThis.addEventListener('hashchange', () => {
    globalThis.clearInterval(timer);
  });
}

function createLiveState(payload: LivePayload): {
  readonly storageKey: string;
  readonly ctrl: LiveController;
} {
  const storageKey = `encore:ag3:live:${payload.id}`;
  const defaultItems = generateRunSheet(payload);
  const saved = readLocalJson<PersistedLiveState | null>(storageKey, null);
  const items = saved && saved.items.length > 0 ? saved.items : defaultItems;
  return {
    storageKey,
    ctrl: {
      items,
      doneIds: new Set(saved?.doneIds ?? []),
      undoStack: [],
      simEnabled: false,
      simMin: (items[0]?.startMin ?? 1080) + SIM_PAD_MIN,
    },
  };
}

function createLiveMutators(
  storageKey: string,
  ctrl: LiveController,
  activeTime: () => number,
  renderDynamic: () => void,
): {
  readonly markDone: () => void;
  readonly shiftBy: (delta: number) => void;
  readonly undo: () => void;
} {
  const commit = (): void => {
    writeLocalJson(storageKey, { items: ctrl.items, doneIds: [...ctrl.doneIds] });
    renderDynamic();
  };
  return {
    markDone: () => {
      const snap = computeLiveSnapshot(ctrl.items, ctrl.doneIds, activeTime());
      if (!snap.activeItem) return;
      ctrl.undoStack.push({ items: ctrl.items, doneIds: [...ctrl.doneIds] });
      ctrl.doneIds.add(snap.activeItem.id);
      commit();
    },
    shiftBy: (delta: number) => {
      const snap = computeLiveSnapshot(ctrl.items, ctrl.doneIds, activeTime());
      ctrl.undoStack.push({ items: ctrl.items, doneIds: [...ctrl.doneIds] });
      ctrl.items = shiftRunSheet(ctrl.items, snap.activeIndex >= 0 ? snap.activeIndex : 0, delta);
      commit();
    },
    undo: () => {
      const prev = ctrl.undoStack.pop();
      if (!prev) return;
      ctrl.items = prev.items;
      ctrl.doneIds = new Set(prev.doneIds);
      commit();
    },
  };
}

function buildLiveHeader(title: string): {
  readonly header: HTMLElement;
  readonly clockEl: HTMLElement;
  readonly wakeBadge: HTMLElement;
} {
  const header = el('header', { className: 'ag3-live-header' });
  const clockEl = el('div', { className: 'ag3-live-clock mono', attrs: { 'aria-live': 'off' } });
  const wakeBadge = el('span', { className: 'ag3-badge mono' });
  const nav = el('div', { className: 'ag3-btn-row' });
  nav.append(
    buildCopyCurrentLink('Copy live link'),
    el('a', {
      className: 'btn btn-secondary btn-compact',
      text: '← Back to planner',
      attrs: { href: '/' },
    }),
  );
  header.append(el('h1', { className: 'ag3-live-heading', text: title }), clockEl, wakeBadge, nav);
  return { header, clockEl, wakeBadge };
}

function buildBoundActions(
  mut: ReturnType<typeof createLiveMutators>,
  ctrl: LiveController,
  activeTime: () => number,
): HTMLElement {
  return buildLiveActions({
    onDone: mut.markDone,
    onLate: () => {
      mut.shiftBy(LATE_SHIFT_MIN);
    },
    onEarly: () => {
      mut.shiftBy(EARLY_SHIFT_MIN);
    },
    onUndo: mut.undo,
    onCallNext: () => {
      speakNextCue(computeLiveSnapshot(ctrl.items, ctrl.doneIds, activeTime()));
    },
  });
}

function mountLiveView(payload: LivePayload, root: HTMLElement): void {
  const { storageKey, ctrl } = createLiveState(payload);
  const { header, clockEl, wakeBadge } = buildLiveHeader(payload.title);
  const dynamicHost = el('div', {
    className: 'ag3-live-dynamic',
    attrs: { 'aria-live': 'polite' },
  });
  const activeTime = (): number => (ctrl.simEnabled ? ctrl.simMin : currentClockMin());
  const renderDynamic = (): void => {
    const nowMin = activeTime();
    clockEl.textContent = formatLiveClock(nowMin);
    const snap = computeLiveSnapshot(ctrl.items, ctrl.doneIds, nowMin);
    clear(dynamicHost);
    dynamicHost.append(buildNowNextCards(snap), buildRunSheetList(ctrl.items, snap));
  };
  const mut = createLiveMutators(storageKey, ctrl, activeTime, renderDynamic);
  const page = el('main', { className: 'ag3-live-page' });
  page.append(
    header,
    buildTickerBar(),
    buildBoundActions(mut, ctrl, activeTime),
    buildSimControls(ctrl, renderDynamic),
    dynamicHost,
  );
  clear(root);
  root.append(page);
  renderDynamic();
  requestScreenWakeLock(wakeBadge);
  wireLiveRuntime({
    onTick: renderDynamic,
    onDone: mut.markDone,
    onLate: () => {
      mut.shiftBy(LATE_SHIFT_MIN);
    },
  });
}

/** Renders `#live=<payload>` into `root`, or a friendly error on invalid payload. */
function renderLiveView(payload: string, root: HTMLElement): boolean {
  const decoded = decodeHashPayload(payload, LivePayloadSchema);
  if (!decoded) {
    renderInvalidViewError(root, 'Live mode');
    return true;
  }
  setViewTitle(`${decoded.title} — Live Mode | Encore`);
  mountLiveView(decoded, root);
  return true;
}

/** Full-page AppView for `#live=<payload>` event-day live mode. */
export const LIVE_APP_VIEW: AppView = {
  hashPrefix: 'live',
  render: renderLiveView,
};
