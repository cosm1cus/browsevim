// Vim-style search: "/" opens a find bar, matches highlight as you type, Enter keeps them,
// n / N jump between them, Esc clears.
//
// Highlighting uses the CSS Custom Highlight API: no <mark> elements are inserted, so the
// page's DOM (and frameworks that own it) are never touched.

import { viewport } from '../core/dom';
import { bringToFront, el, refreshTheme, uiRoot } from './host';
import type { KeyResult, Overlay } from './overlay';
import { toast } from './status';

const HL_ALL = 'browsevim-match';
const HL_CUR = 'browsevim-current';
const MAX_MATCHES = 5000;
const SKIP = new Set(['script', 'style', 'noscript', 'template', 'textarea', 'select', 'option', 'browsevim-ui', 'head', 'title']);

interface FindState {
  query: string;
  ranges: Range[];
  index: number;
}

let state: FindState | null = null;
let lastQuery = '';

function highlightsSupported(): boolean {
  return typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';
}

function ensureStyle(): void {
  if (document.getElementById('browsevim-find-style')) return;
  const css =
    `::highlight(${HL_ALL}) { background-color: rgba(250, 204, 21, .42); color: inherit; }` +
    `::highlight(${HL_CUR}) { background-color: #f97316; color: #fff; }`;
  const style = document.createElement('style');
  style.id = 'browsevim-find-style';
  style.textContent = css;
  (document.head ?? document.documentElement).append(style);
}

function collectText(): { text: string; nodes: Text[]; starts: number[] } {
  const nodes: Text[] = [];
  const starts: number[] = [];
  let text = '';
  const visible = new Map<Element, boolean>();
  const isVisible = (p: Element) => {
    let v = visible.get(p);
    if (v === undefined) {
      v = typeof p.checkVisibility === 'function' ? p.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions) : true;
      visible.set(p, v);
    }
    return v;
  };
  const root = document.body ?? document.documentElement;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const p = n.parentElement;
      if (!p || SKIP.has(p.localName) || !(n as Text).data.trim()) return NodeFilter.FILTER_REJECT;
      return isVisible(p) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text;
    // A block boundary between nodes should not glue words together.
    const sep = text && !/\s$/.test(text) && t.parentElement && getComputedStyle(t.parentElement).display !== 'inline' ? ' ' : '';
    text += sep;
    nodes.push(t);
    starts.push(text.length);
    text += t.data;
  }
  return { text, nodes, starts };
}

function locate(starts: number[], pos: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]! <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function search(query: string): Range[] {
  const q = query.trim();
  if (!q) return [];
  const { text, nodes, starts } = collectText();
  // Smart case, like vim's 'smartcase': case-sensitive only when the query has capitals.
  const flags = q !== q.toLowerCase() ? 'g' : 'gi';
  const pattern = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const re = new RegExp(pattern, flags);
  const ranges: Range[] = [];
  for (let m = re.exec(text); m && ranges.length < MAX_MATCHES; m = re.exec(text)) {
    if (!m[0]) {
      re.lastIndex++;
      continue;
    }
    const a = locate(starts, m.index);
    const b = locate(starts, m.index + m[0].length - 1);
    const r = document.createRange();
    try {
      r.setStart(nodes[a]!, Math.min(nodes[a]!.length, m.index - starts[a]!));
      r.setEnd(nodes[b]!, Math.min(nodes[b]!.length, m.index + m[0].length - starts[b]!));
      ranges.push(r);
    } catch {
      /* text changed under us */
    }
  }
  return ranges;
}

function paint(): void {
  if (!highlightsSupported()) return;
  ensureStyle();
  CSS.highlights.delete(HL_ALL);
  CSS.highlights.delete(HL_CUR);
  if (!state?.ranges.length) return;
  CSS.highlights.set(HL_ALL, new Highlight(...state.ranges));
  const cur = state.ranges[state.index];
  if (cur) CSS.highlights.set(HL_CUR, new Highlight(cur));
}

function reveal(range: Range): void {
  const { h } = viewport();
  let r = range.getBoundingClientRect();
  if (r.top >= h * 0.12 && r.bottom <= h * 0.88) return;
  const host = range.startContainer.parentElement;
  host?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' as ScrollBehavior });
  r = range.getBoundingClientRect();
  // Long paragraphs: centre the match itself, not its element.
  if (r.top < 0 || r.bottom > h) window.scrollBy({ top: r.top - h / 2, behavior: 'instant' as ScrollBehavior });
}

