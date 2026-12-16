/**
 * @module ui/dom
 * Safe, minimal DOM helpers. All text is set via `textContent` only;
 * no `innerHTML` or inline style strings are ever used.
 */

/** Options for creating an HTML element with safe attributes. */
export interface ElOptions {
  readonly className?: string;
  readonly id?: string;
  readonly text?: string;
  readonly attrs?: Readonly<Record<string, string>>;
}

/** Creates an HTML element with optional class, id, textContent, and attributes. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElOptions = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.id) node.id = options.id;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.attrs) {
    for (const [key, value] of Object.entries(options.attrs)) {
      node.setAttribute(key, value);
    }
  }
  return node;
}

/** Removes all child nodes from an element safely without innerHTML. */
export function clear(node: HTMLElement): void {
  node.replaceChildren();
}

/** Sets a CSS custom property on an element (used for dynamic bar widths). */
export function setCssVar(node: HTMLElement, name: `--${string}`, value: string): void {
  node.style.setProperty(name, value);
}

/** A keyboard-focusable, labelled wrapper for wide tables that scroll sideways. */
export function scrollRegion(label: string): HTMLDivElement {
  return el('div', {
    className: 'table-scroll',
    attrs: { tabindex: '0', role: 'region', 'aria-label': label },
  });
}

/**
 * Scrolls a section to the top of the viewport (smoothly unless the user
 * prefers reduced motion). A no-op where scrolling is unsupported.
 * @param node Section to bring into view.
 */
export function revealSection(node: HTMLElement): void {
  if (typeof node.scrollIntoView !== 'function') return;
  const reduce =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  node.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

/** How long the "jump to" pill stays before quietly leaving, in ms. */
const JUMP_PILL_MS = 15_000;
let activePill: HTMLButtonElement | null = null;

/**
 * Offers a floating "jump to" pill instead of moving the page, so the reader stays in control.
 * @param target - Section the pill scrolls to when pressed.
 * @param label - Visible button text.
 * @returns The pill element (already attached to the page).
 */
export function offerJump(target: HTMLElement, label: string): HTMLButtonElement {
  activePill?.remove();
  const pill = el('button', { className: 'jump-pill', text: label, attrs: { type: 'button' } });
  const timer = setTimeout(() => {
    pill.remove();
  }, JUMP_PILL_MS);
  pill.addEventListener('click', () => {
    clearTimeout(timer);
    pill.remove();
    revealSection(target);
  });
  document.body.append(pill);
  activePill = pill;
  return pill;
}
