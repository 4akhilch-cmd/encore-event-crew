/**
 * @module ui/tools
 * Collects every registered tool tab and full-page view.
 */
import { AG1_TOOLS, AG1_VIEWS } from './ag1';
import { AG3_TOOLS, AG3_VIEWS } from './ag3';
import { CLAUDE_TOOLS, CLAUDE_VIEWS } from './claude';
import type { AppView, ToolTab } from './types';

/** All extra Results tabs, in display order. */
export const TOOL_TABS: readonly ToolTab[] = [...AG1_TOOLS, ...AG3_TOOLS, ...CLAUDE_TOOLS];

/** All full-page views. */
export const APP_VIEWS: readonly AppView[] = [...AG1_VIEWS, ...AG3_VIEWS, ...CLAUDE_VIEWS];

const VIEW_HASH = /^#([a-z-]+)=(.+)$/;

/** True when the hash opens one of the registered full-page views. */
export function isAppViewHash(hash: string): boolean {
  const prefix = VIEW_HASH.exec(hash)?.[1];
  return APP_VIEWS.some((v) => v.hashPrefix === prefix);
}

/**
 * Renders the view whose prefix matches the location hash.
 * @returns true when a view took over the page.
 */
export function renderHashView(hash: string, root: HTMLElement): boolean {
  const match = VIEW_HASH.exec(hash);
  if (!match?.[1] || !match[2]) return false;
  const view = APP_VIEWS.find((v) => v.hashPrefix === match[1]);
  return view ? view.render(match[2], root) : false;
}
