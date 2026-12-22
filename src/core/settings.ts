// User settings: model, storage and the two small text formats (key mappings, site rules).
// Shared by the content script, background and options page; no DOM access here.

import { browser } from 'wxt/browser';
import { COMMAND_IDS } from './commandList';
import { parseKeys } from './keys';
import { DEFAULT_HINT_ALPHABET } from './labels';
import { BUILTIN_SITE_RULES, ruleFor, type SiteRule } from './sites';

export type Theme = 'auto' | 'light' | 'dark';

/** Typing these quickly in a text field leaves it, like `:imap jk <Esc>`. */
export type InsertEscape = 'off' | 'jk' | 'kj' | 'jk kj' | 'jj';
export const INSERT_ESCAPES: { name: string; value: InsertEscape }[] = [
  { name: 'Esc only', value: 'off' },
  { name: 'jk', value: 'jk' },
  { name: 'kj', value: 'kj' },
  { name: 'jk or kj', value: 'jk kj' },
  { name: 'jj', value: 'jj' },
];

export interface Settings {
  /** vimrc-like lines: `map <keys> <command>`, `unmap <keys>`, `unmapAll`. */
  mappings: string;
  /**
   * One rule per line; the first match wins:
   *   `<url pattern>`             browsevim is off
   *   `<url pattern> j k`         these keys go to the page
   *   `<url pattern> only j k gg` only these keys work
   *   `<url pattern> on`          every key works (overrides a built-in rule)
   */
  siteRules: string;
  builtinSiteRules: boolean;
  /** Search URL with %s for the query. */
  searchEngine: string;
  hintAlphabet: string;
  scrollStep: number;
  smoothScroll: boolean;
  theme: Theme;
  insertEscape: InsertEscape;
  /** Replace the browser's new tab page with the palette. */
  newTab: boolean;
  /** On the new tab page, take the keyboard from the address bar. */
  newTabFocus: boolean;
}

export const SEARCH_ENGINES: { name: string; url: string }[] = [
  { name: 'Google', url: 'https://www.google.com/search?q=%s' },
  { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
  { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
  { name: 'Kagi', url: 'https://kagi.com/search?q=%s' },
  { name: 'Brave', url: 'https://search.brave.com/search?q=%s' },
  { name: 'Perplexity', url: 'https://www.perplexity.ai/search?q=%s' },
];

export const DEFAULT_SETTINGS: Settings = {
  mappings: '',
  siteRules: '',
  builtinSiteRules: true,
  searchEngine: SEARCH_ENGINES[0]!.url,
  hintAlphabet: DEFAULT_HINT_ALPHABET,
  scrollStep: 70,
  smoothScroll: true,
  theme: 'auto',
  insertEscape: 'off',
  newTab: true,
  newTabFocus: true,
};

const KEY = 'settings';

// ---------- validation ----------

export interface Problem {
  line: number;
  message: string;
}

export function validateAlphabet(a: string): string | null {
  if (a.length < 2) return 'Use at least 2 letters';
  if (!/^[a-z]+$/.test(a)) return 'Only lower-case Latin letters (Shift starts a text search)';
  if (new Set(a).size !== a.length) return 'Each letter only once';
  return null;
}

export function validateSearchEngine(url: string): string | null {
  if (!/^https?:\/\//.test(url)) return 'Must start with http:// or https://';
  if (!url.includes('%s')) return 'Put %s where the query goes';
  return null;
}

/** Fills gaps and drops invalid values, so callers can trust the result. */
export function normalize(raw: unknown): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  if (typeof r.mappings === 'string') s.mappings = r.mappings;
  if (typeof r.siteRules === 'string') s.siteRules = r.siteRules;
  if (typeof r.builtinSiteRules === 'boolean') s.builtinSiteRules = r.builtinSiteRules;
  if (typeof r.searchEngine === 'string' && !validateSearchEngine(r.searchEngine)) s.searchEngine = r.searchEngine;
  if (typeof r.hintAlphabet === 'string' && !validateAlphabet(r.hintAlphabet)) s.hintAlphabet = r.hintAlphabet;
  if (typeof r.scrollStep === 'number' && r.scrollStep >= 10 && r.scrollStep <= 600) s.scrollStep = Math.round(r.scrollStep);
  if (typeof r.smoothScroll === 'boolean') s.smoothScroll = r.smoothScroll;
  if (r.theme === 'auto' || r.theme === 'light' || r.theme === 'dark') s.theme = r.theme;
  const esc = INSERT_ESCAPES.find((e) => e.value === r.insertEscape);
  if (esc) s.insertEscape = esc.value;
  if (typeof r.newTab === 'boolean') s.newTab = r.newTab;
  if (typeof r.newTabFocus === 'boolean') s.newTabFocus = r.newTabFocus;
  return s;
}

// ---------- storage ----------

export async function loadSettings(): Promise<Settings> {
  try {
    const r = await browser.storage.sync.get(KEY);
    return normalize(r[KEY]);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  await browser.storage.sync.set({ [KEY]: s });
}

export function onSettingsChanged(cb: (s: Settings) => void): void {
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes[KEY]) cb(normalize(changes[KEY].newValue));
  });
}