/** Index of the first match at or below the top of the viewport. */
function firstVisible(ranges: Range[]): number {
  for (let i = 0; i < ranges.length; i++) if (ranges[i]!.getBoundingClientRect().bottom >= 0) return i;
  return 0;
}

export function hasFindHighlights(): boolean {
  return !!state;
}

export function clearFind(): void {
  state = null;
  if (highlightsSupported()) {
    CSS.highlights.delete(HL_ALL);
    CSS.highlights.delete(HL_CUR);
  }
}

/** n / N. Re-runs the last search if the highlights were cleared. */
export function findNext(delta: number): void {
  if (!state && lastQuery) {
    const ranges = search(lastQuery);
    state = { query: lastQuery, ranges, index: firstVisible(ranges) - (delta > 0 ? 1 : 0) };
  }
  if (!state) {
    toast('No previous search — press / to search');
    return;
  }
  const n = state.ranges.length;
  if (!n) {
    toast(`Not found: ${state.query}`);
    return;
  }
  state.index = (((state.index + delta) % n) + n) % n;
  paint();
  reveal(state.ranges[state.index]!);
  toast(`/${state.query}   ${state.index + 1} of ${n}`, 900);
}

export class FindOverlay implements Overlay {
  private bar = el('div', 'findbar panel');
  private input = el('input', 'f-input');
  private count = el('span', 'f-count muted');
  private timer = 0;
  private closed = false;
  private readonly startY = window.scrollY;

  constructor(private readonly onClose: () => void) {}

  open(): void {
    refreshTheme();
    const root = uiRoot();
    bringToFront();
    this.input.type = 'text';
    this.input.spellcheck = false;
    this.input.autocomplete = 'off';
    this.input.placeholder = 'Search page…';
    this.input.setAttribute('aria-label', 'Search in page');
    this.input.addEventListener('input', () => {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.run(), 60);
    });
    const hints = el('span', 'f-hints muted');
    hints.append(el('kbd', undefined, '↵'), ' done  ', el('kbd', undefined, 'Esc'), ' clear');
    this.bar.append(el('span', 'f-slash', '/'), this.input, this.count, hints);
    root.append(this.bar);
    if (!highlightsSupported()) this.count.textContent = 'highlighting unsupported';
    this.input.focus({ preventScroll: true });
  }

  private run(): void {
    const q = this.input.value;
    const ranges = search(q);
    state = q.trim() ? { query: q.trim(), ranges, index: firstVisible(ranges) } : null;
    paint();
    if (state?.ranges.length) reveal(state.ranges[state.index]!);
    this.count.textContent = !q.trim() ? '' : ranges.length ? `${state!.index + 1}/${ranges.length}${ranges.length >= MAX_MATCHES ? '+' : ''}` : 'no matches';
  }

  private step(delta: number): void {
    if (!state?.ranges.length) return;
    const n = state.ranges.length;
    state.index = (((state.index + delta) % n) + n) % n;
    paint();
    reveal(state.ranges[state.index]!);
    this.count.textContent = `${state.index + 1}/${n}`;
  }

  handleKey(_e: KeyboardEvent, key: string): KeyResult {
    switch (key) {
      case '<Esc>':
        clearFind();
        window.scrollTo({ top: this.startY, behavior: 'instant' as ScrollBehavior });
        this.close();
        return 'consume';
      case '<CR>': {
        clearTimeout(this.timer);
        this.run();
        if (state) lastQuery = state.query;
        const cur = state?.ranges[state.index];
        this.close();
        // Land on the match: if it's inside a link or button, focus it so Enter opens it.
        const target = cur?.startContainer.parentElement?.closest<HTMLElement>('a[href], button, [role="button"], [role="link"]');
        target?.focus({ preventScroll: true });
        return 'consume';
      }
      case '<Down>':
      case '<C-n>':
      case '<Tab>':
        this.step(1);
        return 'consume';
      case '<Up>':
      case '<C-p>':
      case '<S-Tab>':
        this.step(-1);
        return 'consume';
    }
    return 'type';
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    this.bar.remove();
    this.input.blur();
    this.onClose();
  }
}
