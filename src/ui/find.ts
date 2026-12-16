// Vim-style search: "/" opens a find bar, matches highlight as you type, Enter keeps them,
// n / N jump between them, Esc clears.
//
// Highlighting uses the CSS Custom Highlight API: no <mark> elements are inserted, so the
// page's DOM (and frameworks that own it) are never touched.

import { flatParent, flatTextNodes, isRendered, viewport } from '../core/dom';
import { childFrames, frameOrigin, inTop, isTop, toBox, toFrame, type Box } from './frames';
import { bringToFront, el, refreshTheme, uiRoot } from './host';
import type { KeyResult, Overlay } from './overlay';
import { toast } from './status';

const HL_ALL = 'browsevim-match';
const HL_CUR = 'browsevim-current';
const MAX_MATCHES = 5000;
const SKIP = new Set(['script', 'style', 'noscript', 'template', 'textarea', 'select', 'option', 'browsevim-ui', 'head', 'title']);

/** A match: here, or the sub-th match inside a child frame. */
type Hit = { range: Range } | { frame: number; frameEl: HTMLElement; sub: number };

interface FindState {
  query: string;
  hits: Hit[];
  /** Matches in this frame (for the highlights). */
  ranges: Range[];
  /** -1: none is current (a parent frame's search, until it lands here). */
  index: number;
  /** Child frames that were searched: they hold highlights to clear. */
  frames: number[];
  /** The child frame showing the current match. */
  shownFrame: number | null;
}

let state: FindState | null = null;
let lastQuery = '';

function highlightsSupported(): boolean {
  return typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';
}

const HL_CSS =
  `::highlight(${HL_ALL}) { background-color: rgba(250, 204, 21, .42); color: inherit; }` +
  `::highlight(${HL_CUR}) { background-color: #f97316; color: #fff; }` +
  `::highlight(browsevim-visual) { background-color: Highlight; color: HighlightText; }`;
const styled = new WeakSet<Document | ShadowRoot>();

/**
 * ::highlight() rules only apply inside the tree that holds them, so a match inside a shadow
 * root needs the rules in that root too.
 */
export function styleHighlights(root: Document | ShadowRoot = document): void {
  if (styled.has(root)) return;
  styled.add(root);
  const style = document.createElement('style');
  style.setAttribute('data-browsevim', '');
  style.textContent = HL_CSS;
  if (root instanceof Document) (root.head ?? root.documentElement).append(style);
  else root.append(style);
}

function styleRangeRoots(ranges: Range[]): void {
  styleHighlights(document);
  for (const r of ranges) {
    const root = r.startContainer.getRootNode();
    if (root instanceof ShadowRoot) styleHighlights(root);
  }
}

