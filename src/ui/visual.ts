// Caret and visual modes: a vim cursor on the page's text.
//
//   CARET        the cursor moves (h j k l w e b 0 $ { } gg G n N /); v / V start selecting
//   VISUAL       the selection runs from where v was pressed to the cursor, inclusive like vim
//   VISUAL LINE  whole (wrapped, on-screen) lines
//
// We keep the anchor and cursor ourselves and derive the browser selection from them, so the
// selection is always real (Ctrl+C, drag-and-drop and the page's own "share" buttons work).

import { Dispatcher, Keymap, type Command, type Group } from '../core/keymap';
import { send } from '../core/messages';
import { toAltKey } from '../core/keys';
import {
  afterChar, blockBack, blockEnd, blockForward, blockStart, charBack, charForward, textBetween, TextCursor,
  TextIndex, wordBack, wordBounds, wordEnd, wordForward, type Pos,
} from '../core/textnav';
import { currentMatch, findRanges, FindOverlay, styleHighlights } from './find';
import { copyText } from './hints';
import { bringToFront, el, refreshTheme, uiRoot } from './host';
import type { KeyResult, Overlay } from './overlay';
import { flashRect, setShowcmd, setStatus, statusParts, toast } from './status';
import { HelpOverlay, hideWhichKey, scheduleWhichKey } from './whichkey';

export type VisualKind = 'caret' | 'visual' | 'line';

export interface VisualStart {
  anchor: Pos;
  cursor: Pos;
}

const MARGIN = 48;
const isEditableNode = (n: Node | null) => !!(n instanceof Element ? n : n?.parentElement)?.closest('input, textarea, [contenteditable=""], [contenteditable="true"]');

// ---------- DOM helpers ----------

function caretFromPoint(x: number, y: number): { node: Node; offset: number } | null {
  const d = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (d.caretPositionFromPoint) {
    const p = d.caretPositionFromPoint(x, y);
    return p ? { node: p.offsetNode, offset: p.offset } : null;
  }
  const r = d.caretRangeFromPoint?.(x, y);
  return r ? { node: r.startContainer, offset: r.startOffset } : null;
}

/** Screen box of the character after `p`; a 0-width box at the text's end. */
export function charRect(p: Pos): DOMRect | null {
  const r = document.createRange();
  if (p.offset < p.node.length) {
    r.setStart(p.node, p.offset);
    r.setEnd(p.node, p.offset + 1);
    const rects = [...r.getClientRects()];
    const box = rects.find((x) => x.width > 0) ?? rects[0];
    if (box && (box.width || box.height)) return box;
  }
  if (!p.node.length) return null;
  r.setStart(p.node, Math.max(0, p.node.length - 1));
  r.setEnd(p.node, p.node.length);
  const last = [...r.getClientRects()].pop();
  return last ? new DOMRect(last.right, last.top, 0, last.height) : null;
}

function scrollParent(e: Element | null): Element | null {
  for (; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (/(auto|scroll|overlay)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) return e;
  }
  return null;
}

const instant = 'instant' as ScrollBehavior;

/** Scrolls the cursor's container (and then the window) just enough to show it. */
function ensureVisible(p: Pos): void {
  let r = charRect(p);
  if (!r) return;
  const sp = scrollParent(p.node.parentElement);
  if (sp) {
    const b = sp.getBoundingClientRect();
    const m = Math.min(MARGIN, b.height / 4);
    if (r.top < b.top + m) sp.scrollBy({ top: r.top - b.top - m, behavior: instant });
    else if (r.bottom > b.bottom - m) sp.scrollBy({ top: r.bottom - b.bottom + m, behavior: instant });
    r = charRect(p) ?? r;
  }
  const h = window.innerHeight;
  if (r.top < MARGIN) window.scrollBy({ top: r.top - MARGIN, behavior: instant });
  else if (r.bottom > h - MARGIN) window.scrollBy({ top: r.bottom - h + MARGIN, behavior: instant });
}

