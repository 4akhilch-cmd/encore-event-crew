/**
 * @module ui/ag2/poster
 * F15 Poster generator tab: renders a 1080x1350 Sketchbook-style event poster
 * on `<canvas>` with 3 themes, editable city/time fields, font preloading,
 * PNG download, and Web Share API file sharing.
 */
import type { FinalPlan } from '../../core/types';
import { UI } from '../constants';
import { el } from '../dom';
import type { ToolTab } from '../tools/types';
import { drawEventPoster } from './poster-draw';
import {
  DEFAULT_POSTER_THEME,
  POSTER_SIZE,
  POSTER_THEMES,
  type PosterTheme,
  readOptionalEventMeta,
} from './poster-layout';

async function loadPosterFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const specs = [
    '900 48px "Inter Tight"',
    '700 30px "Inter Tight"',
    '600 24px "IBM Plex Mono"',
    '700 30px "Kalam"',
  ];
  await Promise.allSettled(specs.map((spec) => document.fonts.load(spec)));
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob);
    }, 'image/png');
  });
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = el('a', { attrs: { href: url, download: filename } });
  document.body.append(link);
  link.click();
  link.remove();
  globalThis.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, UI.downloadRevokeDelayMs);
}

async function sharePosterBlob(blob: Blob, filename: string, status: HTMLElement): Promise<void> {
  const file = new File([blob], filename, { type: 'image/png' });
  const shareData: ShareData = {
    title: 'Encore Event Poster',
    text: 'Planned with Encore',
    files: [file],
  };
  if (
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share(shareData);
      status.textContent = 'Poster shared.';
      return;
    } catch {
      status.textContent = 'Share cancelled.';
      return;
    }
  }
  downloadBlob(blob, filename);
  status.textContent = 'Direct file sharing is unavailable here — downloaded PNG instead.';
}

function buildField(
  id: string,
  labelText: string,
  initialValue: string,
  onInput: () => void,
): { readonly wrap: HTMLElement; readonly input: HTMLInputElement } {
  const wrap = el('div', { className: 'poster-field' });
  const input = el('input', {
    className: 'field-control',
    id,
    attrs: { type: 'text', value: initialValue },
  });
  input.value = initialValue;
  input.addEventListener('input', onInput);
  wrap.append(
    el('label', { className: 'field-label', text: labelText, attrs: { for: id } }),
    input,
  );
  return { wrap, input };
}

function buildThemePicker(
  initial: PosterTheme,
  onSelect: (theme: PosterTheme) => void,
): HTMLElement {
  const group = el('div', {
    className: 'poster-themes',
    attrs: { role: 'group', 'aria-label': 'Poster colour theme' },
  });
  const buttons: HTMLButtonElement[] = [];
  for (const theme of POSTER_THEMES) {
    const btn = el('button', {
      className: `btn btn-secondary btn-compact poster-theme-btn poster-theme-${theme.id}`,
      text: theme.label,
      attrs: { type: 'button', 'aria-pressed': String(theme.id === initial.id) },
    });
    btn.addEventListener('click', () => {
      buttons.forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      onSelect(theme);
    });
    buttons.push(btn);
    group.append(btn);
  }
  return group;
}

function buildPosterActions(
  canvas: HTMLCanvasElement,
  filename: string,
  status: HTMLElement,
): HTMLElement {
  const row = el('div', { className: 'poster-actions' });
  const downloadBtn = el('button', {
    className: 'btn btn-primary',
    text: 'Download PNG',
    attrs: { type: 'button' },
  });
  downloadBtn.addEventListener('click', () => {
    void canvasToPngBlob(canvas).then((blob) => {
      if (!blob) {
        status.textContent = 'Could not export poster image.';
        return;
      }
      downloadBlob(blob, filename);
      status.textContent = 'Poster PNG downloaded.';
    });
  });
  const shareBtn = el('button', {
    className: 'btn btn-secondary',
    text: 'Share',
    attrs: { type: 'button' },
  });
  shareBtn.addEventListener('click', () => {
    void canvasToPngBlob(canvas).then((blob) => {
      if (!blob) {
        status.textContent = 'Could not export poster image.';
        return;
      }
      return sharePosterBlob(blob, filename, status);
    });
  });
  row.append(downloadBtn, shareBtn);
  return row;
}

function buildPosterCanvas(plan: FinalPlan): HTMLCanvasElement {
  return el('canvas', {
    className: 'poster-canvas',
    attrs: {
      width: String(POSTER_SIZE.width),
      height: String(POSTER_SIZE.height),
      role: 'img',
      'aria-label': `Event poster preview for ${plan.input.eventType}`,
    },
  });
}

/**
 * Builds the interactive Poster generator tabpanel for a finished plan.
 * @param plan Finished event plan.
 * @returns Poster tabpanel root element.
 */
export function buildPosterPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'poster-panel' });
  const controls = el('div', { className: 'poster-controls' });
  const defaults = readOptionalEventMeta(plan.input);
  let activeTheme: PosterTheme = DEFAULT_POSTER_THEME;
  const canvas = buildPosterCanvas(plan);
  const status = el('p', {
    className: 'poster-status',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const redraw = (): void => {
    drawEventPoster(canvas, plan, {
      theme: activeTheme,
      city: cityField.input.value.trim() || defaults.city,
      startTime: timeField.input.value.trim() || defaults.startTime,
    });
  };
  const cityField = buildField('poster-city', 'City', defaults.city, redraw);
  const timeField = buildField('poster-time', 'Start time', defaults.startTime, redraw);
  const fieldsRow = el('div', { className: 'poster-fields' });
  fieldsRow.append(cityField.wrap, timeField.wrap);
  const themePicker = buildThemePicker(activeTheme, (nextTheme) => {
    activeTheme = nextTheme;
    redraw();
  });
  const filename = `encore-poster-${plan.input.eventType}-${plan.input.eventDate}.png`;
  controls.append(
    el('p', { className: 'poster-eyebrow', text: '1080 × 1350 Sketchbook poster' }),
    themePicker,
    fieldsRow,
    buildPosterActions(canvas, filename, status),
    status,
  );
  const previewWrap = el('div', { className: 'poster-preview-wrap' });
  previewWrap.append(canvas);
  wrap.append(controls, previewWrap);
  void loadPosterFonts().then(redraw);
  return wrap;
}

/** Registered Results tool tab for the F15 Poster generator. */
export const POSTER_TOOL_TAB: ToolTab = {
  key: 'poster',
  label: 'Poster',
  build: buildPosterPanel,
};
