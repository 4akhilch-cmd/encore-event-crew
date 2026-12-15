/**
 * @module ui/ag2/waiting-bar
 * Live waiting experience for the Agent room: paper-trail-driven progress bar
 * (never fakes 100%), elapsed seconds timer, rotating Kalam rule facts, and a
 * "Skip to the 12-second demo" link.
 */
import { el, setCssVar } from '../dom';
import type { TrailStageIndex } from './paper-trail';

/** Real rule facts rotated in Kalam handwriting while the crew works. */
export const WAITING_NOTES: readonly string[] = [
  'Contingency must stay above 5%: weddings always overrun.',
  'Every budget line is checked to the exact rupee — zero rounding drift.',
  'No milestone or checklist task can ever land after your event day.',
  "Devil's Advocate rejects bad drafts so Workhorse fixes them before you see it.",
  'Every probability, rupee total, and date is computed in deterministic code.',
];

const STAGE_PROGRESS: Readonly<Record<TrailStageIndex, number>> = {
  0: 15,
  1: 35,
  2: 60,
  3: 85,
  4: 95,
};

const TICK_MS = 1_000;
const NOTE_ROTATE_SECONDS = 5;

/** Maps a paper-trail stage index to an honest estimated percentage (never fake 100%). */
export function progressForStage(stage: TrailStageIndex, finished: boolean): number {
  return finished ? 100 : STAGE_PROGRESS[stage];
}

/** Controller for the Agent room waiting bar. */
export interface WaitingBarHandle {
  readonly element: HTMLElement;
  start(): void;
  setStage(stage: TrailStageIndex): void;
  finish(): void;
}

function buildWaitingDom(onSkipDemo: () => void): {
  readonly element: HTMLElement;
  readonly elapsedEl: HTMLElement;
  readonly fill: HTMLElement;
  readonly noteEl: HTMLElement;
} {
  const element = el('div', { className: 'waiting-bar is-hidden' });
  const topRow = el('div', { className: 'waiting-top' });
  const elapsedEl = el('span', { className: 'waiting-elapsed mono', text: 'Elapsed: 0s' });
  const skipLink = el('a', {
    className: 'waiting-skip',
    text: 'Skip to the 12-second demo',
    attrs: { href: '#demo' },
  });
  skipLink.addEventListener('click', (ev) => {
    ev.preventDefault();
    onSkipDemo();
  });
  topRow.append(elapsedEl, skipLink);
  const track = el('div', { className: 'waiting-track', attrs: { 'aria-hidden': 'true' } });
  const fill = el('div', { className: 'waiting-fill' });
  track.append(fill);
  const noteEl = el('p', { className: 'waiting-note', text: WAITING_NOTES[0] ?? '' });
  element.append(topRow, track, noteEl);
  return { element, elapsedEl, fill, noteEl };
}

/**
 * Builds the live waiting bar shown while the crew runs.
 * @param onSkipDemo Callback invoked when the user clicks "Skip to the 12-second demo".
 * @returns Handle controlling start, stage updates, and completion cleanup.
 */
export function createWaitingBar(onSkipDemo: () => void): WaitingBarHandle {
  const { element, elapsedEl, fill, noteEl } = buildWaitingDom(onSkipDemo);
  let timerId: ReturnType<typeof setInterval> | null = null;
  let seconds = 0;

  const stopTimer = (): void => {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  };

  return {
    element,
    start() {
      stopTimer();
      seconds = 0;
      element.classList.remove('is-hidden');
      elapsedEl.textContent = 'Elapsed: 0s';
      noteEl.textContent = WAITING_NOTES[0] ?? '';
      setCssVar(fill, '--wait-pct', `${String(progressForStage(0, false))}%`);
      timerId = setInterval(() => {
        seconds += 1;
        elapsedEl.textContent = `Elapsed: ${String(seconds)}s`;
        if (seconds % NOTE_ROTATE_SECONDS === 0) {
          noteEl.textContent =
            WAITING_NOTES[Math.floor(seconds / NOTE_ROTATE_SECONDS) % WAITING_NOTES.length] ?? '';
        }
      }, TICK_MS);
    },
    setStage(stage: TrailStageIndex) {
      setCssVar(fill, '--wait-pct', `${String(progressForStage(stage, false))}%`);
    },
    finish() {
      stopTimer();
      setCssVar(fill, '--wait-pct', '100%');
      element.classList.add('is-hidden');
    },
  };
}
