/**
 * @module ui/tools/ag3
 * Feature registry owned by AG3. Only AG3 edits this file.
 * Weather odds loads eagerly; all other AG3 tabs and full-page views load on
 * demand via dynamic `import()` so initial page load stays fast and CSP-safe.
 */
import type { FinalPlan } from '../../core/types';
import { clear, el } from '../dom';
import { WEATHER_TOOL_TAB } from '../ag3/tab-weather';
import type { AppView, ToolTab } from './types';

function lazyToolTab(key: string, label: string, load: () => Promise<ToolTab>): ToolTab {
  return {
    key,
    label,
    build(plan: FinalPlan): HTMLElement {
      const host = el('div', { className: 'ag3-panel', attrs: { 'aria-live': 'polite' } });
      host.append(el('p', { className: 'ag3-muted', text: `Loading ${label}…` }));
      void load()
        .then((tab) => {
          clear(host);
          host.append(tab.build(plan));
        })
        .catch(() => {
          clear(host);
          host.append(
            el('p', {
              className: 'ag3-pen-text',
              text: `Could not load ${label}. Please refresh and try again.`,
            }),
          );
        });
      return host;
    },
  };
}

function lazyAppView(hashPrefix: string, load: () => Promise<AppView>): AppView {
  return {
    hashPrefix,
    render(payload: string, root: HTMLElement): boolean {
      clear(root);
      root.append(
        el('main', {
          className: 'ag3-guest-page',
          text: 'Loading view…',
          attrs: { role: 'status', 'aria-live': 'polite' },
        }),
      );
      void load()
        .then((view) => {
          view.render(payload, root);
        })
        .catch(() => {
          clear(root);
          root.append(
            el('main', {
              className: 'ag3-guest-page',
              text: 'Unable to load this view. Please refresh.',
              attrs: { role: 'alert' },
            }),
          );
        });
      return true;
    },
  };
}

/** Results tabs added by AG3, in display order. */
export const AG3_TOOLS: readonly ToolTab[] = [
  WEATHER_TOOL_TAB,
  lazyToolTab('plan-b', 'Plan B', () => import('../ag3/tab-drills').then((m) => m.DRILLS_TOOL_TAB)),
  lazyToolTab('event-day', 'Event day', () =>
    import('../ag3/tab-event-day').then((m) => m.EVENT_DAY_TOOL_TAB),
  ),
  lazyToolTab('whatsapp', 'WhatsApp kit', () =>
    import('../ag3/tab-whatsapp').then((m) => m.WHATSAPP_TOOL_TAB),
  ),
  lazyToolTab('vendors', 'Vendors', () =>
    import('../ag3/tab-vendors').then((m) => m.VENDORS_TOOL_TAB),
  ),
  lazyToolTab('guests', 'Guests', () => import('../ag3/tab-guests').then((m) => m.GUESTS_TOOL_TAB)),
];

/** Full-page views added by AG3 (code-split on demand). */
export const AG3_VIEWS: readonly AppView[] = [
  lazyAppView('live', () => import('../ag3/view-live').then((m) => m.LIVE_APP_VIEW)),
  lazyAppView('guest', () => import('../ag3/view-guest').then((m) => m.GUEST_APP_VIEW)),
  lazyAppView('crew', () => import('../ag3/view-crew').then((m) => m.CREW_APP_VIEW)),
];
