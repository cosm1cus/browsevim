// DOM helpers that see through shadow roots (including closed ones, which extensions can open).

type ShadowCapable = Element & { openOrClosedShadowRoot?: () => ShadowRoot | null };

export function shadowRootOf(el: Element): ShadowRoot | null {
  if (el.shadowRoot) return el.shadowRoot;
  // Chromium exposes closed roots to extensions via chrome.dom, Firefox via a method on Element.
  const c = (globalThis as any).chrome;
  if (c?.dom?.openOrClosedShadowRoot) {
    try {
      return c.dom.openOrClosedShadowRoot(el) ?? null;
    } catch {
      return null;
    }
  }
  const fn = (el as ShadowCapable).openOrClosedShadowRoot;
  if (typeof fn === 'function') {
    try {
      return fn.call(el) ?? null;
    } catch {
      return null;
    }
  }
  return null;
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
