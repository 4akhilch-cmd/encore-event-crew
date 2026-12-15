/**
 * @module ui/ag2/poster-draw
 * Canvas 2D renderer for the 1080x1350 Sketchbook event poster.
 */
import type { FinalPlan } from '../../core/types';
import { formatEventType } from '../format';
import {
  derivePosterTitle,
  fitTextBlock,
  formatPosterDate,
  pickPosterHighlights,
  POSTER_SIZE,
  type PosterTheme,
  wrapTextLines,
} from './poster-layout';

/** Dynamic poster options controlled by the user in the Poster tab. */
export interface PosterRenderOptions {
  readonly theme: PosterTheme;
  readonly city: string;
  readonly startTime: string;
}

const PAD = 72;
const CARD_X = PAD;
const CARD_Y = PAD;
const CARD_W = POSTER_SIZE.width - PAD * 2;
const CARD_H = POSTER_SIZE.height - PAD * 2;

function drawDotGrid(ctx: CanvasRenderingContext2D, theme: PosterTheme): void {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, POSTER_SIZE.width, POSTER_SIZE.height);
  ctx.fillStyle = theme.dot;
  for (let y = 24; y < POSTER_SIZE.height; y += 32) {
    for (let x = 24; x < POSTER_SIZE.width; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawNotebookFrame(ctx: CanvasRenderingContext2D, theme: PosterTheme): void {
  ctx.fillStyle = theme.ink;
  ctx.fillRect(CARD_X + 16, CARD_Y + 16, CARD_W, CARD_H);
  ctx.fillStyle = theme.card;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, CARD_H);
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 5;
  ctx.strokeRect(CARD_X, CARD_Y, CARD_W, CARD_H);

  // Two washi tape corners
  ctx.save();
  ctx.fillStyle = theme.tape;
  ctx.translate(CARD_X + 110, CARD_Y + 4);
  ctx.rotate(-0.07);
  ctx.fillRect(-85, -20, 170, 42);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = theme.tape;
  ctx.translate(CARD_X + CARD_W - 110, CARD_Y + 6);
  ctx.rotate(0.06);
  ctx.fillRect(-85, -20, 170, 42);
  ctx.restore();
}

function drawMascot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  stroke: string,
  fill: string,
  mood: 'calm' | 'maker' | 'critic',
): void {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = stroke;
  ctx.beginPath();
  ctx.arc(cx - 11, cy - 4, 3.5, 0, Math.PI * 2);
  ctx.arc(cx + 11, cy - 4, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  if (mood === 'calm') {
    ctx.arc(cx, cy + 8, 10, 0.15 * Math.PI, 0.85 * Math.PI);
  } else if (mood === 'maker') {
    ctx.moveTo(cx - 10, cy + 12);
    ctx.lineTo(cx + 10, cy + 12);
  } else {
    ctx.moveTo(cx - 16, cy - 14);
    ctx.lineTo(cx - 4, cy - 10);
    ctx.moveTo(cx + 16, cy - 15);
    ctx.lineTo(cx + 4, cy - 10);
    ctx.moveTo(cx - 10, cy + 14);
    ctx.quadraticCurveTo(cx, cy + 7, cx + 10, cy + 14);
  }
  ctx.stroke();
  ctx.restore();
}

function drawEventBadge(
  ctx: CanvasRenderingContext2D,
  plan: FinalPlan,
  theme: PosterTheme,
  innerX: number,
): void {
  const badgeText = formatEventType(plan.input.eventType).toUpperCase();
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  const badgeW = ctx.measureText(badgeText).width + 36;
  ctx.fillStyle = theme.ink;
  ctx.fillRect(innerX, CARD_Y + 72, badgeW, 46);
  ctx.fillStyle = theme.card;
  ctx.fillText(badgeText, innerX + 18, CARD_Y + 102);
}

function drawTitleBlock(
  ctx: CanvasRenderingContext2D,
  plan: FinalPlan,
  theme: PosterTheme,
): number {
  const innerX = CARD_X + 64;
  const innerW = CARD_W - 128;
  drawEventBadge(ctx, plan, theme, innerX);

  const fitted = fitTextBlock({
    text: derivePosterTitle(plan),
    maxWidth: innerW,
    maxLines: 3,
    maxFontSize: 78,
    minFontSize: 46,
    measure: (candidate, size) => {
      ctx.font = `900 ${String(size)}px "Inter Tight", sans-serif`;
      return ctx.measureText(candidate).width;
    },
  });
  ctx.font = `900 ${String(fitted.fontSize)}px "Inter Tight", sans-serif`;
  ctx.fillStyle = theme.ink;
  let y = CARD_Y + 195;
  const lineH = Math.round(fitted.fontSize * 1.08);
  for (const line of fitted.lines) {
    ctx.fillText(line, innerX, y);
    y += lineH;
  }
  ctx.strokeStyle = theme.pen;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(innerX, y - lineH + 18);
  ctx.lineTo(innerX + Math.min(340, innerW), y - lineH + 12);
  ctx.stroke();
  return y + 26;
}

function drawDetailsAndHighlights(
  ctx: CanvasRenderingContext2D,
  plan: FinalPlan,
  options: PosterRenderOptions,
  startY: number,
): void {
  const { theme } = options;
  const innerX = CARD_X + 64;
  const innerW = CARD_W - 128;

  // Date, time, city, guests box
  ctx.fillStyle = theme.highlight;
  ctx.fillRect(innerX, startY, innerW, 132);
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(innerX, startY, innerW, 132);

  ctx.fillStyle = theme.ink;
  ctx.font = '800 34px "Inter Tight", sans-serif';
  ctx.fillText(formatPosterDate(plan.input.eventDate), innerX + 28, startY + 52);

  ctx.font = '600 24px "IBM Plex Mono", monospace';
  ctx.fillStyle = theme.muted;
  const metaLine = `${options.startTime}  ·  ${options.city}  ·  ${String(plan.input.guests)} guests`;
  ctx.fillText(metaLine, innerX + 28, startY + 100);

  // Schedule highlights
  const hlY = startY + 192;
  ctx.font = '600 20px "IBM Plex Mono", monospace';
  ctx.fillStyle = theme.blue;
  ctx.fillText('SCHEDULE HIGHLIGHTS', innerX, hlY);

  const highlights = pickPosterHighlights(plan);
  ctx.font = '700 30px "Inter Tight", sans-serif';
  let rowY = hlY + 54;
  highlights.forEach((item, idx) => {
    ctx.fillStyle = theme.pen;
    ctx.fillText(`0${String(idx + 1)}`, innerX, rowY);
    ctx.fillStyle = theme.ink;
    const wrapped = wrapTextLines(item, innerW - 76, (s) => ctx.measureText(s).width, 2);
    for (const ln of wrapped) {
      ctx.fillText(ln, innerX + 64, rowY);
      rowY += 38;
    }
    rowY += 18;
  });
}

function drawFooterAndMascots(ctx: CanvasRenderingContext2D, theme: PosterTheme): void {
  const innerX = CARD_X + 64;
  const footerY = CARD_Y + CARD_H - 132;
  ctx.strokeStyle = theme.muted;
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, footerY - 38);
  ctx.lineTo(CARD_X + CARD_W - 64, footerY - 38);
  ctx.stroke();
  ctx.setLineDash([]);

  drawMascot(ctx, innerX + 38, footerY + 28, theme.blue, theme.bg, 'calm');
  drawMascot(ctx, innerX + 124, footerY + 28, theme.ink, theme.bg, 'maker');
  drawMascot(ctx, innerX + 210, footerY + 28, theme.pen, theme.bg, 'critic');

  ctx.font = '700 30px "Kalam", cursive';
  ctx.fillStyle = theme.ink;
  ctx.fillText('planned with Encore', innerX + 278, footerY + 26);
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = theme.muted;
  ctx.fillText('RULES CHECK EVERY RUPEE', innerX + 278, footerY + 58);

  // Approved stamp
  ctx.save();
  ctx.translate(CARD_X + CARD_W - 150, footerY + 26);
  ctx.rotate(-0.08);
  ctx.strokeStyle = theme.green;
  ctx.lineWidth = 4;
  ctx.strokeRect(-86, -28, 172, 56);
  ctx.fillStyle = theme.green;
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText('✓ APPROVED', -70, 8);
  ctx.restore();
}

/**
 * Draws the full 1080x1350 Sketchbook event poster onto `canvas`.
 * @param canvas Target canvas element.
 * @param plan Finished event plan.
 * @param options Selected theme, city, and start time.
 */
export function drawEventPoster(
  canvas: HTMLCanvasElement,
  plan: FinalPlan,
  options: PosterRenderOptions,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  drawDotGrid(ctx, options.theme);
  drawNotebookFrame(ctx, options.theme);
  const nextY = drawTitleBlock(ctx, plan, options.theme);
  drawDetailsAndHighlights(ctx, plan, options, nextY);
  drawFooterAndMascots(ctx, options.theme);
}
