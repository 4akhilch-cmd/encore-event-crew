/**
 * @module ui/ag2/rupee-diff
 * Pure parser and safe DOM builder for rupee change pairs ("₹A → ₹B" or "₹A -> ₹B")
 * inside Workhorse fix messages. Renders ₹A struck through in grey and ₹B in bold ink
 * using `el()` and `createTextNode()` only (never `innerHTML`).
 */
import { el } from '../dom';

/** One parsed segment of a fix message: plain text or a rupee before -> after pair. */
export type RupeeDiffSegment =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'diff'; readonly from: string; readonly to: string };

const RUPEE_DIFF_RE = /(₹[\d,]+(?:\.\d+)?)\s*(?:→|->)\s*(₹[\d,]+(?:\.\d+)?)/g;

/**
 * Splits a fix message into plain text and `₹A → ₹B` diff segments.
 * @param text Raw fix message text.
 * @returns Ordered readonly array of parsed segments.
 */
export function parseRupeeDiffSegments(text: string): readonly RupeeDiffSegment[] {
  const segments: RupeeDiffSegment[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(RUPEE_DIFF_RE)) {
    const start = match.index;
    const from = match[1];
    const to = match[2];
    if (!from || !to) continue;
    if (start > lastIndex) {
      segments.push({ kind: 'text', text: text.slice(lastIndex, start) });
    }
    segments.push({ kind: 'diff', from, to });
    lastIndex = start + match[0].length;
  }
  if (lastIndex < text.length) {
    segments.push({ kind: 'text', text: text.slice(lastIndex) });
  }
  return segments;
}

/**
 * Appends safe DOM nodes for `text` into `parent`, formatting every `₹A → ₹B`
 * pair with struck-through muted `₹A` and bold ink `₹B`.
 * @param parent Target element to append nodes into.
 * @param text Raw fix message text.
 */
export function appendRupeeDiffNodes(parent: HTMLElement, text: string): void {
  for (const seg of parseRupeeDiffSegments(text)) {
    if (seg.kind === 'text') {
      parent.append(document.createTextNode(seg.text));
    } else {
      const pair = el('span', { className: 'rupee-diff' });
      pair.append(
        el('del', { className: 'rupee-diff-old mono', text: seg.from }),
        el('span', {
          className: 'rupee-diff-arrow',
          text: ' → ',
          attrs: { 'aria-hidden': 'true' },
        }),
        el('strong', { className: 'rupee-diff-new mono', text: seg.to }),
      );
      parent.append(pair);
    }
  }
}
