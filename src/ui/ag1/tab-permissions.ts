/**
 * @module ui/ag1/tab-permissions
 * "Permissions" Results tab — rule-driven Indian event compliance checklist
 * cards with localStorage persistence per plan and overdue red-pen flags.
 */
import {
  evaluatePermissions,
  PERMISSIONS_DISCLAIMER,
  type PermissionItem,
} from '../../core/ag1/permissions';
import { formatDateLong } from '../../core/dates';
import type { FinalPlan } from '../../core/types';
import { el } from '../dom';
import { hashEventInput } from '../format';
import type { ToolTab } from '../tools/types';

const PERM_STORAGE_PREFIX = 'encore:perms:';

function loadCheckedSet(storageKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((v): v is string => typeof v === 'string'));
  } catch {
    return new Set();
  }
}

function saveCheckedSet(storageKey: string, checked: ReadonlySet<string>): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...checked]));
  } catch {
    // storage blocked
  }
}

function buildPermissionCard(
  item: PermissionItem,
  isChecked: boolean,
  onToggle: (done: boolean) => void,
): HTMLElement {
  const card = el('article', {
    className: `ag1-perm-card ${item.overdue ? 'is-overdue' : ''} ${isChecked ? 'is-done' : ''}`,
  });
  const checkId = `ag1-perm-${item.id}`;
  const checkbox = el('input', {
    className: 'ag1-perm-check',
    id: checkId,
    attrs: { type: 'checkbox', ...(isChecked ? { checked: '' } : {}) },
  });
  checkbox.addEventListener('change', () => {
    card.classList.toggle('is-done', checkbox.checked);
    onToggle(checkbox.checked);
  });
  const label = el('label', {
    className: 'ag1-perm-title',
    text: item.title,
    attrs: { for: checkId },
  });
  const head = el('div', { className: 'ag1-perm-head' });
  head.append(checkbox, label);
  if (item.overdue) {
    head.append(el('span', { className: 'ag1-origin-badge ag1-badge-ai', text: 'OVERDUE' }));
  }
  const meta = el('p', {
    className: 'ag1-audit-meta mono',
    text: `Due ${formatDateLong(item.dueDate)} (${String(item.leadTimeDays)} days lead time)`,
  });
  card.append(head, meta, el('p', { className: 'ag1-audit-draft', text: item.why }));
  return card;
}

/**
 * Builds the Permissions & Compliance Results tab panel.
 * @param plan Completed event plan.
 * @returns Panel element.
 */
export function buildPermissionsPanel(plan: FinalPlan): HTMLElement {
  const panel = el('div', { className: 'ag1-perm-panel' });
  const items = evaluatePermissions(plan.input);
  const storageKey = `${PERM_STORAGE_PREFIX}${hashEventInput(plan.input)}`;
  const checked = loadCheckedSet(storageKey);

  const counter = el('span', {
    className: 'ag1-perm-counter mono',
    text: `${String(checked.size)} / ${String(items.length)} done`,
    attrs: { 'aria-live': 'polite' },
  });
  const header = el('div', { className: 'ag1-date-head' });
  header.append(
    el('h3', { className: 'ag1-judge-title', text: 'Permissions & Compliance Checklist' }),
    counter,
  );
  const disclaimer = el('p', { className: 'ag1-perm-disclaimer', text: PERMISSIONS_DISCLAIMER });
  const list = el('div', { className: 'ag1-perm-list' });
  for (const item of items) {
    list.append(
      buildPermissionCard(item, checked.has(item.id), (done) => {
        if (done) checked.add(item.id);
        else checked.delete(item.id);
        saveCheckedSet(storageKey, checked);
        counter.textContent = `${String(checked.size)} / ${String(items.length)} done`;
      }),
    );
  }
  panel.append(header, disclaimer, list);
  return panel;
}

/** Registered Permissions Results tab. */
export const PERMISSIONS_TAB: ToolTab = {
  key: 'permissions',
  label: 'Permissions',
  build: buildPermissionsPanel,
};
