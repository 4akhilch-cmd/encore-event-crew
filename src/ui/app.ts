/**
 * @module ui/app
 * Example accessible UI: a labelled form that calls `/api/ask` and renders
 * the answer with `textContent` only (never innerHTML).
 */
import { APP } from '../config';
import type { AskResponse } from '../lib/schemas';

/** Creates an element with optional text, set via textContent. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

/** Builds the question form. */
function buildForm(): { form: HTMLFormElement; input: HTMLInputElement } {
  const form = el('form');
  const label = el('label', 'Your question');
  label.htmlFor = 'question';
  const input = el('input');
  input.id = 'question';
  input.name = 'question';
  input.required = true;
  input.maxLength = 500;
  form.append(label, input, el('button', 'Ask'));
  return { form, input };
}

/** Posts the question and returns the parsed response. */
async function ask(question: string): Promise<AskResponse> {
  const res = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });
  if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
  return (await res.json()) as AskResponse;
}

/** Mounts the app into the given root element. */
export function mountApp(root: HTMLElement): void {
  const { form, input } = buildForm();
  const output = el('p');
  output.setAttribute('role', 'status');
  output.setAttribute('aria-live', 'polite');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    output.textContent = 'Thinking…';
    ask(input.value)
      .then((r) => {
        output.textContent = r.answer;
      })
      .catch(() => {
        output.textContent = 'Something went wrong. Please try again.';
      });
  });
  root.append(el('h1', APP.name), el('p', APP.tagline), form, output);
}