// ---------- key mappings ----------

export type MapOp = { op: 'map'; keys: string; id: string } | { op: 'unmap'; keys: string } | { op: 'unmapAll' };

function validKeys(keys: string): boolean {
  const tokens = parseKeys(keys);
  return tokens.length > 0 && tokens.every((t) => t.length === 1 ? t !== ' ' : /^<([CAMS]-)*[^\s<>]+>$/.test(t));
}

/**
 * Parses the mappings text.
 *
 *   " comment            (or # comment)
 *   map <Space>f hints.newtab
 *   unmap x
 *   unmapAll
 */
export function parseMappings(text: string): { ops: MapOp[]; problems: Problem[] } {
  const ops: MapOp[] = [];
  const problems: Problem[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const n = i + 1;
    if (!line || line.startsWith('"') || line.startsWith('#')) return;
    const [cmd, keys, id, ...rest] = line.split(/\s+/);
    switch (cmd) {
      case 'map':
        if (!keys || !id) return void problems.push({ line: n, message: 'Usage: map <keys> <command>' });
        if (rest.length) return void problems.push({ line: n, message: 'Too many words' });
        if (!validKeys(keys)) return void problems.push({ line: n, message: `Bad key sequence "${keys}"` });
        if (!COMMAND_IDS.has(id)) return void problems.push({ line: n, message: `Unknown command "${id}"` });
        ops.push({ op: 'map', keys, id });
        return;
      case 'unmap':
        if (!keys || id) return void problems.push({ line: n, message: 'Usage: unmap <keys>' });
        if (!validKeys(keys)) return void problems.push({ line: n, message: `Bad key sequence "${keys}"` });
        ops.push({ op: 'unmap', keys });
        return;
      case 'unmapAll':
        if (keys) return void problems.push({ line: n, message: 'unmapAll takes no arguments' });
        ops.push({ op: 'unmapAll' });
        return;
      default:
        problems.push({ line: n, message: `Unknown statement "${cmd}" (use map, unmap or unmapAll)` });
    }
  });
  return { ops, problems };
}

/** Applies mapping ops to the default [keys, id] list; later lines win. */
export function applyMappings(defaults: [string, string][], ops: MapOp[]): [string, string][] {
  let list = [...defaults];
  for (const o of ops) {
    if (o.op === 'unmapAll') list = [];
    else if (o.op === 'unmap') list = list.filter(([k]) => k !== o.keys);
    else list = [...list.filter(([k]) => k !== o.keys), [o.keys, o.id]];
  }
  return list;
}

/** Pairs [earlier, later] where one sequence starts the other, so only one of them can work. */
function overlaps(list: [string, string][]): [number, number][] {
  const out: [number, number][] = [];
  const seqs = list.map(([k]) => parseKeys(k));
  seqs.forEach((a, i) =>
    seqs.forEach((b, j) => {
      if (i < j && a.length !== b.length && a.every((t, x) => x >= b.length || b[x] === t)) out.push([i, j]);
    }),
  );
  return out;
}

/** Mappings that lose their keys to a later one, for the settings page. */
export function prefixConflicts(list: [string, string][]): string[] {
  return overlaps(list).map(([i, j]) => `"${list[j]![0]}" replaces "${list[i]![0]}" — one can't start with the other`);
}

/**
 * The mappings that take effect. The defaults come first in the list, so yours win: after
 * `map <Space>x …` the default `<Space>xo` is gone instead of blocking it.
 */