/** Where to start without hints: the page's selection, or the current search match. */
export function startFromPage(): VisualStart | null {
  const index = new TextIndex();
  const sel = getSelection();
  if (sel && sel.rangeCount && !sel.isCollapsed && !isEditableNode(sel.anchorNode)) {
    const r = sel.getRangeAt(0);
    const start = index.normalize(r.startContainer, r.startOffset);
    const end = index.normalize(r.endContainer, r.endOffset);
    if (start && end) {
      const last = TextCursor.at(index, end);
      last.prev();
      const backward = sel.anchorNode === r.endContainer && sel.anchorOffset === r.endOffset && !(r.startContainer === r.endContainer && r.startOffset === r.endOffset);
      return backward ? { anchor: last.pos, cursor: start } : { anchor: start, cursor: last.pos };
    }
  }
  const m = currentMatch();
  if (m) {
    const start = index.normalize(m.startContainer, m.startOffset);
    const end = index.normalize(m.endContainer, m.endOffset);
    if (start && end) {
      const last = TextCursor.at(index, end);
      last.prev();
      return { anchor: start, cursor: last.pos };
    }
  }
  return null;
}

// ---------- the mode ----------

const MODE_LABEL: Record<VisualKind, string> = { caret: 'CARET', visual: 'VISUAL', line: 'VISUAL LINE' };
const MODE_HINT: Record<VisualKind, string> = {
  caret: 'move with h j k l w b e · v select · V lines · Esc exit',
  visual: 'y copy · o other end · s search web · Esc back',
  line: 'y copy · j k more lines · s search web · Esc back',
};

export class VisualMode implements Overlay {
  private kind: VisualKind;
  private anchor: Pos;
  private cursor: Pos;
  private index = new TextIndex();
  /** Screen x that j / k try to keep, like vim's curswant. */
  private goalX: number | null = null;
  private child: Overlay | null = null;
  private readonly caretEl = el('div', 'vcursor');
  private readonly keymap: Keymap;
  private readonly dispatcher: Dispatcher;
  private closed = false;
  private raf = 0;
  /** The page changed: rebuild the text index before the next motion. */
  private dirty = false;
  private readonly observer = new MutationObserver(() => (this.dirty = true));
  /** Endpoints in different shadow trees can't be one Selection: we paint them instead. */
  private painted = false;

  constructor(
    start: VisualStart,
    kind: VisualKind,
    private readonly searchUrl: string,
    private readonly onClose: () => void,
  ) {
    this.kind = kind;
    this.anchor = start.anchor;
    this.cursor = start.cursor;
    this.keymap = this.buildKeymap();
    this.dispatcher = new Dispatcher(this.keymap, {
      onPending: (pending, count, node) => {
        setShowcmd(count + pending.join(''));
        scheduleWhichKey(pending, node);
      },
      onError: (err) => console.warn('[browsevim]', err),
    });
  }

  open(): void {
    refreshTheme();
    uiRoot().append(this.caretEl);
    bringToFront();
    window.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
    window.addEventListener('resize', this.onScroll, { passive: true });
    window.addEventListener('mousedown', this.onMouse, true);
    this.observer.observe(document, { subtree: true, childList: true, characterData: true });
    this.update(true);
  }

  // ---- keymap ----

