// Link hints with a hybrid filter.
//
//   • Type a label ("sa") to jump straight to an element.
//   • Search by text instead: start with "/" or a Shift+letter, or type any letter that
//     can't continue a label. Matches are renumbered 1–9; Enter picks the highlighted one.
//     (Lower-case label letters always mean labels, so a word starting with a label letter
//     never clicks something by accident.)
//
// Labels are home-row first, prefix-free and shortest for elements nearest the centre of
// the viewport (where your eyes are), not in DOM order.

import {
  composedContains, composedParent, deepActiveElement, deepElementFromPoint, isEditable, viewport, visibleRect, walkElements,
} from '../core/dom';
import { toAltKey } from '../core/keys';
import { makeLabels } from '../core/labels';
import { TextIndex, type Pos } from '../core/textnav';
import { send } from '../core/messages';
import { childFrames, fromChild, ownFrameId, toBox, toFrame, type Box } from './frames';
import { bringToFront, el, refreshTheme, uiRoot } from './host';
import type { KeyResult, Overlay } from './overlay';
import { flashRect, setStatus, statusParts, toast } from './status';

export type HintAction = 'open' | 'newtab' | 'copy' | 'caret' | 'multi' | 'hover' | 'split';

const ACTION_LABEL: Record<HintAction, string> = {
  open: 'OPEN',
  newtab: 'NEW TAB',
  copy: 'COPY LINK',
  caret: 'VISUAL',
  multi: 'MULTI',
  hover: 'HOVER',
  split: 'SPLIT VIEW',
};


const SELECTOR = [
  'a[href]', 'button', 'input:not([type=hidden])', 'select', 'textarea', 'summary', 'label[for]', 'video[controls]',
  'audio[controls]', '[contenteditable=""]', '[contenteditable="true"]', '[onclick]', '[jsaction*="click"]',
  '[tabindex]:not([tabindex="-1"])',
  ...['button', 'link', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'checkbox', 'radio', 'switch',
    'option', 'treeitem', 'combobox', 'textbox', 'searchbox', 'slider', 'gridcell'].map((r) => `[role="${r}"]`),
].join(',');

// Things that react to the mouse without being clickable.
const HOVER_SELECTOR = '[aria-haspopup], [onmouseover], [onmouseenter], [onpointerenter]';

const SKIP_TAGS = new Set(['script', 'style', 'head', 'meta', 'link', 'noscript', 'template', 'title', 'browsevim-ui', 'br', 'option']);
// Elements that are often made clickable with JS listeners only; detected via cursor: pointer.
const POINTER_TAGS = new Set(['div', 'span', 'li', 'img', 'svg', 'i', 'p', 'td', 'th', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'article', 'section', 'figure', 'picture', 'header', 'footer', 'nav', 'em', 'strong', 'b', 'small', 'code', 'dt', 'dd']);

interface Target {
  /** Local targets: the element. Targets inside an iframe have frame + index instead. */
  el?: Element;
  frame?: number;
  index?: number;
  /** The <iframe> (in this document) the target is inside. */
  frameEl?: HTMLElement;
  rect: DOMRect;
  text: string;
  label: string;
  priority: number;
  pill?: HTMLElement;
  /** caret hints: where the cursor goes. */
  pos?: Pos;
  /** multi hints: already opened. */
  done?: boolean;
}

// ---------- collection ----------

function textOf(e: Element): string {
  let s = '';
  if (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement) {
    s = [e.labels?.[0]?.innerText, (e as HTMLInputElement).placeholder, e.getAttribute('aria-label'), e.name, e instanceof HTMLInputElement && /button|submit|reset/.test(e.type) ? e.value : '']
      .filter(Boolean)
      .join(' ');
  } else {
    const aria = e.getAttribute('aria-label') ?? '';
    const inner = e instanceof HTMLElement ? e.innerText : (e.textContent ?? '');
    s = `${aria} ${inner.slice(0, 300)}`;
    if (!s.trim()) s = e.getAttribute('title') ?? e.querySelector('img[alt]')?.getAttribute('alt') ?? '';
  }
  return s.replace(/\s+/g, ' ').trim().slice(0, 140);
}

