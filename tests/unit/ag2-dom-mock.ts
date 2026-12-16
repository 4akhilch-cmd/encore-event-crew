import { vi } from 'vitest';

/** Minimal DOM element mock for running UI unit tests in Vitest node environment. */
export class FakeElement {
  readonly tagName: string;
  id = '';
  textContent = '';
  value = '';
  disabled = false;
  readonly style = {
    setProperty: (): void => {
      // no-op CSS custom property setter
    },
  };
  readonly children: (FakeElement | { readonly textContent: string })[] = [];
  readonly attrs = new Map<string, string>();
  readonly dataset: Record<string, string> = {};
  readonly listeners = new Map<string, ((ev: Event) => void)[]>();
  parentNode: FakeElement | null = null;
  private readonly classes = new Set<string>();

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get className(): string {
    return [...this.classes].join(' ');
  }

  set className(val: string) {
    this.classes.clear();
    for (const c of val.split(/\s+/).filter(Boolean)) this.classes.add(c);
  }

  readonly classList = {
    add: (...names: string[]): void => {
      for (const n of names) this.classes.add(n);
    },
    remove: (...names: string[]): void => {
      for (const n of names) this.classes.delete(n);
    },
    contains: (name: string): boolean => this.classes.has(name),
    toggle: (name: string, force?: boolean): boolean => {
      const next = force ?? !this.classes.has(name);
      if (next) this.classes.add(name);
      else this.classes.delete(name);
      return next;
    },
  };

  append(...nodes: (FakeElement | { readonly textContent: string })[]): void {
    for (const n of nodes) {
      if (n instanceof FakeElement) n.parentNode = this;
      this.children.push(n);
    }
  }

  appendChild(node: FakeElement | { readonly textContent: string }): typeof node {
    this.append(node);
    return node;
  }

  replaceChildren(...nodes: (FakeElement | { readonly textContent: string })[]): void {
    this.children.length = 0;
    this.children.push(...nodes);
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
    if (name === 'id') this.id = value;
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }

  addEventListener(type: string, cb: (ev: Event) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(cb);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, cb: (ev: Event) => void): void {
    const list = this.listeners.get(type);
    if (!list) return;
    this.listeners.set(
      type,
      list.filter((fn) => fn !== cb),
    );
  }

  dispatchEvent(ev: Event): boolean {
    for (const cb of this.listeners.get(ev.type) ?? []) cb(ev);
    return true;
  }

  dispatch(type: string): void {
    for (const cb of this.listeners.get(type) ?? []) cb(new Event(type));
  }

  click(): void {
    this.dispatch('click');
  }

  remove(): void {
    if (!this.parentNode) return;
    const idx = this.parentNode.children.indexOf(this);
    if (idx >= 0) this.parentNode.children.splice(idx, 1);
    this.parentNode = null;
  }

  cloneNode(): FakeElement {
    const copy = new FakeElement(this.tagName.toLowerCase());
    copy.className = this.className;
    copy.textContent = this.textContent;
    for (const [k, v] of this.attrs.entries()) copy.setAttribute(k, v);
    return copy;
  }

  getContext(): CanvasRenderingContext2D {
    return createMockCanvasContext();
  }

  toBlob(cb: (blob: Blob | null) => void): void {
    cb(new Blob(['png'], { type: 'image/png' }));
  }

  findAll(predicate: (el: FakeElement) => boolean): FakeElement[] {
    const out: FakeElement[] = [];
    if (predicate(this)) out.push(this);
    for (const child of this.children) {
      if (child instanceof FakeElement) out.push(...child.findAll(predicate));
    }
    return out;
  }
}

/** Creates a mocked 2D canvas context with spy methods for poster drawing tests. */
export function createMockCanvasContext(): CanvasRenderingContext2D {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    setLineDash: vi.fn(),
    measureText: (text: string) => ({ width: text.length * 14 }),
  } as unknown as CanvasRenderingContext2D;
}

/** Installs a lightweight `document` mock on `globalThis` and returns a restore function. */
export function installDomMock(): () => void {
  const prevDoc = globalThis.document;
  const body = new FakeElement('body');
  const documentElement = new FakeElement('html');
  const mockDoc = {
    body,
    documentElement,
    createElement: (tag: string) => new FakeElement(tag),
    createElementNS: (_ns: string, tag: string) => new FakeElement(tag),
    createTextNode: (text: string) => ({ textContent: text }),
    fonts: { load: vi.fn().mockResolvedValue([]) },
  };
  Object.defineProperty(globalThis, 'document', { value: mockDoc, configurable: true });
  return () => {
    Object.defineProperty(globalThis, 'document', { value: prevDoc, configurable: true });
  };
}
