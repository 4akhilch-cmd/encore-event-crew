import { el, setCssVar } from '../dom';

const BURST_DURATION_MS = 1250;
const PETAL_COUNT = 48;
const MAX_DRIFT_PETALS = 36;
const PETAL_COLORS = ['var(--marigold)', 'var(--rani)', 'var(--peacock)', 'var(--gold-ornament)'];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Attach subtle 3D cursor tilt (<= maxDeg) on pointer: fine devices when motion is enabled. */
export function attachPointerTilt(node: HTMLElement, maxDeg = 6): () => void {
  if (
    typeof window === 'undefined' ||
    prefersReducedMotion() ||
    (typeof window.matchMedia === 'function' && !window.matchMedia('(pointer: fine)').matches)
  ) {
    return () => {
      // no-op on coarse pointers or reduced motion
    };
  }
  node.classList.add('mela-tilt');
  const onMove = (ev: MouseEvent): void => {
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = (ev.clientX - rect.left) / rect.width - 0.5;
    const ny = (ev.clientY - rect.top) / rect.height - 0.5;
    setCssVar(node, '--tilt-x', `${(-ny * maxDeg * 2).toFixed(2)}deg`);
    setCssVar(node, '--tilt-y', `${(nx * maxDeg * 2).toFixed(2)}deg`);
  };
  const onLeave = (): void => {
    setCssVar(node, '--tilt-x', '0deg');
    setCssVar(node, '--tilt-y', '0deg');
  };
  node.addEventListener('mousemove', onMove);
  node.addEventListener('mouseleave', onLeave);
  return () => {
    node.removeEventListener('mousemove', onMove);
    node.removeEventListener('mouseleave', onLeave);
  };
}

interface DriftPetal {
  x: number;
  y: number;
  readonly r: number;
  readonly vy: number;
  readonly vx: number;
  readonly color: string;
}

function createDriftPetals(): DriftPetal[] {
  return Array.from({ length: MAX_DRIFT_PETALS }, (_, i) => ({
    x: (i * 37) % 600,
    y: (i * 53) % 420,
    r: 3 + (i % 4),
    vy: 0.35 + (i % 5) * 0.12,
    vx: ((i % 3) - 1) * 0.25,
    color: i % 4 === 0 ? '#ff5c9a' : i % 2 === 0 ? '#f59e0b' : '#ffb23f',
  }));
}

function drawPetalFrame(
  ctx: CanvasRenderingContext2D,
  petals: readonly DriftPetal[],
  w: number,
  h: number,
): void {
  ctx.clearRect(0, 0, w, h);
  for (const p of petals) {
    p.y = (p.y + p.vy) % h;
    p.x = (p.x + p.vx + w) % w;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Start a lightweight drifting marigold petals canvas loop (pauses when off-screen). */
export function startDriftingPetals(canvas: HTMLCanvasElement): () => void {
  if (typeof window === 'undefined' || prefersReducedMotion()) {
    return () => {
      // skipped on reduced motion
    };
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return () => {
      // no 2d context
    };
  }
  const petals = createDriftPetals();
  let rafId = 0;
  let visible = true;
  const tick = (): void => {
    if (!visible) return;
    drawPetalFrame(ctx, petals, canvas.width || 600, canvas.height || 420);
    rafId = window.requestAnimationFrame(tick);
  };
  rafId = window.requestAnimationFrame(tick);
  const observer =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => {
          visible = entries.some((e) => e.isIntersecting);
          if (visible && !rafId) rafId = window.requestAnimationFrame(tick);
        })
      : null;
  observer?.observe(canvas);
  return () => {
    window.cancelAnimationFrame(rafId);
    observer?.disconnect();
  };
}

/** Attach scroll (first 40% vh) & cursor fill progression (65% -> 100%) to the hero headline. */
export function attachHeadlineFill(node: HTMLElement): () => void {
  setCssVar(node, '--headline-fill', '65%');
  if (typeof window === 'undefined' || prefersReducedMotion()) {
    setCssVar(node, '--headline-fill', '100%');
    return () => {
      // static solid fill under reduced motion
    };
  }
  const onScroll = (): void => {
    const threshold = Math.max(200, (window.innerHeight || 800) * 0.4);
    if (window.scrollY > threshold * 2) return;
    const pct = Math.min(100, Math.round(65 + (Math.max(0, window.scrollY) / threshold) * 35));
    setCssVar(node, '--headline-fill', `${String(pct)}%`);
  };
  const onMove = (ev: MouseEvent): void => {
    const rect = node.getBoundingClientRect();
    if (rect.width === 0) return;
    const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    const pct = Math.max(65, Math.round(65 + ratio * 35));
    setCssVar(node, '--headline-fill', `${String(pct)}%`);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  const finePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
  if (finePointer) node.addEventListener('mousemove', onMove);
  return () => {
    window.removeEventListener('scroll', onScroll);
    if (finePointer) node.removeEventListener('mousemove', onMove);
  };
}

/** Attach slow vertical scroll parallax (transform-only, pointer: fine only) to a skyline node. */
export function attachSkylineParallax(node: HTMLElement): () => void {
  if (
    typeof window === 'undefined' ||
    prefersReducedMotion() ||
    (typeof window.matchMedia === 'function' && !window.matchMedia('(pointer: fine)').matches)
  ) {
    return () => {
      // no-op on coarse pointers or reduced motion
    };
  }
  let rafId = 0;
  const onScroll = (): void => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      const offset = Math.min(36, Math.round(window.scrollY * 0.08));
      setCssVar(node, '--skyline-y', `${String(offset)}px`);
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    window.removeEventListener('scroll', onScroll);
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

/**
 * Launch a 1.2s marigold petal + rani/peacock confetti burst from an anchor element.
 * Removed cleanly after completion and skipped when prefers-reduced-motion is active.
 */
export function launchCelebrationBurst(anchor?: HTMLElement | null): boolean {
  if (typeof document === 'undefined' || prefersReducedMotion()) return false;
  const host = el('div', {
    className: 'celebration-burst',
    attrs: { 'aria-hidden': 'true' },
  });
  const rect = anchor?.getBoundingClientRect();
  const originX = rect ? `${String(Math.round(rect.left + rect.width / 2))}px` : '50%';
  const originY = rect ? `${String(Math.round(rect.top + rect.height / 2))}px` : '35%';

  for (let i = 0; i < PETAL_COUNT; i += 1) {
    const angle = (Math.PI * 2 * i) / PETAL_COUNT + ((i % 5) - 2) * 0.08;
    const distance = 90 + (i % 7) * 34;
    const dx = Math.round(Math.cos(angle) * distance);
    const dy = Math.round(Math.sin(angle) * distance - 50);
    const petal = el('span', { className: 'celebration-petal' });
    setCssVar(petal, '--burst-x', originX);
    setCssVar(petal, '--burst-y', originY);
    setCssVar(petal, '--dx', `${String(dx)}px`);
    setCssVar(petal, '--dy', `${String(dy)}px`);
    setCssVar(petal, '--rot', `${String(((i * 47) % 360) - 180)}deg`);
    setCssVar(petal, '--petal-color', PETAL_COLORS[i % PETAL_COLORS.length] ?? 'var(--marigold)');
    host.appendChild(petal);
  }

  document.body.appendChild(host);
  globalThis.setTimeout(() => {
    host.remove();
  }, BURST_DURATION_MS);
  return true;
}