function isVisibleAt(e: Element, rect: DOMRect): boolean {
  const points: [number, number][] = [
    [rect.left + rect.width / 2, rect.top + rect.height / 2],
    [rect.left + Math.min(4, rect.width / 2), rect.top + Math.min(4, rect.height / 2)],
    [rect.right - Math.min(4, rect.width / 2), rect.bottom - Math.min(4, rect.height / 2)],
  ];
  for (const [x, y] of points) {
    const hit = deepElementFromPoint(x, y);
    if (!hit) continue;
    if (composedContains(e, hit)) return true;
    // A visually-hidden input styled through its <label>.
    if (hit instanceof HTMLLabelElement && hit.control === e) return true;
  }
  return false;
}

function collect(action?: HintAction): Target[] {
  const selector = action === 'hover' ? `${SELECTOR},${HOVER_SELECTOR}` : SELECTOR;
  const { w, h } = viewport();
  const pointer = new Map<Element, boolean>();
  const isPointer = (e: Element | null): boolean => {
    if (!e) return false;
    let v = pointer.get(e);
    if (v === undefined) {
      v = getComputedStyle(e).cursor === 'pointer';
      pointer.set(e, v);
    }
    return v;
  };

  const found: Target[] = [];
  for (const e of walkElements(document)) {
    const tag = e.localName;
    if (SKIP_TAGS.has(tag)) continue;

    let candidate = e.matches(selector);
    if (candidate && (e as HTMLButtonElement).disabled) continue;
    if (candidate && e instanceof HTMLLabelElement) {
      // Only useful when the control itself is invisible (custom checkboxes etc.).
      const c = e.control;
      if (!c || visibleRect(c)) continue;
    }
    if (!candidate && POINTER_TAGS.has(tag)) {
      const b = e.getBoundingClientRect();
      if (b.bottom < 0 || b.top > h || b.right < 0 || b.left > w || b.width < 4 || b.height < 4) continue;
      const parent = composedParent(e);
      candidate = isPointer(e) && !(parent instanceof Element && isPointer(parent));
    }
    if (!candidate) continue;

    const rect = visibleRect(e);
    if (!rect) continue;
    const style = getComputedStyle(e);
    if (style.visibility === 'hidden' || style.display === 'contents') continue;
    if (!isVisibleAt(e, rect)) continue;

    const cx = rect.left + Math.min(rect.width, 200) / 2;
    const cy = rect.top + rect.height / 2;
    found.push({ el: e, rect, text: '', label: '', priority: Math.abs(cx - w * 0.45) * 0.55 + Math.abs(cy - h * 0.42) });
  }

  // Drop wrappers that have a clickable descendant covering the same box: clicking the inner
  // element bubbles to the wrapper, the other way round does not.
  const byEl = new Map(found.map((t) => [t.el, t]));
  const dropped = new Set<Target>();
  const near = (a: DOMRect, b: DOMRect) =>
    Math.abs(a.left - b.left) <= 4 && Math.abs(a.top - b.top) <= 4 && Math.abs(a.width - b.width) <= 8 && Math.abs(a.height - b.height) <= 8;
  for (const t of found) {
    let n: Node | null = composedParent(t.el!);
    for (let depth = 0; n && depth < 6; depth++, n = composedParent(n)) {
      const outer = n instanceof Element ? byEl.get(n) : undefined;
      if (outer && near(outer.rect, t.rect)) dropped.add(outer);
    }
  }
  const targets = found.filter((t) => !dropped.has(t));
  for (const t of targets) t.text = textOf(t.el!).toLowerCase();
  return targets;
}

