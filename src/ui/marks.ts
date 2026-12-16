// Vim marks.
//
//   m a   remember this spot (a–z: this page; A–Z: anywhere, reopens the page if needed)
//   ` a   go back to it ('a works too, which is the key a Ukrainian layout types there)
//   ``    back to where you were before the last jump (gg, G, search, a mark)
//
// A mark remembers the scroll position of the container you were scrolling (Gmail- or
// Slack-style inner panes included), found again by its CSS path.

import { browser } from 'wxt/browser';
import { send, type MarkData } from '../core/messages';
import { animateTo, findScroller } from '../core/scroll';
import { el } from './host';
import type { KeyResult, Overlay } from './overlay';
import { setStatus, statusParts, toast } from './status';

/** `path`: CSS path of an inner scroller; empty for the page itself. */
export type Mark = MarkData;

const LOCAL = 'marks';
const GLOBAL = 'globalMarks';
const MAX_PAGES = 300;

const pageKey = (url = location.href) => url.replace(/#.*$/, '');

function cssPath(e: Element): string {
  const parts: string[] = [];
  for (let n: Element | null = e; n && n !== document.documentElement; n = n.parentElement) {
    if (n.id && !/\d{3,}/.test(n.id)) {
      parts.unshift(`#${CSS.escape(n.id)}`);
      break;
    }
    const parent: Element | null = n.parentElement;
    const idx = parent ? [...parent.children].indexOf(n) + 1 : 1;
    parts.unshift(`${n.localName}:nth-child(${idx})`);
  }
  return parts.join(' > ');
}

function scroller(path: string): Element | null {
  if (!path) return document.scrollingElement;
  try {
    return document.querySelector(path) ?? document.scrollingElement;
  } catch {
    return document.scrollingElement;
  }
}

export function currentSpot(): Mark {
  const s = findScroller('y') ?? document.scrollingElement!;
  const page = s === document.scrollingElement;
  return { x: s.scrollLeft, y: s.scrollTop, path: page ? '' : cssPath(s), url: pageKey() };
}

export function goToSpot(m: Mark): void {
  const s = scroller(m.path);
  if (s) animateTo(s, m.x, m.y);
}

// ---------- the jump list (just one entry, like vim's ``) ----------

let previous: Mark | null = null;

/** Call before any jump so `` can come back. */
export function rememberSpot(): void {
  previous = currentSpot();
}

function jumpBack(): void {
  if (!previous) {
    toast('No previous position yet');
    return;
  }
  const back = previous;
  previous = currentSpot();
  goToSpot(back);
}

// ---------- storage ----------

type LocalStore = Record<string, { at: number; marks: Record<string, Mark> }>;

async function readLocal(): Promise<LocalStore> {
  return ((await browser.storage.local.get(LOCAL))[LOCAL] as LocalStore | undefined) ?? {};
}

async function readGlobal(): Promise<Record<string, Mark>> {
  return ((await browser.storage.local.get(GLOBAL))[GLOBAL] as Record<string, Mark> | undefined) ?? {};
}

async function setMark(letter: string): Promise<void> {
  const spot = currentSpot();
  if (letter >= 'A' && letter <= 'Z') {
    const all = await readGlobal();
    all[letter] = spot;
    await browser.storage.local.set({ [GLOBAL]: all });
  } else {
    const all = await readLocal();
    const key = pageKey();
    const entry = (all[key] ??= { at: 0, marks: {} });
    entry.at = Date.now();
    entry.marks[letter] = spot;
    // Forget the least recently used pages.
    const keys = Object.keys(all);
    if (keys.length > MAX_PAGES) {
      keys.sort((a, b) => all[a]!.at - all[b]!.at).slice(0, keys.length - MAX_PAGES).forEach((k) => delete all[k]);
    }
    await browser.storage.local.set({ [LOCAL]: all });
  }
  toast(`Mark ${letter} set`);
}

async function jumpTo(letter: string): Promise<void> {
  if (letter >= 'A' && letter <= 'Z') {
    const m = (await readGlobal())[letter];
    if (!m) return toast(`No mark ${letter}`);
    if (m.url === pageKey()) {
      rememberSpot();
      goToSpot(m);
    } else await send({ type: 'mark:jump', mark: m });
    return;
  }
  const m = (await readLocal())[pageKey()]?.marks[letter];
  if (!m) return toast(`No mark ${letter} on this page`);
  rememberSpot();
  goToSpot(m);
}

async function markList(): Promise<string> {
  const [local, global] = await Promise.all([readLocal(), readGlobal()]);
  const here = Object.keys(local[pageKey()]?.marks ?? {}).sort();
  const anywhere = Object.keys(global).sort();
  return [...here, ...anywhere].join(' ');
}

// ---------- the prompt after m / ` ----------

export class MarkPrompt implements Overlay {
  private closed = false;

  constructor(
    private readonly mode: 'set' | 'jump',
    private readonly onClose: () => void,
  ) {}

  open(): void {
    const hint = this.mode === 'set' ? 'a–z this page · A–Z any page' : 'letter · ` back to the previous spot';
    setStatus(statusParts(this.mode === 'set' ? 'MARK' : 'JUMP', el('span', 'muted', hint)));
    if (this.mode === 'jump') {
      void markList().then((list) => {
        if (!this.closed && list) setStatus(statusParts('JUMP', el('span', 'query', list), el('span', 'muted', hint)));
      });
    }
  }

  handleKey(_e: KeyboardEvent, key: string): KeyResult {
    if (/^<[CMA]-/.test(key)) return 'type';
    this.close();
    if (key === '<Esc>') return 'consume';
    if (this.mode === 'jump' && (key === '`' || key === "'")) jumpBack();
    else if (/^[a-zA-Z]$/.test(key)) void (this.mode === 'set' ? setMark(key) : jumpTo(key));
    else toast('Marks are letters a–z and A–Z');
    return 'consume';
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    setStatus(null);
    this.onClose();
  }
}
