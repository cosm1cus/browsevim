// Moving through the page's text like a vim cursor.
//
// A position is a point between characters of a visible text node. The cursor walks the
// document's text nodes in order; where two nodes sit in different blocks (paragraphs, list
// items, buttons…) it reports a virtual "\n", so words never run across block edges.
// Word motions are done here, by character class, so they behave the same on every OS
// (Selection.modify's "word" differs between Windows, macOS and Linux). Line motions need
// layout and live in the visual-mode UI.

export interface Pos {
  node: Text;
  offset: number;
}

import { flatParent, flatTextNodes, isRendered } from './dom';

const SKIP = new Set(['script', 'style', 'noscript', 'template', 'textarea', 'select', 'option', 'browsevim-ui', 'head', 'title', 'input']);

/**
 * The page's visible text nodes in rendering order (through shadow DOM and slots), with the
 * style lookups motions need. Build one per burst of motions; it doesn't track DOM changes.
 */
export class TextIndex {
  private readonly blocks = new Map<Element, Element>();
  private readonly visible = new Map<Element, boolean>();
  private nodes: Text[] | null = null;
  private readonly order = new Map<Text, number>();
  private readonly parents = new Map<Node, Element>();
  readonly root: Node;

  constructor(root?: Node) {
    this.root = root ?? document.body ?? document.documentElement;
  }

  /** The element a node is rendered inside (slots included, even in closed shadow roots). */
  parentOf(n: Node): Element | null {
    this.list();
    return this.parents.get(n) ?? flatParent(n);
  }

  accepts(n: Node): n is Text {
    if (n.nodeType !== Node.TEXT_NODE || !(n as Text).data.trim()) return false;
    const p = this.parents.get(n) ?? flatParent(n);
    if (!p || SKIP.has(p.localName)) return false;
    let v = this.visible.get(p);
    if (v === undefined) {
      v = isRendered(p, (n) => this.parents.get(n) ?? flatParent(n));
      this.visible.set(p, v);
    }
    return v;
  }

  /** All visible text nodes, in order. */
  list(): Text[] {
    if (!this.nodes) {
      this.nodes = flatTextNodes(this.root, (el) => SKIP.has(el.localName), this.parents).filter((n) => this.accepts(n));
      this.nodes.forEach((n, i) => this.order.set(n, i));
    }
    return this.nodes;
  }

  indexOf(t: Node): number {
    this.list();
    return this.order.get(t as Text) ?? -1;
  }

  next(n: Node): Text | null {
    const i = this.indexOf(n);
    if (i >= 0) return this.list()[i + 1] ?? null;
    return this.list().find((t) => follows(n, t)) ?? null;
  }

  prev(n: Node): Text | null {
    const i = this.indexOf(n);
    if (i >= 0) return this.list()[i - 1] ?? null;
    const l = this.list();
    for (let j = l.length - 1; j >= 0; j--) if (follows(l[j]!, n)) return l[j]!;
    return null;
  }

  first(): Text | null {
    return this.list()[0] ?? null;
  }

  last(): Text | null {
    return this.list().at(-1) ?? null;
  }

  /** Nearest ancestor that isn't laid out inline: the paragraph, list item, button… */
  blockOf(t: Text): Element {
    const p = this.parentOf(t)!;
    let b = this.blocks.get(p);
    if (b) return b;
    let e: Element = p;
    for (let up = this.parentOf(e); up && /^(inline|contents)$/.test(getComputedStyle(e).display); up = this.parentOf(e)) e = up;
    this.blocks.set(p, e);
    return e;
  }

  /** Document order of two positions (by rendering order, so it works across shadow roots). */
  compare(a: Pos, b: Pos): number {
    if (a.node === b.node) return Math.sign(a.offset - b.offset);
    return Math.sign(this.indexOf(a.node) - this.indexOf(b.node));
  }

