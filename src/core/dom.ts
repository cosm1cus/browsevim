// DOM helpers that see through shadow roots (including closed ones, which extensions can open).

// Firefox: a property of Element in content scripts (not a method).
type ShadowCapable = Element & { openOrClosedShadowRoot?: ShadowRoot | null | (() => ShadowRoot | null) };

export function shadowRootOf(el: Element): ShadowRoot | null {
  if (el.shadowRoot) return el.shadowRoot;
  // Chromium exposes closed roots to extensions via chrome.dom, Firefox via a property on Element.
  const c = (globalThis as any).chrome;
  if (c?.dom?.openOrClosedShadowRoot) {
    try {
      return c.dom.openOrClosedShadowRoot(el) ?? null;
    } catch {
      return null;
    }
  }
  try {
    const v = (el as ShadowCapable).openOrClosedShadowRoot;
    return (typeof v === 'function' ? v.call(el) : v) ?? null;
  } catch {
    return null;
  }
}

export function composedParent(node: Node): Node | null {
  if (node.parentNode instanceof ShadowRoot) return node.parentNode.host;
  return node.parentNode;
}

export function composedContains(ancestor: Node, node: Node | null): boolean {
  for (let n: Node | null = node; n; n = composedParent(n)) if (n === ancestor) return true;
  return false;
}

export function deepActiveElement(): Element | null {
  let el: Element | null = document.activeElement;
  while (el) {
    const root = shadowRootOf(el);
    const inner = root?.activeElement;
    if (!inner || inner === el) break;
    el = inner;
  }
  return el;
}

export function deepElementFromPoint(x: number, y: number): Element | null {
  let el = document.elementFromPoint(x, y);
  while (el) {
    const root = shadowRootOf(el);
    const inner = root?.elementFromPoint(x, y);
    if (!inner || inner === el) break;
    el = inner;
  }
  return el;
}

const TEXT_INPUT_TYPES = new Set([
  'text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'datetime-local',
  'month', 'week', 'time', '',
]);

export function isEditable(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLInputElement) return TEXT_INPUT_TYPES.has(el.type) && !el.readOnly && !el.disabled;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  const role = el.getAttribute('role');
  return role === 'textbox' || role === 'searchbox' || role === 'combobox';
}

/** Editors that have their own vim mode or use Escape themselves: we must not steal Esc there. */
export function isInCodeEditor(el: Element | null): boolean {
  return !!el?.closest?.('.cm-editor, .CodeMirror, .monaco-editor, .ace_editor');
}

export function* walkElements(root: Document | ShadowRoot | Element): Generator<Element> {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    const el = node as Element;
    yield el;
    const sr = shadowRootOf(el);
    if (sr) yield* walkElements(sr);
    node = walker.nextNode();
  }
}

/**
 * Text nodes in the order they're rendered: shadow trees (open and closed) instead of a host's
 * light children, and slotted nodes where their slot is. `skip` prunes whole subtrees.
 */
export function flatTextNodes(root: Node, skip: (el: Element) => boolean, parents?: Map<Node, Element>): Text[] {
  const out: Text[] = [];
  const stack: Node[] = [root];
  while (stack.length) {
    const n = stack.pop()!;
    if (n.nodeType === Node.TEXT_NODE) {
      out.push(n as Text);
      continue;
    }
    let kids: ArrayLike<Node>;
    if (n.nodeType === Node.ELEMENT_NODE) {
      const el = n as Element;
      if (skip(el)) continue;
      kids = el.childNodes;
      if (el.localName === 'slot' && el.getRootNode() instanceof ShadowRoot) {
        const assigned = (el as HTMLSlotElement).assignedNodes();
        if (assigned.length) kids = assigned;
      } else {
        const sr = shadowRootOf(el);
        if (sr) kids = sr.childNodes;
      }
    } else if (n.nodeType === Node.DOCUMENT_NODE || n.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
      kids = n.childNodes;
    } else continue;
    for (let i = kids.length - 1; i >= 0; i--) {
      // Rendering parent: the slot for slotted nodes (assignedSlot is null in closed roots).
      if (parents && n.nodeType === Node.ELEMENT_NODE) parents.set(kids[i]!, n as Element);
      else if (parents && n instanceof ShadowRoot) parents.set(kids[i]!, n.host);
      stack.push(kids[i]!);
    }
  }
  return out;
}

/**
 * Whether an element is rendered. Elements without a box of their own (display: contents,
 * which slots are) report false from checkVisibility, so they defer to their parent.
 */
export function isRendered(el: Element, parentOf: (n: Node) => Element | null = flatParent): boolean {
  let e: Element | null = el;
  for (let i = 0; e && i < 8; i++) {
    if (typeof e.checkVisibility !== 'function') return true;
    if (e.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions)) return true;
    if (getComputedStyle(e).display !== 'contents') return false;
    e = parentOf(e);
  }
  return false;
}

/** The element a node is rendered inside: its slot, its parent, or its shadow host. */
export function flatParent(n: Node): Element | null {
  const slot = (n as Element | Text).assignedSlot;
  if (slot) return slot;
  const p = n.parentNode;
  if (p instanceof ShadowRoot) return p.host;
  return p instanceof Element ? p : null;
}

export function viewport() {
  const vv = window.visualViewport;
  return { w: vv?.width ?? window.innerWidth, h: vv?.height ?? window.innerHeight };
}

/** The part of an element's box that is inside the viewport, or null. */
export function visibleRect(el: Element): DOMRect | null {
  const { w, h } = viewport();
  const rects = el.getClientRects();
  for (const r of Array.from(rects)) {
    const left = Math.max(0, r.left);
    const top = Math.max(0, r.top);
    const right = Math.min(w, r.right);
    const bottom = Math.min(h, r.bottom);
    if (right - left >= 3 && bottom - top >= 3) return new DOMRect(left, top, right - left, bottom - top);
  }
  return null;
}

/**
 * True when the page has media Space should control: a video with a source that is at least
 * 200×112 px on screen, or audio that is playing. Players (YouTube, Vimeo, Twitch, Netflix)
 * use Space for play/pause, so it goes to them instead of starting the leader.
 */
export function mediaInView(): boolean {
  for (const m of Array.from(document.querySelectorAll<HTMLMediaElement>('video, audio'))) {
    if (!(m.currentSrc || m.src || m.srcObject || m.querySelector('source'))) continue;
    if (m instanceof HTMLAudioElement) {
      if (!m.paused) return true;
      continue;
    }
    const r = visibleRect(m);
    if (r && r.width >= 200 && r.height >= 112 && getComputedStyle(m).visibility !== 'hidden') return true;
  }
  return false;
}

export function pageIsDark(): boolean {
  for (const el of [document.body, document.documentElement]) {
    if (!el) continue;
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(getComputedStyle(el).backgroundColor);
    if (!m) continue;
    const alpha = m[4] === undefined ? 1 : Number(m[4]);
    if (alpha < 0.5) continue;
    const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45;
  }
  const scheme = getComputedStyle(document.documentElement).colorScheme;
  return scheme.includes('dark') && matchMedia('(prefers-color-scheme: dark)').matches;
}