  private buildKeymap(): Keymap {
    const k = new Keymap();
    const c = (id: string, desc: string, group: Group, run: (n: number) => unknown): Command => ({ id, desc, group, run });
    const move = (fn: (c: TextCursor) => void, keepGoal = false) => (n: number) => this.moveBy(fn, n, keepGoal);

    k.bind('h', c('v.left', 'Left', 'Motion', move(charBack)));
    k.bind('l', c('v.right', 'Right', 'Motion', move(charForward)));
    k.bind('j', c('v.down', 'Line down', 'Motion', (n) => this.lineMove('forward', n)));
    k.bind('k', c('v.up', 'Line up', 'Motion', (n) => this.lineMove('backward', n)));
    k.bind('w', c('v.word', 'Next word', 'Motion', move(wordForward)));
    k.bind('W', c('v.WORD', 'Next WORD (blank-separated)', 'Motion', move((x) => wordForward(x, true))));
    k.bind('e', c('v.end', 'End of word', 'Motion', move(wordEnd)));
    k.bind('E', c('v.END', 'End of WORD', 'Motion', move((x) => wordEnd(x, true))));
    k.bind('b', c('v.back', 'Previous word', 'Motion', move(wordBack)));
    k.bind('B', c('v.BACK', 'Previous WORD', 'Motion', move((x) => wordBack(x, true))));
    k.bind('0', c('v.home', 'Start of line', 'Motion', () => this.lineEdge('backward')));
    k.bind('^', c('v.first', 'First word of line', 'Motion', () => this.lineEdge('backward', true)));
    k.bind('$', c('v.eol', 'End of line', 'Motion', () => this.lineEdge('forward')));
    k.bind('}', c('v.nextBlock', 'Next paragraph', 'Motion', move(blockForward)));
    k.bind('{', c('v.prevBlock', 'Previous paragraph', 'Motion', move(blockBack)));
    k.bind('gg', c('v.top', 'Start of page', 'Motion', () => this.docEdge(false)));
    k.bind('G', c('v.bottom', 'End of page', 'Motion', () => this.docEdge(true)));
    k.bind('n', c('v.next', 'Next search match', 'Motion', (n) => this.toMatch(1, n)));
    k.bind('N', c('v.prev', 'Previous search match', 'Motion', (n) => this.toMatch(-1, n)));
    k.bind('/', c('v.find', 'Search, then move there', 'Motion', () => this.find()));

    k.bind('v', c('v.toggle', 'Visual ↔ caret', 'Visual', () => this.setKind(this.kind === 'visual' ? 'caret' : 'visual')));
    k.bind('V', c('v.line', 'Visual line ↔ visual', 'Visual', () => this.setKind(this.kind === 'line' ? 'visual' : 'line')));
    k.bind('o', c('v.swap', 'Jump to the other end', 'Visual', () => this.swap()));
    k.bind('iw', c('v.iw', 'Select word', 'Visual', () => this.textObject('word')));
    k.bind('aw', c('v.aw', 'Select word and the blank after it', 'Visual', () => this.textObject('aword')));
    k.bind('ip', c('v.ip', 'Select paragraph', 'Visual', () => this.textObject('block')));
    k.bind('ap', c('v.ap', 'Select paragraph', 'Visual', () => this.textObject('block')));
    k.bind('y', c('v.yank', 'Copy selection and exit', 'Visual', () => this.yank()));
    k.bind('s', c('v.search', 'Search the web for it', 'Visual', () => this.searchWeb()));
    k.bind('?', c('v.help', 'Show these keys', 'Visual', () => this.help()));
    k.label('g', 'go to').label('i', 'inner').label('a', 'around');
    return k;
  }

  handleKey(e: KeyboardEvent, key: string): KeyResult {
    if (this.child) return this.child.handleKey(e, key);
    if (key === '<Esc>') {
      if (this.dispatcher.busy) this.dispatcher.reset();
      else if (this.kind === 'caret') this.close(true);
      else this.setKind('caret');
      return 'consume';
    }
    if (this.dirty) {
      this.index = new TextIndex();
      this.dirty = false;
    }
    if (this.dispatcher.feed(key, toAltKey(e))) return 'consume';
    // Unbound shortcuts with modifiers keep their browser meaning (Ctrl+C copies the selection).
    return /^<[CMA]-/.test(key) ? 'type' : 'consume';
  }

  // ---- motions ----

  private moveBy(fn: (c: TextCursor) => void, n: number, keepGoal = false): void {
    const c = TextCursor.at(this.index, this.cursor);
    for (let i = 0; i < n; i++) fn(c);
    this.cursor = c.pos;
    if (!keepGoal) this.goalX = null;
    this.update(true);
  }

  private selection(): Selection {
    return getSelection()!;
  }