export function effectiveMappings(defaults: [string, string][], text: string): [string, string][] {
  const list = applyMappings(defaults, parseMappings(text).ops);
  const lost = new Set(overlaps(list).map(([i]) => i));
  return list.filter((_, i) => !lost.has(i));
}

// ---------- site rules ----------

/** `example.com`, `*.example.com/docs`, `https://app.example.com/*`, or a full glob. */
export function compileSitePattern(pattern: string): RegExp {
  const esc = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  if (pattern.includes('://')) {
    return new RegExp('^' + esc(pattern).replace(/\*/g, '.*') + (pattern.endsWith('*') ? '' : '(?:[/?#]|$)'));
  }
  const slash = pattern.indexOf('/');
  const host = slash === -1 ? pattern : pattern.slice(0, slash);
  const path = slash === -1 ? '' : pattern.slice(slash);
  const hostRe = host.startsWith('*.') ? `(?:[^/]*\\.)?${esc(host.slice(2)).replace(/\*/g, '[^/]*')}` : `(?:[^/]*\\.)?${esc(host).replace(/\*/g, '[^/]*')}`;
  const pathRe = path ? esc(path).replace(/\*/g, '.*') : '';
  return new RegExp(`^[a-z][a-z0-9+.-]*://${hostRe}(?::\\d+)?${pathRe}(?:[/?#:]|$)`, 'i');
}

export function parseSiteRules(text: string): { rules: SiteRule[]; problems: Problem[] } {
  const rules: SiteRule[] = [];
  const problems: Problem[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('"')) return;
    const [pattern, ...keys] = line.split(/\s+/);
    if (!pattern || /[<>\s]/.test(pattern)) return void problems.push({ line: i + 1, message: 'Start the line with a site, e.g. mail.google.com' });
    const mode = keys[0] === 'only' || keys[0] === 'on' ? keys.shift() : undefined;
    if (mode === 'only' && !keys.length) return void problems.push({ line: i + 1, message: 'List the keys to keep after "only"' });
    if (mode === 'on' && keys.length) return void problems.push({ line: i + 1, message: '"on" takes no keys' });
    const bad = keys.find((k) => !validKeys(k));
    if (bad) return void problems.push({ line: i + 1, message: `Bad key "${bad}"` });
    try {
      const match = compileSitePattern(pattern);
      if (mode === 'on') rules.push({ match });
      else if (mode === 'only') rules.push({ match, only: keys });
      else rules.push(keys.length ? { match, pass: keys } : { match, disabled: true });
    } catch {
      problems.push({ line: i + 1, message: `Can't understand "${pattern}"` });
    }
  });
  return { rules, problems };
}

/** User rules first (they win), then the built-in ones if enabled. */
export function siteRulesFor(s: Settings): SiteRule[] {
  return [...parseSiteRules(s.siteRules).rules, ...(s.builtinSiteRules ? BUILTIN_SITE_RULES : [])];
}

/** The pattern that covers exactly the site a page is on, or null for pages without one. */
export function sitePattern(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol === 'file:') return 'file://*';
    return /^https?:$/.test(u.protocol) ? `${u.origin}/*` : null;
  } catch {
    return null;
  }
}

/**
 * Turns browsevim off for the page's site, or back on. Only a line for that exact site is added
 * or removed, so rules written by hand stay and apply again once it's back on.
 */
export function toggleSite(s: Settings, url: string): { siteRules: string; on: boolean } | null {
  const pattern = sitePattern(url);
  if (!pattern) return null;
  const on = !!ruleFor(url, siteRulesFor(s))?.disabled;
  const undo = on ? '' : 'on';
  const kept = s.siteRules
    .split(/\r?\n/)
    .filter((l) => {
      const [p, ...rest] = l.trim().split(/\s+/);
      return !(p === pattern && rest.join(' ') === undo);
    })
    .join('\n')
    .replace(/\n+$/, '');
  const isOn = (rules: string) => !ruleFor(url, siteRulesFor({ ...s, siteRules: rules }))?.disabled;
  if (isOn(kept) === on) return { siteRules: kept, on };
  // The first matching rule wins, so a new line goes above any other rule for this page.
  const line = on ? `${pattern} on` : pattern;
  const shadowed = !!ruleFor(url, parseSiteRules(kept).rules);
  return { siteRules: (shadowed ? [line, kept] : [kept, line]).filter(Boolean).join('\n'), on };
}
