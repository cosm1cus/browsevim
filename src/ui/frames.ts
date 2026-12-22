// Frames: the top frame shows hints and the find bar for the whole page, and iframes report
// what's inside them. Messages go through the background, addressed by frameId, so the page
// can neither read nor forge them. The one postMessage is the probe that tells a parent which
// frameId belongs to which <iframe>: a nonce that the child's content script hands to the
// background, which only our content scripts can talk to.

import { deepActiveElement, deepElementFromPoint, composedContains, visibleRect, walkElements } from '../core/dom';
import { send, type FrameMsg } from '../core/messages';

export const isTop = window === window.top;

export interface ChildFrame {
  el: HTMLIFrameElement | HTMLFrameElement;
  frameId: number;
  /** Where the frame's viewport starts, in this frame's viewport. */
  x: number;
  y: number;
  /** The visible part of the frame's viewport, in this frame's viewport. */
  clip: DOMRect;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const toBox = (r: DOMRect): Box => ({ x: r.left, y: r.top, w: r.width, h: r.height });

let myId: Promise<number> | null = null;
export function ownFrameId(): Promise<number> {
  return (myId ??= send<number>({ type: 'frame:id' }));
}

const waiting = new Map<string, (frameId: number) => void>();

function nonce(): string {
  const a = new Uint32Array(4);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => n.toString(36)).join('');
}

/** Visible child frames with their frameIds. Frames our content script can't run in are left out. */
export async function childFrames(timeout = 200): Promise<ChildFrame[]> {
  const els: (HTMLIFrameElement | HTMLFrameElement)[] = [];
  for (const e of walkElements(document)) {
    if ((e instanceof HTMLIFrameElement || e instanceof HTMLFrameElement) && e.contentWindow && visibleRect(e)) els.push(e);
  }
  if (!els.length) return [];
  const me = await ownFrameId();
  const found = await Promise.all(
    els.map(async (el): Promise<ChildFrame | null> => {
      const n = nonce();
      const id = await new Promise<number | null>((resolve) => {
        const t = window.setTimeout(() => {
          waiting.delete(n);
          resolve(null);
        }, timeout);
        waiting.set(n, (fid) => {
          clearTimeout(t);
          waiting.delete(n);
          resolve(fid);
        });
        el.contentWindow?.postMessage({ browsevimProbe: n, parent: me }, '*');
      });
      if (id === null) return null;
      const cs = getComputedStyle(el);
      const { x, y } = frameOrigin(el);
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const v = visibleRect(el);
      if (!v) return null;
      const clip = intersect(v, new DOMRect(x, y, w, h));
      return clip ? { el, frameId: id, x, y, clip } : null;
    }),
  );
  return found.filter((f): f is ChildFrame => !!f);
}

/** Where an <iframe>'s viewport starts, in this frame's viewport. */
export function frameOrigin(el: HTMLElement): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return { x: r.left + el.clientLeft + parseFloat(cs.paddingLeft), y: r.top + el.clientTop + parseFloat(cs.paddingTop) };
}

export function intersect(a: DOMRect, b: DOMRect): DOMRect | null {
  const l = Math.max(a.left, b.left);
  const t = Math.max(a.top, b.top);
  const r = Math.min(a.right, b.right);
  const btm = Math.min(a.bottom, b.bottom);
  return r - l >= 3 && btm - t >= 3 ? new DOMRect(l, t, r - l, btm - t) : null;
}

/**
 * A box reported by a child frame, moved into this frame's viewport: null if it's outside the
 * frame's visible part or covered by something on this page.
 */
export function fromChild(b: Box, f: ChildFrame): DOMRect | null {
  const r = intersect(new DOMRect(b.x + f.x, b.y + f.y, b.w, b.h), f.clip);
  if (!r) return null;
  const hit = deepElementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return hit && composedContains(f.el, hit) ? r : null;
}

/** Sends a message to one frame of this tab; resolves to undefined if it doesn't answer in time. */
export function toFrame<T>(frameId: number, msg: FrameMsg, timeout = 600): Promise<T | undefined> {
  return Promise.race([
    send<T>({ type: 'frame:send', frameId, msg }).catch(() => undefined),
    new Promise<undefined>((r) => window.setTimeout(() => r(undefined), timeout)),
  ]);
}

/** In an iframe: run something in the top frame instead (hints and find cover the whole page). */
export function inTop(msg: FrameMsg): void {
  void toFrame(0, msg);
}

/** The top frame takes the keyboard back from an iframe that has it. */
export function focusTop(): void {
  const a = deepActiveElement();
  if (a instanceof HTMLIFrameElement || a instanceof HTMLFrameElement) a.blur();
}

export function onHello(n: string, frameId: number): void {
  waiting.get(n)?.(frameId);
}

/**
 * Children answer their parent's probe. `orphaned`: this script lost its extension (an update), so
 * the probe is for the copy that replaced it.
 */
export function listenForProbes(signal: AbortSignal, orphaned: () => boolean): void {
  if (isTop) return;
  window.addEventListener(
    'message',
    (e) => {
      if (e.source !== window.parent) return;
      const d = e.data as { browsevimProbe?: unknown; parent?: unknown } | null;
      if (typeof d?.browsevimProbe !== 'string' || typeof d.parent !== 'number' || orphaned()) return;
      e.stopImmediatePropagation();
      void send({ type: 'frame:hello', nonce: d.browsevimProbe, to: d.parent });
    },
    { capture: true, signal },
  );
}