  /** Runs Selection.modify from the cursor and returns where it lands. */
  private modify(dir: 'forward' | 'backward', unit: 'line' | 'lineboundary', from = this.cursor, times = 1): Pos | null {
    const sel = this.selection();
    sel.collapse(from.node, from.offset);
    for (let i = 0; i < times; i++) sel.modify('move', dir, unit);
    return sel.focusNode ? this.index.normalize(sel.focusNode, sel.focusOffset) : null;
  }

  private lineMove(dir: 'forward' | 'backward', n: number): void {
    const before = charRect(this.cursor);
    if (this.goalX === null && before) this.goalX = before.left + 1;
    const p = this.modify(dir, 'line', this.cursor, n);
    if (!p) return;
    ensureVisible(p);
    // Keep the column: probe the target line at the remembered x.
    const r = charRect(p);
    if (r && this.goalX !== null) {
      const hit = caretFromPoint(Math.max(1, this.goalX), r.top + r.height / 2);
      const q = hit && this.index.normalize(hit.node, hit.offset);
      const qr = q && charRect(q);
      if (q && qr && Math.abs(qr.top - r.top) < r.height / 2) {
        this.cursor = this.notAtEnd(q);
        this.update(true);
        return;
      }
    }
    this.cursor = this.notAtEnd(p);
    this.update(true);
  }

  /** A line end is after the last character; the vim cursor sits on it. */
  private notAtEnd(p: Pos): Pos {
    const probe = TextCursor.at(this.index, p);
    const ch = probe.next();
    if (ch !== null && !probe.crossedBlock) return p;
    const c = TextCursor.at(this.index, p);
    const back = c.clone();
    if (back.prev() !== null && !back.crossedBlock) c.prev();
    return c.pos;
  }

  private lineEdge(dir: 'forward' | 'backward', firstWord = false): void {
    const p = this.modify(dir, 'lineboundary');
    if (!p) return;
    const c = TextCursor.at(this.index, p);
    if (dir === 'forward') {
      // After the last character of the line (maybe before a wrapping blank): step onto it.
      const probe = c.clone();
      const ch = probe.prev();
      if (ch !== null && !probe.crossedBlock) {
        c.prev();
        if (/\s/.test(ch) && c.peekPrev() !== null) c.prev();
      }
    } else if (firstWord) c.forwardWhile((x) => /\s/.test(x) && x !== '\n');
    this.cursor = c.pos;
    this.goalX = dir === 'forward' ? window.innerWidth - 2 : null;
    this.update(true);
  }

  private docEdge(end: boolean): void {
    const n = end ? this.index.last() : this.index.first();
    if (!n) return;
    const c = new TextCursor(this.index, n, end ? n.length : 0);
    if (end) c.prev();
    else c.forwardWhile((x) => /\s/.test(x));
    this.cursor = c.pos;
    this.goalX = null;
    this.update(true);
  }

  /** n / N: the next match after (or before) the cursor, wrapping around. */
  private toMatch(dir: 1 | -1, count: number): void {
    const ranges = findRanges();
    if (!ranges.length) {
      toast('No search — press / first');
      return;
    }
    for (let i = 0; i < count; i++) {
      const at = this.cursor;
      const starts = ranges.map((r) => this.index.normalize(r.startContainer, r.startOffset));
      let pick = -1;
      if (dir > 0) pick = starts.findIndex((s) => s && this.index.compare(s, at) > 0);
      else for (let j = starts.length - 1; j >= 0; j--) if (starts[j] && this.index.compare(starts[j]!, at) < 0) { pick = j; break; }
      if (pick < 0) pick = dir > 0 ? 0 : ranges.length - 1;
      this.landOn(ranges[pick]!, dir);
    }
    this.update(true);
  }

