// One command palette for tabs, bookmarks, history, URLs, web search and commands.

import { deepActiveElement } from '../core/dom';
import { fuzzy } from '../core/fuzzy';
import { displaySeq } from '../core/keys';
import type { Binding } from '../core/keymap';
import { send, type OpenWhere, type PaletteItemData, type Request } from '../core/messages';
import { bringToFront, el, highlighted, refreshTheme, uiRoot } from './host';
import type { KeyResult, Overlay } from './overlay';
import { toast } from './status';

export type Scope = 'all' | 'tabs' | 'bookmarks' | 'history' | 'commands';
const SCOPES: Scope[] = ['all', 'tabs', 'bookmarks', 'history', 'commands'];
let searchEngine = 'https://www.google.com/search?q=%s';
export function setSearchEngine(url: string): void {
  searchEngine = url;
}
const MAX_ITEMS = 60;

interface Item {
  kind: PaletteItemData['kind'] | 'command' | 'search' | 'url';
  title: string;
  url: string;
  score: number;
  titlePos?: number[];
  urlPos?: number[];
  data?: PaletteItemData;
  binding?: Binding;
}

function looksLikeUrl(q: string): string | null {
  const s = q.trim();
  if (!s || /\s/.test(s)) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) || /^(about|chrome|edge|file|data):/i.test(s)) return s;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(s) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(s)) return `http://${s}`;
  if (/^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(s)) return `https://${s}`;
  return null;
}

function prettyUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
}

export class PaletteOverlay implements Overlay {
  private scope: Scope;
  private query = '';
  private base: PaletteItemData[] = [];
  private searched: PaletteItemData[] = [];
  private items: Item[] = [];
  private sel = 0;
  private searchSeq = 0;
  private searchTimer = 0;
  private prevFocus: Element | null = null;
  private box = el('div', 'palette panel');
  private scopeEl = el('span', 'p-scope');
  private input = el('input', 'p-input');
  private list = el('div', 'p-list');
  private closed = false;

  constructor(
    scope: Scope,
    private readonly where: OpenWhere,
    private readonly commands: Binding[],
    private readonly onClose: () => void,
    /**
     * 'popup': fills the extension popup (used where content scripts can't run).
     * 'newtab': the new tab page; always open, Esc clears the query.
     */
    private readonly variant: 'page' | 'popup' | 'newtab' = 'page',
  ) {
    this.scope = scope;
    if (variant !== 'page') this.box.classList.add(variant);
  }

  private scopes(): Scope[] {
    return this.commands.length ? SCOPES : SCOPES.filter((s) => s !== 'commands');
  }

  open(): void {
    this.prevFocus = deepActiveElement();
    refreshTheme();
    const root = uiRoot();
    bringToFront();

    this.input.type = 'text';
    this.input.spellcheck = false;
    this.input.autocomplete = 'off';
    this.input.setAttribute('aria-label', 'Search tabs, bookmarks, history and commands');
    this.input.addEventListener('input', () => this.onInput());

    const head = el('div', 'p-head');
    head.append(this.scopeEl, this.input);
    const foot = el('div', 'p-foot');
    const hint = (k: string, t: string) => {
      const s = el('span');
      s.append(el('kbd', undefined, k), t);
      return s;
    };
    foot.append(
      hint('↵', this.where === 'current' ? 'open' : this.where === 'split' ? 'open in split view' : 'open in new tab'),
      hint('⇧↵', this.where === 'current' ? 'new tab' : 'here'),
      hint('Tab', 'scope'),
      ...(this.commands.length ? [hint('>', 'commands')] : []),
      hint('Esc', this.variant === 'newtab' ? 'clear' : 'close'),
    );
    this.box.append(head, this.list, foot);
    this.list.addEventListener('mousedown', (e) => {
      const row = (e.target as Element).closest('.p-item');
      const idx = row ? Number(row.getAttribute('data-i')) : -1;
      if (idx >= 0) {
        e.preventDefault();
        this.sel = idx;
        this.choose(e.shiftKey);
      }
    });
    root.append(this.box);
    this.updateScope();
    this.input.focus({ preventScroll: true });
    this.render();

    send<PaletteItemData[]>({ type: 'palette:initial' }).then((data) => {
      if (this.closed) return;
      this.base = data ?? [];
      this.render();
    });
  }

