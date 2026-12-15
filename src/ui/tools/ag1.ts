/**
 * @module ui/tools/ag1
 * Feature registry owned by AG1. Only AG1 edits this file.
 */
import { DEMO_VIEW } from '../ag1/demo';
import { BUDGET_RISK_TAB } from '../ag1/tab-budget-risk';
import { DATE_CHECK_TAB } from '../ag1/tab-date-check';
import { EDIT_BUDGET_TAB } from '../ag1/tab-edit-budget';
import { JUDGE_TAB } from '../ag1/tab-judge';
import { MY_PLANS_TAB } from '../ag1/tab-my-plans';
import { PERMISSIONS_TAB } from '../ag1/tab-permissions';
import { SOLO_TAB } from '../ag1/tab-solo';
import type { AppView, ToolTab } from './types';

/** Results tabs added by AG1, in display order. */
export const AG1_TOOLS: readonly ToolTab[] = [
  JUDGE_TAB,
  SOLO_TAB,
  BUDGET_RISK_TAB,
  EDIT_BUDGET_TAB,
  DATE_CHECK_TAB,
  PERMISSIONS_TAB,
  MY_PLANS_TAB,
];

/** Full-page views added by AG1. */
export const AG1_VIEWS: readonly AppView[] = [
  // Resolved lazily: demo.ts imports results.ts, which imports this registry.
  { hashPrefix: 'demo', render: (payload, root) => DEMO_VIEW.render(payload, root) },
];