  /** Puts the cursor on a match: its start, or its end when extending a selection forward. */
  private landOn(r: Range, dir: 1 | -1): void {
    const start = this.index.normalize(r.startContainer, r.startOffset);
    if (!start) return;
    if (this.kind !== 'caret' && dir > 0 && this.index.compare(start, this.anchor) >= 0) {
      const end = this.index.normalize(r.endContainer, r.endOffset);
      if (end) {
        const c = TextCursor.at(this.index, end);
        c.prev();
        this.cursor = c.pos;
        return;
      }
    }
    this.cursor = start;
  }

  private find(): void {
    const f: FindOverlay = new FindOverlay(
      () => {
        if (this.child === f) this.child = null;
        this.update(false);
      },
      (match) => {
        this.index = new TextIndex();
        if (match) this.landOn(match, 1);
        this.goalX = null;
      },
    );
    this.child = f;
    f.open();
  }

  private help(): void {
    const h: HelpOverlay = new HelpOverlay(
      this.keymap,
      () => {
        if (this.child === h) this.child = null;
      },
      `${MODE_LABEL[this.kind].toLowerCase()} mode`,
      'Counts work: 3w, 5j. Esc leaves visual for caret, and caret for normal.',
    );
    this.child = h;
    h.open();
  }

  // ---- selection ops ----

  private setKind(kind: VisualKind): void {
    if (this.kind === 'caret' && kind !== 'caret') this.anchor = this.cursor;
    this.kind = kind;
    this.update(false);
  }

  private swap(): void {
    if (this.kind === 'caret') return;
    [this.anchor, this.cursor] = [this.cursor, this.anchor];
    this.goalX = null;
    this.update(true);
  }

  private textObject(what: 'word' | 'aword' | 'block'): void {
    const c = TextCursor.at(this.index, this.cursor);
    let start: TextCursor;
    let end: TextCursor;
    if (what === 'block') {
      start = c.clone();
      blockStart(start);
      end = c.clone();
      blockEnd(end);
    } else {
      [start, end] = wordBounds(c);
      if (what === 'aword') end.forwardWhile((x) => /\s/.test(x) && x !== '\n');
      end.prev();
    }
    this.anchor = start.pos;
    this.cursor = end.pos;
    this.kind = 'visual';
    this.goalX = null;
    this.update(true);
  }

  private selectedText(): string {
    if (!this.painted) return this.selection().toString();
    const [lo, hi] = this.bounds();
    return textBetween(this.index, lo, hi);
  }

  /** The selected span as [start, end) text positions (visual mode, not lines). */
  private bounds(): [Pos, Pos] {
    return this.index.compare(this.cursor, this.anchor) >= 0
      ? [this.anchor, afterChar(this.index, this.cursor)]
      : [this.cursor, afterChar(this.index, this.anchor)];
  }

  /** Paints [lo, hi) with a CSS highlight, one Range per shadow tree it passes through. */
  private paint(lo: Pos, hi: Pos): void {
    const list = this.index.list();
    const from = this.index.indexOf(lo.node);
    const to = this.index.indexOf(hi.node);
    const ranges: Range[] = [];
    let r: Range | null = null;
    let root: Node | null = null;
    for (let i = from; i <= to && i >= 0; i++) {
      const n = list[i]!;
      const start = i === from ? lo.offset : 0;
      const end = i === to ? hi.offset : n.length;
      const nr = n.getRootNode();
      if (!r || nr !== root) {
        r = document.createRange();
        r.setStart(n, start);
        ranges.push(r);
        root = nr;
        if (nr instanceof ShadowRoot) styleHighlights(nr);
      }
      r.setEnd(n, end);
    }
    styleHighlights(document);
    CSS.highlights.set('browsevim-visual', new Highlight(...ranges));
  }

  private unpaint(): void {
    if (!this.painted) return;
    this.painted = false;
    if (typeof CSS !== 'undefined' && 'highlights' in CSS) CSS.highlights.delete('browsevim-visual');
  }

  private yank(): void {
    if (this.kind === 'caret') {
      toast('Nothing selected — press v, then move');
      return;
    }
    const text = this.selectedText();
    const sel = this.selection();
    if (sel.rangeCount) flashRect(sel.getRangeAt(0).getBoundingClientRect());
    void copyText(text).then((ok) => toast(ok ? `Copied ${text.length} character${text.length === 1 ? '' : 's'}` : 'Copy failed'));
    this.close(true);
  }

