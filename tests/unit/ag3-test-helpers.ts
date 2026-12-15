/**
 * @module tests/unit/ag3-test-helpers
 * Shared fixture plan, fake HTTP response, and lightweight DOM stub so AG3 UI
 * tabs and views can be tested deterministically under Vitest's Node runtime.
 */
import type { FinalPlan } from '../../src/core/types';
import type { ApiResponse } from '../../src/lib/http';

/** Sample wedding FinalPlan fixture reused across AG3 unit tests. */
export function makeFixturePlan(overrides: Partial<FinalPlan['input']> = {}): FinalPlan {
  return {
    input: {
      eventType: 'wedding',
      eventDate: '2026-07-14',
      budget: 500000,
      guests: 200,
      notes: "Riya & Arjun's Wedding",
      city: 'Hyderabad',
      venue: 'outdoor',
      startTime: '18:00',
      today: '2026-05-01',
      ...overrides,
    },
    mastermind: {
      summary: 'Outdoor monsoon-season wedding plan for 200 guests.',
      tasks: [],
    },
    schedule: [
      { id: 's1', date: '2026-05-10', title: 'Book banquet venue and lawn tent', phase: 'booking' },
      { id: 's2', date: '2026-06-01', title: 'Confirm caterer tasting menu', phase: 'booking' },
      {
        id: 's3',
        date: '2026-07-10',
        title: 'Final sound, DJ and generator check',
        phase: 'final-week',
      },
      {
        id: 's4',
        date: '2026-07-14',
        title: 'Wedding ceremony and dinner reception',
        phase: 'event-day',
      },
    ],
    budget: [
      { category: 'Venue & Tent', amount: 150000, note: 'Outdoor lawn with backup hall' },
      { category: 'Catering & Food', amount: 180000, note: 'Dinner buffet for 200 guests' },
      { category: 'Decor & Lighting', amount: 60000, note: 'Floral stage and lights' },
      { category: 'Photography & DJ', amount: 60000, note: 'Photo, video, music' },
      { category: 'Contingency', amount: 50000, note: '10% emergency reserve' },
    ],
    checklist: [
      { id: 'c1', text: 'Sign venue and rain-cover agreement', dueDate: '2026-05-05' },
      { id: 'c2', text: 'Lock final caterer headcount', dueDate: '2026-05-06' },
      { id: 'c3', text: 'Verify generator backup and lighting', dueDate: '2026-07-12' },
    ],
    rounds: { schedule: 0, budget: 0, checklist: 0 },
    repaired: [],
    events: [],
    source: 'fallback',
  };
}

/** Captures status, headers, and parsed JSON body from an {@link ApiHandler}. */
export function makeFakeResponse(): {
  res: ApiResponse;
  headers: Record<string, string>;
  json: () => unknown;
} {
  const headers: Record<string, string> = {};
  let raw = '';
  const res: ApiResponse = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
      return res;
    },
    end(chunk?: string) {
      raw = chunk ?? '';
      return res;
    },
  };
  return {
    res,
    headers,
    json: () => (raw ? (JSON.parse(raw) as unknown) : null),
  };
}

/** Minimal fake DOM node supporting el(), clear(), setCssVar(), events, and textContent. */
export class FakeElement {
  readonly tagName: string;
  className = '';
  id = '';
  value = '';
  checked = false;
  open = false;
  readonly children: (FakeElement | FakeTextNode)[] = [];
  readonly attrs = new Map<string, string>();
  readonly cssVars = new Map<string, string>();
  readonly listeners = new Map<string, ((event: unknown) => void)[]>();
  private _text = '';

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get textContent(): string {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }

  set textContent(val: string) {
    this._text = val;
    this.children.length = 0;
  }

  readonly style = {
    setProperty: (name: string, value: string): void => {
      this.cssVars.set(name, value);
    },
  };

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
    if (name === 'value') this.value = value;
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }

  append(...nodes: (FakeElement | FakeTextNode | string)[]): void {
    for (const n of nodes) {
      if (typeof n === 'string') {
        this.children.push(new FakeTextNode(n));
      } else {
        this.children.push(n);
      }
    }
  }

  replaceChildren(...nodes: (FakeElement | FakeTextNode)[]): void {
    this._text = '';
    this.children.length = 0;
    this.children.push(...nodes);
  }

  remove(): void {
    // No-op in fake DOM
  }

  click(): void {
    this.dispatch('click', { preventDefault: () => undefined });
  }

  addEventListener(type: string, handler: (event: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(handler);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, handler: (event: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    this.listeners.set(
      type,
      list.filter((h) => h !== handler),
    );
  }

  dispatch(type: string, event: unknown = { preventDefault: () => undefined }): void {
    for (const h of this.listeners.get(type) ?? []) {
      h(event);
    }
  }

  queryAll(predicate: (node: FakeElement) => boolean): FakeElement[] {
    const out: FakeElement[] = [];
    if (predicate(this)) out.push(this);
    for (const child of this.children) {
      if (child instanceof FakeElement) {
        out.push(...child.queryAll(predicate));
      }
    }
    return out;
  }
}

/** Minimal text node for FakeElement. */
export class FakeTextNode {
  textContent: string;
  constructor(text: string) {
    this.textContent = text;
  }
}

/** Installs a lightweight `document` + `localStorage` shim on globalThis and returns cleanup. */
export function installFakeDom(): () => void {
  const prevDoc = globalThis.document;
  const prevStorage = globalThis.localStorage;
  const store = new Map<string, string>();
  const body = new FakeElement('body');
  const fakeDoc = {
    body,
    createElement: (tag: string) => new FakeElement(tag),
    createElementNS: (_ns: string, tag: string) => new FakeElement(tag),
    createTextNode: (text: string) => new FakeTextNode(text),
  };
  const fakeStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
  Object.defineProperty(globalThis, 'document', { value: fakeDoc, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage, configurable: true });
  return () => {
    Object.defineProperty(globalThis, 'document', { value: prevDoc, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: prevStorage, configurable: true });
  };
}