function collectText(): { text: string; nodes: Text[]; starts: number[] } {
  const nodes: Text[] = [];
  const starts: number[] = [];
  let text = '';
  const visible = new Map<Element, boolean>();
  const isVisible = (p: Element) => {
    let v = visible.get(p);
    if (v === undefined) {
      v = isRendered(p, (n) => parents.get(n) ?? flatParent(n));
      visible.set(p, v);
    }
    return v;
  };
  const root = document.body ?? document.documentElement;
  // Rendering order, through shadow roots (open and closed) and slots.
  const parents = new Map<Node, Element>();
  for (const t of flatTextNodes(root, (el) => SKIP.has(el.localName), parents)) {
    const p = parents.get(t) ?? flatParent(t);
    if (!p || SKIP.has(p.localName) || !t.data.trim() || !isVisible(p)) continue;
    // A block boundary between nodes should not glue words together.
    const sep = text && !/\s$/.test(text) && getComputedStyle(p).display !== 'inline' ? ' ' : '';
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
    // A Range can't span two shadow trees.
    if (nodes[a]!.getRootNode() !== nodes[b]!.getRootNode()) continue;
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
  if (state) styleRangeRoots(state.ranges);
  CSS.highlights.delete(HL_ALL);
  CSS.highlights.delete(HL_CUR);
  if (!state?.ranges.length) return;
  CSS.highlights.set(HL_ALL, new Highlight(...state.ranges));
  const cur = state.hits[state.index];
  if (cur && 'range' in cur) CSS.highlights.set(HL_CUR, new Highlight(cur.range));
}

/** Whether the <iframe> starts before a match. */
function frameBefore(frame: Element, range: Range): boolean {
  try {
    const fr = document.createRange();
    fr.selectNode(frame);
    return fr.compareBoundaryPoints(Range.START_TO_START, range) < 0;
  } catch {
    return false; // different shadow trees: can't tell, keep the frame's matches after
  }
}

/** This frame's matches and those of its child frames, in page order. */
async function searchAll(query: string): Promise<{ hits: Hit[]; ranges: Range[]; frames: number[] }> {
  const ranges = search(query);
  const hits: Hit[] = ranges.map((range) => ({ range }));
  if (!query.trim()) return { hits, ranges, frames: [] };
  const frames = await childFrames();
  const counts = await Promise.all(frames.map((f) => toFrame<number>(f.frameId, { type: 'find:search', query })));
  frames.forEach((f, k) => {
    const n = Math.min(counts[k] ?? 0, MAX_MATCHES);
    if (!n) return;
    let at = hits.findIndex((h) => 'range' in h && frameBefore(f.el, h.range));
    if (at < 0) at = hits.length;
    hits.splice(at, 0, ...Array.from({ length: n }, (_, sub) => ({ frame: f.frameId, frameEl: f.el, sub })));
  });
  return { hits, ranges, frames: frames.map((f) => f.frameId) };
}

function setState(query: string, found: { hits: Hit[]; ranges: Range[]; frames: number[] }, index: number): void {
  const old = state;
  // Frames searched last time but not now (scrolled out of view) still show the old highlights.
  for (const f of old?.frames ?? []) if (!found.frames.includes(f)) void toFrame(f, { type: 'find:clear' });
  state = { query, ...found, index, shownFrame: null };
}

/** Makes match i current and scrolls it into view; returns where it is in this viewport. */
async function show(i: number): Promise<Box | null> {
  const s = state;
  if (!s) return null;
  s.index = i;
  paint();
  const cur = s.hits[i];
  if (s.shownFrame !== null && !(cur && 'frame' in cur && cur.frame === s.shownFrame)) {
    void toFrame(s.shownFrame, { type: 'find:show', index: -1 });
    s.shownFrame = null;
  }
  if (!cur) return null;
  if ('range' in cur) {
    reveal(cur.range);
    return toBox(cur.range.getBoundingClientRect());
  }
  s.shownFrame = cur.frame;
  cur.frameEl.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' as ScrollBehavior });
  const b = await toFrame<Box | null>(cur.frame, { type: 'find:show', index: cur.sub });
  if (!b) return null;
  // A frame taller than the window (sized to its content) doesn't scroll itself: scroll here.
  const { h } = viewport();
  let o = frameOrigin(cur.frameEl);
  const top = o.y + b.y;
  if (top < h * 0.12 || top + b.h > h * 0.88) {
    window.scrollBy({ top: top - h / 2, behavior: 'instant' as ScrollBehavior });
    o = frameOrigin(cur.frameEl);
  }
  return { x: o.x + b.x, y: o.y + b.y, w: b.w, h: b.h };
}

/** Focuses the link or button the current match is in, if any. */
function focusCurrent(): void {
  const cur = state?.hits[state.index];
  if (!cur) return;
  if ('frame' in cur) {
    cur.frameEl.focus({ preventScroll: true });
    void toFrame(cur.frame, { type: 'find:focus' });
    return;
  }
  window.focus();
  const target = cur.range.startContainer.parentElement?.closest<HTMLElement>('a[href], button, [role="button"], [role="link"]');
  target?.focus({ preventScroll: true });
}

// ---- requests from a parent frame ----

export async function searchForParent(query: string): Promise<number> {
  const found = await searchAll(query);
  setState(query, found, -1);
  paint();
  return found.hits.length;
}

export async function showForParent(index: number): Promise<Box | null> {
  if (!state) return null;
  if (index >= 0) return show(index);
  state.index = -1;
  paint();
  if (state.shownFrame !== null) void toFrame(state.shownFrame, { type: 'find:show', index: -1 });
  state.shownFrame = null;
  return null;
}

export function focusForParent(): void {
  focusCurrent();
}

/** Clears this frame's highlights and its child frames'. */
export function clearTree(): void {
  const frames = state?.frames ?? [];
  state = null;
  paint();
  for (const f of frames) void toFrame(f, { type: 'find:clear' });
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
function firstVisible(hits: Hit[]): number {
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i]!;
    if (('range' in h ? h.range : h.frameEl).getBoundingClientRect().bottom >= 0) return i;
  }
  return 0;
}