  private searchWeb(): void {
    const text = (this.kind === 'caret' ? this.wordAtCursor() : this.selectedText()).replace(/\s+/g, ' ').trim();
    if (!text) return;
    void send({ type: 'open', url: this.searchUrl.replace('%s', encodeURIComponent(text.slice(0, 400))), where: 'newtab' });
    this.close(true);
  }

  private wordAtCursor(): string {
    const [s, e] = wordBounds(TextCursor.at(this.index, this.cursor));
    const r = document.createRange();
    r.setStart(s.node, s.offset);
    r.setEnd(e.node, e.offset);
    return r.toString();
  }

  // ---- rendering ----

  /** Applies anchor/cursor to the real selection and redraws the cursor. */
  private update(reveal: boolean): void {
    if (this.closed) return;
    if (reveal) ensureVisible(this.cursor);
    const sel = this.selection();
    this.unpaint();
    if (this.kind === 'caret') {
      sel.collapse(this.cursor.node, this.cursor.offset);
    } else if (this.kind === 'visual') {
      const forward = this.index.compare(this.cursor, this.anchor) >= 0;
      const [lo, hi] = this.bounds();
      if (lo.node.getRootNode() === hi.node.getRootNode()) {
        if (forward) sel.setBaseAndExtent(lo.node, lo.offset, hi.node, hi.offset);
        else sel.setBaseAndExtent(hi.node, hi.offset, lo.node, lo.offset);
      } else {
        sel.collapse(this.cursor.node, this.cursor.offset);
        this.paint(lo, hi);
        this.painted = true;
      }
    } else {
      const forward = this.index.compare(this.cursor, this.anchor) >= 0;
      const lo = forward ? this.anchor : this.cursor;
      const hi = forward ? this.cursor : this.anchor;
      const a = this.modify('backward', 'lineboundary', lo) ?? lo;
      const b = this.modify('forward', 'lineboundary', hi) ?? hi;
      if (forward) sel.setBaseAndExtent(a.node, a.offset, b.node, b.offset);
      else sel.setBaseAndExtent(b.node, b.offset, a.node, a.offset);
    }
    this.drawCursor();
    setStatus(statusParts(MODE_LABEL[this.kind], el('span', 'muted', MODE_HINT[this.kind])));
  }

  private drawCursor(): void {
    const r = charRect(this.cursor);
    const s = this.caretEl.style;
    if (!r) {
      this.caretEl.hidden = true;
      return;
    }
    this.caretEl.hidden = false;
    this.caretEl.className = `vcursor ${this.kind}${r.width < 2 ? ' bar' : ''}`;
    s.left = `${r.left}px`;
    s.top = `${r.top}px`;
    s.width = `${Math.max(2, r.width)}px`;
    s.height = `${r.height}px`;
    // Restart the blink after each move so the cursor is visible right away.
    this.caretEl.getAnimations().forEach((a) => (a.currentTime = 0));
  }

  private readonly onScroll = (): void => {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => this.drawCursor());
  };

  /** A click on the page hands control back to the mouse. */
  private readonly onMouse = (e: MouseEvent): void => {
    if (e.composedPath().some((n) => n instanceof Element && n.localName === 'browsevim-ui')) return;
    this.close(false);
  };

  close(clearSelection = true): void {
    if (this.closed) return;
    this.child?.close();
    this.closed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('scroll', this.onScroll, { capture: true });
    window.removeEventListener('resize', this.onScroll);
    window.removeEventListener('mousedown', this.onMouse, true);
    this.observer.disconnect();
    this.unpaint();
    this.dispatcher.reset();
    hideWhichKey();
    setShowcmd('');
    this.caretEl.remove();
    setStatus(null);
    if (clearSelection) this.selection().removeAllRanges();
    this.onClose();
  }
}
