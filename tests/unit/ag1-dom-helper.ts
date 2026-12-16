/**
 * Minimal in-memory DOM shim for testing pure DOM builders in Node Vitest
 * without adding external DOM dependencies.
 */

type Listener = (event: { preventDefault(): void; target: FakeElement }) => void;

/** Lightweight fake HTMLElement supporting Encore's `el()`, `clear()`, and `setCssVar()`. */
export class FakeElement {
  readonly tagName: string;
  id = '';
  className = '';
  value = '';
  checked = false;
  disabled = false;
  placeholder = '';
  type = '';
  private _text = '';
  readonly children: FakeElement[] = [];
  readonly attrs = new Map<string, string>();
  private readonly listeners = new Map<string, Listener[]>();
  private readonly cssVars = new Map<string, string>();

  readonly style = {
    setProperty: (name: string, val: string): void => {
      this.cssVars.set(name, val);
    },
    getPropertyValue: (name: string): string => this.cssVars.get(name) ?? '',
  };

  readonly classList = {
    add: (...names: string[]): void => {
      const set = new Set(this.className.split(/\s+/).filter(Boolean));
      for (const n of names) set.add(n);
      this.className = [...set].join(' ');
    },
    remove: (...names: string[]): void => {
      const set = new Set(this.className.split(/\s+/).filter(Boolean));
      for (const n of names) set.delete(n);
      this.className = [...set].join(' ');
    },
    toggle: (name: string, force?: boolean): boolean => {
      const set = new Set(this.className.split(/\s+/).filter(Boolean));
      const has = force ?? !set.has(name);
      if (has) set.add(name);
      else set.delete(name);
      this.className = [...set].join(' ');
      return has;
    },
    contains: (name: string): boolean => this.className.split(/\s+/).includes(name),
  };

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get textContent(): string {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }

  set textContent(val: string | null) {
    this._text = val ?? '';
    this.children.length = 0;
  }

  setAttribute(name: string, val: string): void {
    this.attrs.set(name, val);
    if (name === 'id') this.id = val;
    if (name === 'class') this.className = val;
    if (name === 'value') this.value = val;
    if (name === 'type') this.type = val;
    if (name === 'placeholder') this.placeholder = val;
    if (name === 'checked') this.checked = true;
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }

  append(...nodes: (FakeElement | string)[]): void {
    for (const node of nodes) {
      if (typeof node === 'string') {
        this._text += node;
      } else {
        this.children.push(node);
      }
    }
  }

  appendChild(node: FakeElement | string): FakeElement | string {
    this.append(node);
    return node;
  }

  replaceChildren(...nodes: (FakeElement | string)[]): void {
    this.children.length = 0;
    this._text = '';
    this.append(...nodes);
  }

  addEventListener(type: string, fn: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  dispatchEvent(typeOrEvent: string | { readonly type: string }): void {
    const type = typeof typeOrEvent === 'string' ? typeOrEvent : typeOrEvent.type;
    for (const fn of this.listeners.get(type) ?? []) {
      fn({ preventDefault: () => undefined, target: this });
    }
  }

  click(): void {
    if (!this.disabled) this.dispatchEvent('click');
  }

  focus(): void {
    // no-op in headless shim
  }

  remove(): void {
    // no-op in headless shim
  }

  private matches(selector: string): boolean {
    if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    return this.tagName === selector.toUpperCase();
  }

  querySelectorAll(selector: string): FakeElement[] {
    const out: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

/**
 * Installs a minimal `document` and `window` shim on `globalThis` for UI tests.
 * @returns Cleanup function restoring prior globals.
 */
export function installFakeDom(): () => void {
  const prevDoc = (globalThis as Record<string, unknown>)['document'];
  const prevWin = (globalThis as Record<string, unknown>)['window'];
  const storage = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string): string | null => storage.get(k) ?? null,
    setItem: (k: string, v: string): void => {
      storage.set(k, v);
    },
    removeItem: (k: string): void => {
      storage.delete(k);
    },
    clear: (): void => {
      storage.clear();
    },
  };
  (globalThis as Record<string, unknown>)['document'] = {
    createElement: (tag: string) => new FakeElement(tag),
    createElementNS: (_ns: string, tag: string) => new FakeElement(tag),
  };
  (globalThis as Record<string, unknown>)['window'] = {
    matchMedia: () => ({ matches: true }),
    localStorage: fakeStorage,
    sessionStorage: fakeStorage,
    requestAnimationFrame: (cb: (t: number) => void) => {
      cb(performance.now());
      return 1;
    },
  };
  (globalThis as Record<string, unknown>)['localStorage'] = fakeStorage;
  (globalThis as Record<string, unknown>)['sessionStorage'] = fakeStorage;
  return () => {
    (globalThis as Record<string, unknown>)['document'] = prevDoc;
    (globalThis as Record<string, unknown>)['window'] = prevWin;
  };
}