/** Matches of the current (or last) search, for visual mode's n / N. */
export function findRanges(): Range[] {
  if (state) return state.ranges;
  return lastQuery ? search(lastQuery) : [];
}

/** The match n / N / Enter last landed on, if highlights are showing (in this frame). */
export function currentMatch(): Range | null {
  const cur = state?.hits[state.index];
  return cur && 'range' in cur ? cur.range : null;
}

export function hasFindHighlights(): boolean {
  return !!state;
}

export function clearFind(): void {
  // The search belongs to the top frame: clear it there (it clears every frame).
  if (!isTop) inTop({ type: 'run', what: 'clearFind' });
  clearTree();
}

/** n / N. Re-runs the last search if the highlights were cleared. */
export async function findNext(delta: number): Promise<void> {
  if (!isTop) {
    inTop({ type: 'run', what: 'findNext', delta });
    return;
  }
  if (!state && lastQuery) {
    const found = await searchAll(lastQuery);
    setState(lastQuery, found, firstVisible(found.hits) - (delta > 0 ? 1 : 0));
  }
  if (!state) {
    toast('No previous search — press / to search');
    return;
  }
  const n = state.hits.length;
  if (!n) {
    toast(`Not found: ${state.query}`);
    return;
  }
  const i = (((state.index + delta) % n) + n) % n;
  await show(i);
  toast(`/${state.query}   ${i + 1} of ${n}`, 900);
}

export class FindOverlay implements Overlay {
  private bar = el('div', 'findbar panel');
  private input = el('input', 'f-input');
  private count = el('span', 'f-count muted');
  private timer = 0;
  private seq = 0;
  private closed = false;
  private readonly startY = window.scrollY;

  constructor(
    private readonly onClose: () => void,
    /** Visual mode: called with the chosen match on Enter instead of focusing it. */
    private readonly onSubmit?: (match: Range | null) => void,
  ) {}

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
      this.timer = window.setTimeout(() => void this.run(), 60);
    });
    const hints = el('span', 'f-hints muted');
    hints.append(el('kbd', undefined, '↵'), ' done  ', el('kbd', undefined, 'Esc'), ' clear');
    this.bar.append(el('span', 'f-slash', '/'), this.input, this.count, hints);
    root.append(this.bar);
    if (!highlightsSupported()) this.count.textContent = 'highlighting unsupported';
    this.input.focus({ preventScroll: true });
  }

  private async run(): Promise<void> {
    const seq = ++this.seq;
    const q = this.input.value.trim();
    if (!q) {
      clearTree();
      this.count.textContent = '';
      return;
    }
    const found = await searchAll(q);
    if (seq !== this.seq) return;
    setState(q, found, -1);
    const n = found.hits.length;
    if (n) await show(firstVisible(found.hits));
    else paint();
    if (seq !== this.seq) return;
    this.count.textContent = n ? `${state!.index + 1}/${n}${n >= MAX_MATCHES ? '+' : ''}` : 'no matches';
  }

  private step(delta: number): void {
    if (!state?.hits.length) return;
    const n = state.hits.length;
    const i = (((state.index + delta) % n) + n) % n;
    this.count.textContent = `${i + 1}/${n}`;
    void show(i);
  }

  handleKey(_e: KeyboardEvent, key: string): KeyResult {
    switch (key) {
      case '<Esc>':
        this.seq++;
        clearFind();
        window.scrollTo({ top: this.startY, behavior: 'instant' as ScrollBehavior });
        this.close();
        return 'consume';
      case '<CR>': {
        // Typed faster than the debounce: search now.
        const pending = this.timer !== 0 && state?.query !== this.input.value.trim();
        clearTimeout(this.timer);
        this.close();
        void (pending ? this.run() : Promise.resolve()).then(() => {
          if (state) lastQuery = state.query;
          if (this.onSubmit) this.onSubmit(currentMatch());
          // Land on the match: if it's inside a link or button, focus it so Enter opens it.
          else focusCurrent();
        });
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
