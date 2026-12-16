/**
 * @module ui/ag2/mela-motion
 * Mature Editorial calm motion helpers (no infinite loops, no bounce, no confetti).
 */

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const NOOP = (): void => {
  // intentionally static under Mature Editorial
};

/** Calm no-op under Mature Editorial (replaces 3D hover wobble). */
export function attachPointerTilt(node: HTMLElement, maxDeg = 6): () => void {
  if (maxDeg > 0) node.dataset['editorialTilt'] = 'off';
  return NOOP;
}

/** Calm no-op under Mature Editorial (no continuous background canvas loops). */
export function startDriftingPetals(canvas: HTMLCanvasElement): () => void {
  canvas.dataset['editorialPetals'] = 'off';
  return NOOP;
}

/** Calm no-op under Mature Editorial (no scroll-linked parallax). */
export function attachSkylineParallax(node: HTMLElement): () => void {
  node.dataset['editorialSkyline'] = 'static';
  return NOOP;
}

/**
 * Trigger a single calm antique-gold shimmer highlight on the verdict banner
 * (replaces confetti/petal bursts). Skipped when prefers-reduced-motion is active.
 */
export function launchCelebrationBurst(anchor?: HTMLElement | null): boolean {
  if (typeof document === 'undefined' || prefersReducedMotion()) return false;
  if (!anchor) return true;
  anchor.classList.add('is-gold-shimmer');
  globalThis.setTimeout(() => {
    anchor.classList.remove('is-gold-shimmer');
  }, 600);
  return true;
}