  private updateScope(): void {
    const s = this.effectiveScope();
    this.scopeEl.textContent = s === 'all' ? 'go' : s;
    this.input.placeholder =
      s === 'commands' ? 'Run a command…' : s === 'tabs' ? 'Switch to tab…' : 'Search or type a URL…';
  }

  private effectiveScope(): Scope {
    return this.query.startsWith('>') && this.commands.length ? 'commands' : this.scope;
  }

  private textQuery(): string {
    return this.effectiveScope() === 'commands' && this.query.startsWith('>') ? this.query.slice(1).trim() : this.query.trim();
  }

  private onInput(): void {
    this.query = this.input.value;
    this.sel = 0;
    this.updateScope();
    this.render();
    clearTimeout(this.searchTimer);
    const q = this.textQuery();
    const scope = this.effectiveScope();
    if (q && (scope === 'all' || scope === 'history' || scope === 'bookmarks')) {
      const seq = ++this.searchSeq;
      this.searchTimer = window.setTimeout(() => {
        send<PaletteItemData[]>({ type: 'palette:search', query: q }).then((data) => {
          if (this.closed || seq !== this.searchSeq) return;
          this.searched = data ?? [];
          this.render();
        });
      }, 60);
    } else {
      this.searched = [];
    }
  }

  private compute(): Item[] {
    const scope = this.effectiveScope();
    const q = this.textQuery();

    if (scope === 'commands') {
      const out: Item[] = [];
      for (const b of this.commands) {
        const r = fuzzy(q, b.cmd.desc);
        if (r) out.push({ kind: 'command', title: b.cmd.desc, url: b.keys, score: r.score, titlePos: r.positions, binding: b });
      }
      return q ? out.sort((a, b) => b.score - a.score) : out;
    }

    const pool = new Map<string, PaletteItemData>();
    const add = (d: PaletteItemData) => {
      if (scope === 'tabs' && d.kind !== 'tab') return;
      if (scope === 'history' && d.kind !== 'history') return;
      if (scope === 'bookmarks' && d.kind !== 'bookmark') return;
      const key = d.kind === 'tab' ? `tab:${d.tabId}` : d.url;
      // Prefer open tabs, then bookmarks, over plain history for the same URL.
      if (d.kind === 'history' && pool.has(d.url)) return;
      pool.set(key, d);
    };
    for (const d of this.base) if (d.kind === 'tab') add(d);
    const openUrls = new Set(this.base.filter((d) => d.kind === 'tab').map((d) => d.url));
    for (const d of [...this.searched, ...this.base]) {
      if (d.kind === 'tab') continue;
      if (openUrls.has(d.url)) continue;
      add(d);
    }

    const out: Item[] = [];
    let i = 0;
    for (const d of pool.values()) {
      i++;
      if (!q) {
        // No query: open tabs by recency, then recent history.
        out.push({ kind: d.kind, title: d.title, url: d.url, data: d, score: -i });
        continue;
      }
      const r = fuzzy(q, `${d.title} ${d.url}`);
      if (!r) continue;
      const bonus = d.kind === 'tab' ? 25 : d.kind === 'bookmark' ? 15 : Math.log2(1 + (d.visits ?? 0)) * 3;
      out.push({
        kind: d.kind, title: d.title, url: d.url, data: d, score: r.score + bonus,
        titlePos: fuzzy(q, d.title)?.positions, urlPos: fuzzy(q, d.url)?.positions,
      });
    }
    out.sort((a, b) => b.score - a.score);
    if (scope === 'tabs' || !q) return out.slice(0, MAX_ITEMS);

    const result = out.slice(0, MAX_ITEMS);
    const url = looksLikeUrl(q);
    const search: Item = { kind: 'search', title: `Search “${q}” on ${new URL(searchEngine).hostname.replace(/^www\./, '')}`, url: '', score: 0 };
    const tokens = q.split(/\s+/).length;
    const strong = result[0] && result[0].score >= 125 * tokens;
    if (url) result.unshift({ kind: 'url', title: `Open ${prettyUrl(url)}`, url, score: 0 });
    result.splice(url || strong ? 1 : 0, 0, search);
    return result;
  }

