// Smooth, container-aware scrolling.
//
// Most vim extensions scroll `window`, which does nothing on apps whose content lives in an
// inner scrolling <div> (Gmail, Slack, Notion, docs sites with sidebars...). We pick the
// container the user is actually looking at and animate it with an exponential ease that
// merges repeated key presses into one continuous motion.

import { composedParent, deepActiveElement, deepElementFromPoint, viewport } from './dom';

type Axis = 'x' | 'y';

let lastInteracted: Element | null = null;
let cached: { el: Element; axis: Axis; at: number } | null = null;

export function trackInteractions(): void {
  const remember = (e: Event) => {
    const t = e.composedPath()[0];
    if (t instanceof Element) {
      lastInteracted = t;
      cached = null;
    }
  };
  window.addEventListener('mousedown', remember, true);
  window.addEventListener('focusin', remember, true);
}

function canScroll(el: Element, axis: Axis): boolean {
  const isRoot = el === document.scrollingElement;
  const size = axis === 'y' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
  if (size <= 2) return false;
  if (isRoot) {
    const o = getComputedStyle(document.body ?? el)[axis === 'y' ? 'overflowY' : 'overflowX'];
    const ro = getComputedStyle(el)[axis === 'y' ? 'overflowY' : 'overflowX'];
    return ro !== 'hidden' && (o !== 'hidden' || ro === 'scroll');
  }
  const o = getComputedStyle(el)[axis === 'y' ? 'overflowY' : 'overflowX'];
  return o === 'auto' || o === 'scroll' || o === 'overlay';
}

function scrollableAncestor(start: Element | null, axis: Axis): Element | null {
  for (let n: Node | null = start; n; n = composedParent(n)) {
    if (n instanceof Element && n !== document.body && canScroll(n, axis)) return n;
  }
  return null;
}

function largestVisibleScroller(axis: Axis): Element | null {
  const { w, h } = viewport();
  let best: Element | null = null;
  let bestArea = 0;
  const seen = new Set<Element>();
  // Sample a few points instead of scanning the whole DOM.
  for (const [fx, fy] of [[0.5, 0.5], [0.5, 0.25], [0.5, 0.75], [0.3, 0.5], [0.7, 0.5]] as const) {
    const hit = deepElementFromPoint(w * fx, h * fy);
    const s = scrollableAncestor(hit, axis);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    const r = s.getBoundingClientRect();
    const area = Math.max(0, Math.min(r.right, w) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, h) - Math.max(r.top, 0));
    if (area > bestArea) {
      bestArea = area;
      best = s;
    }
  }
  return best;
}

export function findScroller(axis: Axis): Element | null {
  if (cached && cached.axis === axis && cached.el.isConnected && performance.now() - cached.at < 1500) {
    cached.at = performance.now();
    return cached.el;
  }
  const active = deepActiveElement();
  const start = lastInteracted?.isConnected ? lastInteracted : active !== document.body ? active : null;
  const el =
    scrollableAncestor(start, axis) ??
    (document.scrollingElement && canScroll(document.scrollingElement, axis) ? document.scrollingElement : null) ??
    largestVisibleScroller(axis);
  if (el) cached = { el, axis, at: performance.now() };
  return el;
}

// ---- animation ----

interface Anim {
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  raf: number;
}

const anims = new WeakMap<Element, Anim>();
let smooth = true;
export function setSmoothScroll(on: boolean): void {
  smooth = on;
}
const reducedMotion = () => !smooth || matchMedia('(prefers-reduced-motion: reduce)').matches;

function setPos(el: Element, x: number, y: number): void {
  // 'instant' overrides CSS `scroll-behavior: smooth`, which would fight our own easing.
  const opts = { left: x, top: y, behavior: 'instant' as ScrollBehavior };
  if (el === document.scrollingElement) window.scrollTo(opts);
  else el.scrollTo(opts);
}

function maxOf(el: Element) {
  return { x: el.scrollWidth - el.clientWidth, y: el.scrollHeight - el.clientHeight };
}

export function animateTo(el: Element, x: number, y: number): void {
  const max = maxOf(el);
  x = Math.max(0, Math.min(max.x, x));
  y = Math.max(0, Math.min(max.y, y));
  if (reducedMotion()) {
    setPos(el, x, y);
    return;
  }
  let a = anims.get(el);
  if (a) {
    a.x = x;
    a.y = y;
    return;
  }
  a = { x, y, lastX: el.scrollLeft, lastY: el.scrollTop, raf: 0 };
  anims.set(el, a);
  const step = () => {
    const anim = anims.get(el)!;
    const cx = el.scrollLeft;
    const cy = el.scrollTop;
    // Someone else (wheel, page script) moved it: yield.
    if (Math.abs(cx - anim.lastX) > 2 || Math.abs(cy - anim.lastY) > 2) {
      anims.delete(el);
      return;
    }
    const dx = anim.x - cx;
    const dy = anim.y - cy;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
      setPos(el, anim.x, anim.y);
      anims.delete(el);
      return;
    }
    const ease = (d: number) => (Math.abs(d) < 1 ? d : Math.sign(d) * Math.max(1, Math.abs(d) * 0.24));
    const nx = cx + ease(dx);
    const ny = cy + ease(dy);
    setPos(el, nx, ny);
    anim.lastX = el.scrollLeft;
    anim.lastY = el.scrollTop;
    // Stuck (e.g. content shrank): stop instead of spinning.
    if (anim.lastX === cx && anim.lastY === cy) {
      anims.delete(el);
      return;
    }
    anim.raf = requestAnimationFrame(step);
  };
  a.raf = requestAnimationFrame(step);
}

export function scrollBy(dx: number, dy: number): void {
  const el = findScroller(dy !== 0 ? 'y' : 'x');
  if (!el) return;
  const a = anims.get(el);
  const baseX = a ? a.x : el.scrollLeft;
  const baseY = a ? a.y : el.scrollTop;
  animateTo(el, baseX + dx, baseY + dy);
}

export function scrollTo(pos: { x?: number; y?: number }): void {
  const el = findScroller(pos.y !== undefined ? 'y' : 'x');
  if (!el) return;
  const max = maxOf(el);
  const x = pos.x === undefined ? el.scrollLeft : pos.x === Infinity ? max.x : pos.x;
  const y = pos.y === undefined ? el.scrollTop : pos.y === Infinity ? max.y : pos.y;
  animateTo(el, x, y);
}

export function pageHeight(): number {
  const el = findScroller('y');
  return el && el !== document.scrollingElement ? el.clientHeight : viewport().h;
}
