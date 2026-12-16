/**
 * @module ui/ag3/view-crew
 * R2 — Phone-first volunteer / crew view (`#crew=<payload>`): lists only the
 * run-sheet cues owned by the selected role (`host`, `caterer`, `dj`, `volunteer`)
 * with Done toggles persisted to the same plan storage key as Live mode.
 */
import { formatClockMin, generateRunSheet, type RunSheetItem } from '../../core/ag3/run-sheet';
import { CrewPayloadSchema, decodeHashPayload, type CrewPayload } from '../../lib/ag3/hash-payload';
import { clear, el } from '../dom';
import type { AppView } from '../tools/types';
import {
  buildCopyCurrentLink,
  readLocalJson,
  renderInvalidViewError,
  setViewTitle,
  writeLocalJson,
} from './shared';

interface StoredLive {
  readonly doneIds: readonly string[];
  readonly items: readonly RunSheetItem[];
}

function renderCrewList(options: {
  readonly host: HTMLElement;
  readonly items: readonly RunSheetItem[];
  readonly role: CrewPayload['role'];
  readonly doneIds: ReadonlySet<string>;
  readonly onToggle: (id: string) => void;
}): void {
  clear(options.host);
  const mine = options.items.filter((i) => i.owner === options.role);
  if (mine.length === 0) {
    options.host.append(
      el('p', { className: 'ag3-muted', text: 'No cues assigned to this role.' }),
    );
    return;
  }
  const list = el('ol', { className: 'ag3-runsheet-list' });
  for (const item of mine) {
    const done = options.doneIds.has(item.id);
    const li = el('li', {
      className: done ? 'ag3-runsheet-item ag3-crew-done' : 'ag3-runsheet-item',
    });
    const btn = el('button', {
      className: done ? 'btn btn-secondary btn-compact' : 'btn btn-primary btn-compact',
      text: done ? 'Undo' : 'Done',
      attrs: { type: 'button', 'aria-pressed': String(done) },
    });
    btn.addEventListener('click', () => {
      options.onToggle(item.id);
    });
    li.append(
      el('span', { className: 'mono ag3-runsheet-time', text: formatClockMin(item.startMin) }),
      el('strong', { text: item.title }),
      btn,
      el('span', { className: 'ag3-muted', text: item.cue }),
    );
    list.append(li);
  }
  options.host.append(list);
}

function buildCrewFooter(): HTMLElement {
  const footer = el('div', { className: 'ag3-btn-row' });
  footer.append(
    buildCopyCurrentLink('Copy crew link'),
    el('a', {
      className: 'btn btn-secondary btn-compact',
      text: '← Back to planner',
      attrs: { href: '/' },
    }),
  );
  return footer;
}

function mountCrewView(payload: CrewPayload, root: HTMLElement): void {
  const storageKey = `encore:ag3:live:${payload.id}`;
  const saved = readLocalJson<StoredLive | null>(storageKey, null);
  const items = saved && saved.items.length > 0 ? saved.items : generateRunSheet(payload);
  const doneIds = new Set<string>(saved?.doneIds ?? []);
  const page = el('main', { className: 'ag3-guest-page' });
  const card = el('article', {
    className: `ag3-card ag3-guest-card ag3-crew-card ag3-crew-role-${payload.role}`,
  });
  const listHost = el('div', { attrs: { 'aria-live': 'polite' } });
  const render = (): void => {
    renderCrewList({
      host: listHost,
      items,
      role: payload.role,
      doneIds,
      onToggle: (id) => {
        if (doneIds.has(id)) doneIds.delete(id);
        else doneIds.add(id);
        writeLocalJson(storageKey, { items, doneIds: [...doneIds] });
        render();
      },
    });
  };
  card.append(
    el('span', { className: 'ag3-stamp', text: `CREW · ${payload.role.toUpperCase()}` }),
    el('h1', { className: 'ag3-headline', text: payload.title }),
    el('p', {
      className: 'ag3-muted',
      text: `Your ${payload.role} cues only — tap Done as you complete each step.`,
    }),
    listHost,
    buildCrewFooter(),
  );
  page.append(card);
  clear(root);
  root.append(page);
  render();
}

/** Renders `#crew=<payload>` into `root`, or a friendly error on invalid payload. */
function renderCrewView(payload: string, root: HTMLElement): boolean {
  const decoded = decodeHashPayload(payload, CrewPayloadSchema);
  if (!decoded) {
    renderInvalidViewError(root, 'Crew cues');
    return true;
  }
  setViewTitle(`${decoded.title} — ${decoded.role.toUpperCase()} Cues | Encore`);
  mountCrewView(decoded, root);
  return true;
}

/** Full-page AppView for `#crew=<payload>` role-filtered volunteer cue sheet. */
export const CREW_APP_VIEW: AppView = {
  hashPrefix: 'crew',
  render: renderCrewView,
};