  /** The first visible text position at or after a DOM point (which may be an element). */
  normalize(node: Node, offset: number): Pos | null {
    if (node.nodeType === Node.TEXT_NODE && this.indexOf(node) >= 0) {
      return { node: node as Text, offset: Math.min(offset, (node as Text).length) };
    }
    let start: Node = node;
    if (node.nodeType !== Node.TEXT_NODE && node.childNodes[offset]) start = node.childNodes[offset]!;
    else if (node.nodeType !== Node.TEXT_NODE && offset > 0 && node.childNodes.length) {
      // After the last child: the first text after this element.
      let last: Node = node;
      while (last.lastChild) last = last.lastChild;
      const t = this.next(last);
      return t ? { node: t, offset: 0 } : null;
    }
    let n: Node = start;
    while (n.firstChild) n = n.firstChild;
    if (this.indexOf(n) >= 0) return { node: n as Text, offset: 0 };
    const t = this.next(n);
    if (t) return { node: t, offset: 0 };
    const p = this.prev(n);
    return p ? { node: p, offset: p.length } : null;
  }
}

/** True if `b` comes after `a` in document order (same tree only). */
function follows(a: Node, b: Node): boolean {
  return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) && !(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_DISCONNECTED);
}

/** A movable position. `next`/`prev` return the character stepped over, or null at the ends. */
export class TextCursor {
  /** True if the last step crossed a block edge (the virtual "\n"). */
  crossedBlock = false;

  constructor(
    readonly index: TextIndex,
    public node: Text,
    public offset: number,
  ) {}

  static at(index: TextIndex, p: Pos): TextCursor {
    return new TextCursor(index, p.node, p.offset);
  }

  get pos(): Pos {
    return { node: this.node, offset: this.offset };
  }

  clone(): TextCursor {
    return new TextCursor(this.index, this.node, this.offset);
  }

  next(): string | null {
    this.crossedBlock = false;
    for (;;) {
      if (this.offset < this.node.length) return this.node.data[this.offset++]!;
      const n = this.index.next(this.node);
      if (!n) return null;
      const sep = this.index.blockOf(this.node) !== this.index.blockOf(n);
      this.node = n;
      this.offset = 0;
      if (sep) {
        this.crossedBlock = true;
        return '\n';
      }
    }
  }

  prev(): string | null {
    this.crossedBlock = false;
    for (;;) {
      if (this.offset > 0) return this.node.data[--this.offset]!;
      const p = this.index.prev(this.node);
      if (!p) return null;
      const sep = this.index.blockOf(this.node) !== this.index.blockOf(p);
      this.node = p;
      this.offset = p.length;
      if (sep) {
        this.crossedBlock = true;
        return '\n';
      }
    }
  }

  peekNext(): string | null {
    return this.clone().next();
  }

  peekPrev(): string | null {
    return this.clone().prev();
  }

  /** Moves while `test(nextChar)` holds; returns how many characters were passed. */
  forwardWhile(test: (c: string) => boolean): number {
    let n = 0;
    for (;;) {
      const c = this.peekNext();
      if (c === null || !test(c)) return n;
      this.next();
      n++;
    }
  }

  backwardWhile(test: (c: string) => boolean): number {
    let n = 0;
    for (;;) {
      const c = this.peekPrev();
      if (c === null || !test(c)) return n;
      this.prev();
      n++;
    }
  }
}

// ---------- character classes ----------

const WS = /\s/;
const WORD = /[\p{L}\p{N}\p{M}_]/u;

export function charClass(c: string): 0 | 1 | 2 {
  if (WS.test(c)) return 0;
  return WORD.test(c) ? 1 : 2;
}

const isWs = (c: string) => charClass(c) === 0;
const notWs = (c: string) => charClass(c) !== 0;

// ---------- motions ----------
// All take the vim cursor position: the point just before the character the cursor is on.