/** caret hints: one per visible block of text, placed on its first visible character. */
function collectTextBlocks(): Target[] {
  const { w, h } = viewport();
  const index = new TextIndex();
  const seen = new Set<Element>();
  const out: Target[] = [];
  const walker = document.createTreeWalker(index.root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (index.accepts(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const r = document.createRange();
  for (let n = walker.nextNode() as Text | null; n && out.length < 400; n = walker.nextNode() as Text | null) {
    const box = n.parentElement!.getBoundingClientRect();
    if (box.bottom < 0 || box.top > h || box.right < 0 || box.left > w) continue;
    const block = index.blockOf(n);
    if (seen.has(block)) continue;
    // First visible character of this node (a long paragraph may start above the viewport).
    let pos: Pos | null = null;
    let rect: DOMRect | null = null;
    for (let i = n.data.search(/\S/); i >= 0 && i < n.length; i++) {
      if (/\s/.test(n.data[i]!)) continue;
      r.setStart(n, i);
      r.setEnd(n, i + 1);
      const cr = r.getClientRects()[0];
      if (!cr || cr.bottom < 0) {
        if (cr && cr.bottom < -h) i += 40; // skip ahead through long off-screen text
        continue;
      }
      if (cr.top > h) break;
      pos = { node: n, offset: i };
      rect = cr;
      break;
    }
    if (!pos || !rect || rect.left < 0 || rect.left > w) continue;
    const hit = deepElementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (!hit || !(composedContains(block, hit) || composedContains(hit, n))) continue;
    seen.add(block);
    const text = (block instanceof HTMLElement ? block.innerText : block.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
    out.push({ el: block, rect, text: text.toLowerCase(), label: '', priority: Math.abs(rect.left - w * 0.3) * 0.3 + Math.abs(rect.top - h * 0.42), pos });
  }
  return out;
}

// ---------- activation ----------

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

function linkOf(e: Element): string | null {
  const a = e.closest('a[href]') as HTMLAnchorElement | null;
  // javascript: links are buttons in disguise: they can't open in a tab, so they get clicked.
  if (!a || a.protocol === 'javascript:') return null;
  return a.href;
}

export function activateElement(e: Element, opts: { newTab?: boolean } = {}): void {
  if (e instanceof HTMLSelectElement) {
    e.focus();
    try {
      e.showPicker();
    } catch {
      /* not allowed on this element */
    }
    return;
  }
  if (isEditable(e) && e instanceof HTMLElement) {
    e.focus();
    if (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement) {
      try {
        const len = e.value.length;
        e.setSelectionRange(len, len);
      } catch {
        /* type without selection support */
      }
    }
    return;
  }
  const r = e.getBoundingClientRect();
  const init = {
    bubbles: true, cancelable: true, composed: true, view: window, button: 0,
    clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
    ctrlKey: !!opts.newTab && !isMac(), metaKey: !!opts.newTab && isMac(),
  };
  e.dispatchEvent(new PointerEvent('pointerover', init));
  e.dispatchEvent(new MouseEvent('mouseover', init));
  e.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
  e.dispatchEvent(new MouseEvent('mousedown', { ...init, buttons: 1 }));
  if (e instanceof HTMLElement && e.tabIndex >= 0) e.focus({ preventScroll: true });
  e.dispatchEvent(new PointerEvent('pointerup', init));
  e.dispatchEvent(new MouseEvent('mouseup', init));
  e.dispatchEvent(new MouseEvent('click', init));
}

/** The element `gh` left the mouse "over". */
let hovered: Element | null = null;

const ancestors = (e: Element | null): Element[] => {
  const out: Element[] = [];
  for (let n: Node | null = e; n; n = composedParent(n)) if (n instanceof Element) out.push(n);
  return out;
};

/**
 * Sends the events a mouse moving from `from` to `to` would: out / leave on the old element,
 * over / enter / move on the new one. Enter and leave don't bubble, so every ancestor that is
 * entered or left gets its own.
 */
function moveMouse(from: Element | null, to: Element | null): void {
  const at = to ?? from;
  if (!at) return;
  const r = at.getBoundingClientRect();
  const init = {
    composed: true, view: window,
    // Leaving everything: the pointer goes to the page's corner.
    clientX: to ? r.left + r.width / 2 : 0, clientY: to ? r.top + r.height / 2 : 0,
  };
  const fire = (e: Element, type: string, bubbles: boolean, relatedTarget: Element | null) => {
    const o = { ...init, bubbles, cancelable: bubbles, relatedTarget };
    e.dispatchEvent(new PointerEvent(`pointer${type}`, { ...o, pointerType: 'mouse', isPrimary: true }));
    e.dispatchEvent(new MouseEvent(`mouse${type}`, o));
  };
  const was = ancestors(from);
  const now = ancestors(to);
  if (from) {
    fire(from, 'out', true, to);
    for (const e of was) if (!now.includes(e)) fire(e, 'leave', false, to);
  }
  if (to) {
    fire(to, 'over', true, from);
    for (const e of [...now].reverse()) if (!was.includes(e)) fire(e, 'enter', false, from);
    fire(to, 'move', true, null);
  }
}

/** The real mouse is back in charge. */
function onRealMouse(e: MouseEvent): void {
  if (!e.isTrusted) return;
  hovered = null;
  window.removeEventListener('mousemove', onRealMouse, true);
}

function hoverElement(e: Element): void {
  window.addEventListener('mousemove', onRealMouse, true);
  moveMouse(hovered?.isConnected ? hovered : null, e);
  hovered = e;
  // Menus that open in CSS usually open on focus too, which is all a script can do for them.
  if (e instanceof HTMLElement && e.tabIndex >= 0 && !isEditable(e)) e.focus({ preventScroll: true });
}

/** Ends a `gh` hover. False when there was none. */
export function unhover(): boolean {
  const e = hovered;
  hovered = null;
  if (!e?.isConnected) return false;
  moveMouse(e, null);
  if (deepActiveElement() === e) (e as HTMLElement).blur();
  return true;
}

/** What an action did, for the frame that shows the hints. */
interface ActionResult {
  /** multi: a link was opened in the background. */
  opened?: boolean;
  /** copy: the text to put on the clipboard (copied by the frame that has focus). */
  copy?: string;
  /** Something to tell the user. */
  note?: string;
}

function performAction(action: HintAction, target: Element): ActionResult {
  switch (action) {
    case 'open':
      activateElement(target);
      return {};
    case 'newtab': {
      const href = linkOf(target);
      if (href) send({ type: 'open', url: href, where: 'background' });
      else activateElement(target, { newTab: true });
      return {};
    }
    case 'split': {
      const href = linkOf(target);
      if (!href) return { note: 'Not a link: nothing to open in split view' };
      send<string | undefined>({ type: 'open', url: href, where: 'split' }).then((note) => note && toast(note, 2200));
      return {};
    }
    case 'hover':
      hoverElement(target);
      return {};
    case 'copy':
      return { copy: linkOf(target) ?? textOf(target) };
    case 'multi': {
      const href = linkOf(target);
      if (href) {
        send({ type: 'open', url: href, where: 'background' });
        return { opened: true };
      }
      activateElement(target);
      return { opened: false };
    }
    default:
      return {};
  }
}

// ---------- iframes ----------

interface RemoteTarget {
  frame: number;
  index: number;
  box: Box;
  text: string;
}

/** Targets found in this frame for a parent frame's hints, by index. */
let frameTargets: Element[] = [];

/** Targets inside the visible child frames (and theirs), in this frame's viewport. */
async function collectFromFrames(action: HintAction): Promise<(RemoteTarget & { frameEl: HTMLElement })[]> {
  const frames = await childFrames();
  const lists = await Promise.all(
    frames.map(async (f) => {
      const list = (await toFrame<RemoteTarget[]>(f.frameId, { type: 'hints:collect', action })) ?? [];
      const out: (RemoteTarget & { frameEl: HTMLElement })[] = [];
      for (const t of list) {
        const r = fromChild(t.box, f);
        if (r) out.push({ ...t, box: toBox(r), frameEl: f.el });
      }
      return out;
    }),
  );
  return lists.flat();
}

/** A parent frame asks what can be clicked here. */
export async function collectForParent(action: HintAction): Promise<RemoteTarget[]> {
  const local = collect(action);
  frameTargets = local.map((t) => t.el!);
  const me = await ownFrameId();
  const out: RemoteTarget[] = local.map((t, i) => ({ frame: me, index: i, box: toBox(t.rect), text: t.text }));
  for (const t of await collectFromFrames(action)) out.push({ frame: t.frame, index: t.index, box: t.box, text: t.text });
  return out;
}

/** A parent frame picked one of our targets. */
export function activateForParent(index: number, action: HintAction): ActionResult {
  const target = frameTargets[index];
  if (!target?.isConnected) return {};
  // Focus moves into this frame only through its <iframe>, which the parent focused.
  window.focus();
  return performAction(action, target);
}

/** Local targets plus those inside iframes, with priorities for this viewport. */
async function collectAll(action: HintAction): Promise<Target[]> {
  const targets = collect(action);
  const { w, h } = viewport();
  for (const t of await collectFromFrames(action)) {
    const rect = new DOMRect(t.box.x, t.box.y, t.box.w, t.box.h);
    const cx = rect.left + Math.min(rect.width, 200) / 2;
    const cy = rect.top + rect.height / 2;
    targets.push({
      frame: t.frame, index: t.index, frameEl: t.frameEl, rect, text: t.text, label: '',
      priority: Math.abs(cx - w * 0.45) * 0.55 + Math.abs(cy - h * 0.42),
    });
  }
  return targets;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for pages whose permissions policy blocks the async clipboard.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.documentElement.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

// ---------- overlay ----------

export class HintsOverlay implements Overlay {
  private targets: Target[] = [];
  private layer = el('div');
  private ring = el('div', 'ring');
  private typed = '';
  private textMode = false;
  private matches: Target[] = [];
  private sel = 0;
  private closed = false;
  private readonly onScroll = () => this.close();
  private opened = 0;
  /** Targets are still being collected (iframes answer asynchronously). */
  private loading = true;

  constructor(
    private readonly action: HintAction,
    private readonly alphabet: string,
    private readonly onClose: () => void,
    /** caret hints: receives the chosen text position. */
    private readonly onPick?: (pos: Pos) => void,
  ) {}

  /** Resolves to false (and shows a toast) when there is nothing to hint. */
  async open(): Promise<boolean> {
    this.targets = this.action === 'caret' ? collectTextBlocks() : await collectAll(this.action);
    this.loading = false;
    if (this.closed) return false;
    if (!this.targets.length) {
      toast(this.action === 'caret' ? 'No text in view' : 'Nothing clickable in view');
      return false;
    }
    const labels = makeLabels(this.targets.length, this.alphabet);
    [...this.targets].sort((a, b) => a.priority - b.priority).forEach((t, i) => (t.label = labels[i]!));

    refreshTheme();
    const root = uiRoot();
    bringToFront();
    this.place();
    this.ring.hidden = true;
    root.append(this.ring, this.layer);
    this.update();
    window.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
    window.addEventListener('resize', this.onScroll, { passive: true });
    return true;
  }

  private place(): void {
    const { w, h } = viewport();
    const placed: { l: number; t: number; r: number; b: number }[] = [];
    const ordered = [...this.targets].sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
    for (const t of ordered) {
      const pill = el('span', 'hint');
      const width = 10 + 7.4 * Math.max(t.label.length, 1);
      let left = Math.max(0, Math.min(w - width, t.rect.left - 3));
      let top = Math.max(0, Math.min(h - 17, t.rect.top - 3));
      if (this.action === 'caret') {
        // Keep the character the cursor will land on readable: label to its left, or above it.
        const mid = t.rect.top + (t.rect.height - 16) / 2;
        if (t.rect.left - width - 3 >= 0) {
          left = t.rect.left - width - 3;
          top = Math.max(0, Math.min(h - 17, mid));
        } else top = Math.max(0, t.rect.top - 17);
      }
      for (let guard = 0; guard < 4; guard++) {
        const hit = placed.find((p) => left < p.r && left + width > p.l && top < p.b && top + 16 > p.t);
        if (!hit) break;
        left = hit.r + 2;
      }
      placed.push({ l: left, t: top, r: left + width, b: top + 16 });
      pill.style.left = `${left}px`;
      pill.style.top = `${top}px`;
      t.pill = pill;
      this.layer.append(pill);
    }
  }

  private renderPill(t: Target, label: string, typedLen: number, selected: boolean): void {
    const pill = t.pill!;
    pill.hidden = false;
    pill.classList.toggle('sel', selected);
    pill.classList.toggle('done', !!t.done);
    pill.replaceChildren();
    if (typedLen) pill.append(el('span', 'typed', label.slice(0, typedLen)));
    pill.append(label.slice(typedLen));
  }

  private showRing(t: Target | undefined): void {
    if (!t) {
      this.ring.hidden = true;
      return;
    }
    const r = t.rect;
    Object.assign(this.ring.style, { left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
    this.ring.hidden = false;
  }

  private update(): void {
    if (!this.textMode) {
      const visible: Target[] = [];
      for (const t of this.targets) {
        const ok = t.label.startsWith(this.typed);
        if (ok) {
          this.renderPill(t, t.label, this.typed.length, false);
          visible.push(t);
        } else t.pill!.hidden = true;
      }
      this.showRing(visible.length === 1 ? visible[0] : undefined);
      const hint =
        this.action === 'caret' ? 'pick where the cursor goes · / or Shift to search text'
        : this.action === 'multi' ? `${this.opened ? `${this.opened} opened · ` : ''}links open in background tabs · Esc when done`
        : 'type a label · / or Shift to search text';
      setStatus(statusParts(ACTION_LABEL[this.action], el('span', 'muted', hint)));
      return;
    }

    const tokens = this.typed.split(' ').filter(Boolean);
    this.matches = this.targets.filter((t) => tokens.every((tok) => t.text.includes(tok)));
    const first = tokens[0] ?? '';
    const rank = (t: Target) => (t.text.startsWith(first) ? 0 : new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t.text) ? 1 : 2);
    this.matches.sort((a, b) => rank(a) - rank(b) || a.priority - b.priority);
    this.sel = Math.max(0, Math.min(this.sel, this.matches.length - 1));

    const matchSet = new Set(this.matches);
    for (const t of this.targets) if (!matchSet.has(t)) t.pill!.hidden = true;
    this.matches.forEach((t, i) => {
      if (i < 9) this.renderPill(t, String(i + 1), 0, i === this.sel);
      else t.pill!.hidden = true;
    });
    this.showRing(this.matches[this.sel]);

    const count = this.matches.length;
    setStatus(
      statusParts(
        ACTION_LABEL[this.action],
        el('span', this.typed ? 'query' : 'query muted', this.typed || 'search…'),
        el('span', 'muted', count ? `${count} match${count > 1 ? 'es' : ''} · ↵ open · 1–9 pick · Tab next` : 'no matches'),
      ),
    );
  }

  handleKey(e: KeyboardEvent, key: string): KeyResult {
    if (this.loading && key !== '<Esc>') return 'consume';
    switch (key) {
      case '<Esc>':
        this.close();
        return 'consume';
      case '<BS>':
        this.typed = this.typed.slice(0, -1);
        if (!this.typed) this.textMode = false;
        this.update();
        return 'consume';
      case '<CR>': {
        const t = this.textMode ? this.matches[this.sel] : this.targets.filter((x) => x.label.startsWith(this.typed))[0];
        if (t) this.activate(t);
        return 'consume';
      }
      case '<Tab>':
      case '<C-n>':
      case '<Down>':
        if (this.textMode && this.matches.length) this.sel = (this.sel + 1) % Math.min(9, this.matches.length);
        this.update();
        return 'consume';
      case '<S-Tab>':
      case '<C-p>':
      case '<Up>':
        if (this.textMode && this.matches.length) {
          const n = Math.min(9, this.matches.length);
          this.sel = (this.sel - 1 + n) % n;
        }
        this.update();
        return 'consume';
    }

    const ch = key === '<Space>' ? ' ' : key.length === 1 ? key : null;
    if (ch === null) return 'consume';

    if (this.textMode) {
      const picked = /^[1-9]$/.test(ch) ? this.matches[Number(ch) - 1] : undefined;
      if (picked) {
        this.activate(picked);
        return 'consume';
      }
      this.typed += ch.toLowerCase();
      this.update();
      return 'consume';
    }

    if ((ch === '/' || toAltKey(e) === '/') && !this.typed) {
      this.textMode = true;
      this.sel = 0;
      this.update();
      return 'consume';
    }
    const lower = ch.toLowerCase();
    const shifted = ch !== lower;
    if (!shifted && this.alphabet.includes(lower)) {
      const next = this.typed + lower;
      const exact = this.targets.find((t) => t.label === next);
      if (exact) {
        this.activate(exact);
        return 'consume';
      }
      if (this.targets.some((t) => t.label.startsWith(next))) {
        this.typed = next;
        this.update();
        return 'consume';
      }
    }
    if (ch === ' ' && !this.typed) return 'consume';
    // Not a label: switch to filtering by text, keeping what was typed so far.
    this.textMode = true;
    this.sel = 0;
    this.typed = (this.typed + lower).trimStart();
    this.update();
    return 'consume';
  }

  private activate(t: Target): void {
    if (this.action === 'multi') {
      this.activateMany(t);
      return;
    }
    this.close();
    if (this.action === 'caret') {
      if (t.pos) this.onPick?.(t.pos);
      return;
    }
    flashRect(t.rect);
    void this.perform(t).then((res) => {
      if (res.note) toast(res.note);
      const text = res.copy;
      if (text !== undefined) {
        copyText(text).then((ok) => toast(ok ? `Copied ${text.length > 60 ? text.slice(0, 57) + '…' : text}` : 'Copy failed'));
      }
    });
  }

  private async perform(t: Target): Promise<ActionResult> {
    if (t.el) return performAction(this.action, t.el);
    // Inside an iframe: give the frame focus (so a field can be focused there), then ask it.
    if (this.action === 'open' || this.action === 'hover') t.frameEl?.focus({ preventScroll: true });
    return (await toFrame<ActionResult>(t.frame!, { type: 'hints:activate', index: t.index!, action: this.action })) ?? {};
  }

  /** multi: links open in background tabs and the hints stay; anything else is clicked and re-hinted. */
  private activateMany(t: Target): void {
    flashRect(t.rect);
    this.typed = '';
    this.textMode = false;
    void this.perform(t).then((res) => {
      if (this.closed) return;
      if (res.opened) {
        t.done = true;
        this.opened++;
        this.update();
        return;
      }
      // The page may change after a click (menus, checkboxes): label it again.
      window.setTimeout(() => void this.relabel(), 120);
    });
  }

  private async relabel(): Promise<void> {
    {
      if (this.closed) return;
      const next = await collectAll(this.action);
      if (this.closed) return;
      this.layer.replaceChildren();
      this.targets = next;
      const labels = makeLabels(this.targets.length, this.alphabet);
      [...this.targets].sort((a, b) => a.priority - b.priority).forEach((x, i) => (x.label = labels[i]!));
      this.place();
      this.update();
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    window.removeEventListener('scroll', this.onScroll, { capture: true });
    window.removeEventListener('resize', this.onScroll);
    this.layer.remove();
    this.ring.remove();
    setStatus(null);
    this.onClose();
  }
}
