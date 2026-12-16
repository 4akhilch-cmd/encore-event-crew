import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRedPenArgumentView } from '../../src/ui/ag2/argument-view';
import { appendRupeeDiffNodes, parseRupeeDiffSegments } from '../../src/ui/ag2/rupee-diff';
import { type FakeElement, installDomMock } from './ag2-dom-mock';

describe('ui/ag2/rupee-diff', () => {
  let restoreDom: () => void;

  beforeEach(() => {
    restoreDom = installDomMock();
  });

  afterEach(() => {
    restoreDom();
  });

  it('parses single and multiple ₹A → ₹B pairs and plain text cleanly', () => {
    const segs = parseRupeeDiffSegments(
      'Catering ₹2,40,000 → ₹2,25,000 and Decor ₹1,80,000 -> ₹1,53,000 trimmed.',
    );
    expect(segs).toEqual([
      { kind: 'text', text: 'Catering ' },
      { kind: 'diff', from: '₹2,40,000', to: '₹2,25,000' },
      { kind: 'text', text: ' and Decor ' },
      { kind: 'diff', from: '₹1,80,000', to: '₹1,53,000' },
      { kind: 'text', text: ' trimmed.' },
    ]);
    expect(parseRupeeDiffSegments('No rupee changes here.')).toEqual([
      { kind: 'text', text: 'No rupee changes here.' },
    ]);
  });

  it('renders struck-through old amount and bold new amount via el() without innerHTML', () => {
    const host = document.createElement('p') as unknown as FakeElement;
    appendRupeeDiffNodes(host as unknown as HTMLElement, 'Catering ₹2,40,000 → ₹2,25,000');
    const del = host.findAll((el) => el.tagName === 'DEL')[0];
    const strong = host.findAll((el) => el.tagName === 'STRONG')[0];
    expect(del?.textContent).toBe('₹2,40,000');
    expect(strong?.textContent).toBe('₹2,25,000');
  });

  it('renders red-pen objection card and FIXED stamp on resolution', () => {
    const view = createRedPenArgumentView();
    const root = view.container as unknown as FakeElement;
    expect(root.classList.contains('is-hidden')).toBe(true);
    view.pushEvent({
      agent: 'devils-advocate',
      kind: 'reject',
      workstream: 'budget',
      round: 1,
      message: 'Over budget by ₹42,000',
    });
    expect(root.classList.contains('is-hidden')).toBe(false);
    expect(root.findAll((el) => el.classList.contains('arg-fixed-stamp'))).toHaveLength(0);

    view.pushEvent({
      agent: 'workhorse',
      kind: 'revise',
      workstream: 'budget',
      round: 2,
      message: 'Trimmed Decor ₹2,52,000 → ₹2,10,000',
    });
    expect(root.findAll((el) => el.classList.contains('arg-fixed-stamp'))).toHaveLength(1);
    expect(root.findAll((el) => el.tagName === 'DEL')[0]?.textContent).toBe('₹2,52,000');
    expect(root.findAll((el) => el.tagName === 'STRONG')[0]?.textContent).toBe('₹2,10,000');
    view.reset();
    expect(root.classList.contains('is-hidden')).toBe(true);
  });
});