/** w: start of the next word. W (big): words are runs of non-blanks. */
export function wordForward(c: TextCursor, big = false): void {
  const first = c.peekNext();
  if (first === null) return;
  const cls = charClass(first);
  if (cls !== 0) c.forwardWhile(big ? notWs : (x) => charClass(x) === cls);
  c.forwardWhile(isWs);
}

/** e: last character of this or the next word. */
export function wordEnd(c: TextCursor, big = false): void {
  const save = c.clone();
  c.next();
  c.forwardWhile(isWs);
  const first = c.peekNext();
  if (first === null) {
    Object.assign(c, { node: save.node, offset: save.offset });
    return;
  }
  const cls = charClass(first);
  c.forwardWhile(big ? notWs : (x) => charClass(x) === cls);
  c.prev();
}

/** b: start of this or the previous word. */
export function wordBack(c: TextCursor, big = false): void {
  c.backwardWhile(isWs);
  const last = c.peekPrev();
  if (last === null) return;
  const cls = charClass(last);
  c.backwardWhile(big ? notWs : (x) => charClass(x) === cls);
}

/** l: one character right; a run of (collapsed) blanks counts as one. */
export function charForward(c: TextCursor): void {
  const save = c.clone();
  const ch = c.next();
  if (ch === null) return;
  if (isWs(ch)) c.forwardWhile(isWs);
  // Never rest on the very end of the text.
  if (c.peekNext() === null) Object.assign(c, { node: save.node, offset: save.offset });
}

/** h: one character left; a run of blanks counts as one. */
export function charBack(c: TextCursor): void {
  const ch = c.prev();
  if (ch !== null && isWs(ch)) c.backwardWhile(isWs);
}

/** }: start of the next block. */
export function blockForward(c: TextCursor): void {
  for (;;) {
    const ch = c.next();
    if (ch === null) return;
    if (c.crossedBlock) break;
  }
  c.forwardWhile(isWs);
}

/** {: start of this block, or of the previous one if already there. */
export function blockBack(c: TextCursor): void {
  c.backwardWhile(isWs);
  if (c.peekPrev() === '\n' && c.clone().prev() !== null) c.prev();
  blockStart(c);
}

/** Start of the block the cursor is in (first non-blank). */
export function blockStart(c: TextCursor): void {
  for (;;) {
    const probe = c.clone();
    const ch = probe.prev();
    if (ch === null || probe.crossedBlock) break;
    c.prev();
  }
  c.forwardWhile(isWs);
}

/** End of the block: the cursor on its last non-blank character. */
export function blockEnd(c: TextCursor): void {
  for (;;) {
    const probe = c.clone();
    const ch = probe.next();
    if (ch === null || probe.crossedBlock) break;
    c.next();
  }
  c.backwardWhile(isWs);
  if (c.peekPrev() !== null) c.prev();
}

/** Bounds of the word under the cursor (iw): [start, end) as cursors. */
export function wordBounds(c: TextCursor): [TextCursor, TextCursor] {
  const ch = c.peekNext();
  const cls = ch === null ? 0 : charClass(ch);
  const start = c.clone();
  start.backwardWhile((x) => x !== '\n' && charClass(x) === cls);
  const end = c.clone();
  end.forwardWhile((x) => x !== '\n' && charClass(x) === cls);
  return [start, end];
}

/** Text between two positions, blanks collapsed and block edges as line breaks. */
export function textBetween(index: TextIndex, from: Pos, to: Pos): string {
  const c = TextCursor.at(index, from);
  let out = '';
  while (index.compare(c.pos, to) < 0) {
    const ch = c.next();
    if (ch === null) break;
    out += ch;
  }
  return out
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n[\s]*/g, '\n')
    .trim();
}

/** The position just after the cursor's character, staying inside the node at a block edge. */
export function afterChar(index: TextIndex, p: Pos): Pos {
  if (p.offset < p.node.length) return { node: p.node, offset: p.offset + 1 };
  const c = TextCursor.at(index, p);
  const ch = c.next();
  if (ch === null || c.crossedBlock) return p;
  return c.pos;
}
