/**
 * @module ui/ag2/demo-deep-link
 * Deep-link support for `#demo=<tabKey>` (such as `#demo=judge`): parses the
 * requested tab key from `location.hash`, activates that tab once the demo
 * plan finishes, and reveals its panel via `revealSection`. Plain `#demo`
 * returns `null` so existing demo behaviour is unchanged.
 */
import { revealSection } from '../dom';

const DEMO_DEEP_LINK_RE = /^#demo=([a-z0-9-]+)$/i;

/**
 * Extracts the target Results tab key from a `#demo=<key>` hash, or `null`
 * for plain `#demo` or any other hash.
 * @param hash Location hash string (e.g. `#demo=judge`).
 * @returns Lowercased tab key or `null`.
 */
export function parseDemoTabTarget(hash: string): string | null {
  const match = DEMO_DEEP_LINK_RE.exec(hash.trim());
  return match?.[1] ? match[1].toLowerCase() : null;
}

/**
 * Activates and reveals the tab requested by `#demo=<key>` inside `root`.
 * @param hash Current `window.location.hash`.
 * @param root Container holding the Results tabs and panels.
 * @returns `true` if a matching tab was found, clicked, and revealed.
 */
export function applyDemoDeepLink(hash: string, root: ParentNode = document): boolean {
  const key = parseDemoTabTarget(hash);
  if (!key) return false;
  const tabBtn = root.querySelector<HTMLElement>(`#tab-${key}`);
  const panel = root.querySelector<HTMLElement>(`#panel-${key}`);
  if (!tabBtn || !panel) return false;
  tabBtn.click();
  revealSection(panel);
  return true;
}