  private render(): void {
    this.items = this.compute();
    this.sel = Math.max(0, Math.min(this.sel, this.items.length - 1));
    const rows: HTMLElement[] = [];
    this.items.forEach((it, i) => {
      const row = el('div', `p-item${i === this.sel ? ' sel' : ''}`);
      row.setAttribute('data-i', String(i));
      const main = el('div', 'p-main');
      const title = el('div', 'p-title');
      title.append(highlighted(it.title, it.titlePos));
      main.append(title);
      if (it.kind !== 'command' && it.kind !== 'search' && it.kind !== 'url') {
        const u = el('div', 'p-url');
        u.append(highlighted(it.url, it.urlPos));
        main.append(u);
      }
      row.append(main);
      if (it.kind === 'command') {
        if (it.url) row.append(el('kbd', undefined, displaySeq(it.url)));
      }
      else row.append(el('span', 'p-kind', it.kind));
      rows.push(row);
    });
    if (!rows.length) rows.push(el('div', 'p-empty', this.base.length ? 'No matches' : 'Loading…'));
    this.list.replaceChildren(...rows);
    this.list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }

  private move(delta: number): void {
    if (!this.items.length) return;
    this.sel = (this.sel + delta + this.items.length) % this.items.length;
    const rows = this.list.querySelectorAll('.p-item');
    rows.forEach((r, i) => r.classList.toggle('sel', i === this.sel));
    rows[this.sel]?.scrollIntoView({ block: 'nearest' });
  }

  private cycleScope(delta: number): void {
    if (this.query.startsWith('>')) {
      this.input.value = this.query = this.query.slice(1);
    }
    const scopes = this.scopes();
    this.scope = scopes[(scopes.indexOf(this.scope) + delta + scopes.length) % scopes.length]!;
    this.sel = 0;
    this.updateScope();
    this.onInput();
  }

  private choose(alt: boolean): void {
    const it = this.items[this.sel];
    if (!it) return;
    const go = (msg: Request) => void send<string | undefined>(msg).then((note) => note && toast(note, 2200));
    const where: OpenWhere = alt ? (this.where === 'current' ? 'newtab' : 'current') : this.where;
    if (this.variant !== 'newtab') this.close();
    switch (it.kind) {
      case 'tab':
        if (where === 'split') {
          go({ type: 'split:tab', tabId: it.data!.tabId! });
          break;
        }
        // From the new tab page, switching away leaves an empty tab behind: close it.
        send({ type: 'activate', tabId: it.data!.tabId!, windowId: it.data!.windowId, closeSender: this.variant === 'newtab' });
        break;
      case 'command':
        void it.binding!.cmd.run(1);
        break;
      case 'search':
        go({ type: 'open', url: searchEngine.replace('%s', encodeURIComponent(this.textQuery())), where });
        break;
      default:
        go({ type: 'open', url: it.url, where });
    }
  }

  handleKey(e: KeyboardEvent, key: string): KeyResult {
    switch (key) {
      case '<Esc>':
        if (this.variant === 'newtab') {
          this.input.value = '';
          this.onInput();
        } else this.close();
        return 'consume';
      case '<CR>':
      case '<S-CR>':
        this.choose(e.shiftKey);
        return 'consume';
      case '<Down>':
      case '<C-n>':
      case '<C-j>':
        this.move(1);
        return 'consume';
      case '<Up>':
      case '<C-p>':
      case '<C-k>':
        this.move(-1);
        return 'consume';
      case '<Tab>':
        this.cycleScope(1);
        return 'consume';
      case '<S-Tab>':
        this.cycleScope(-1);
        return 'consume';
    }
    // Everything else types into our input; keep the page from seeing it.
    if (deepActiveElement() !== this.input) this.input.focus({ preventScroll: true });
    return 'type';
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.searchTimer);
    this.box.remove();
    const prev = this.prevFocus;
    if (prev instanceof HTMLElement && prev !== document.body && prev.isConnected) prev.focus({ preventScroll: true });
    else this.input.blur();
    this.onClose();
  }
}
