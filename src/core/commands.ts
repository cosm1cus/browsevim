import type { HintAction } from '../ui/hints';
import { activateElement, copyText } from '../ui/hints';
import type { Scope } from '../ui/palette';
import { findNext } from '../ui/find';
import { rememberSpot } from '../ui/marks';
import { flashRect, toast } from '../ui/status';
import { isEditable, visibleRect, walkElements } from './dom';
import { AVAILABLE_COMMANDS, DEFAULT_MAPPINGS, PREFIX_LABELS } from './commandList';
import { parseKeys } from './keys';
import { Keymap, type Command } from './keymap';
import { send, TAB_OPS, type OpenWhere, type TabOp } from './messages';
import { pageHeight, scrollBy, scrollTo } from './scroll';
import { effectiveMappings, type Settings } from './settings';

export interface AppApi {
  hints(action: HintAction): void;
  palette(scope: Scope, where: OpenWhere): void;
  find(): void;
  visual(line: boolean): void;
  marks(mode: 'set' | 'jump'): void;
  help(): void;
  passMode(): void;
}

/** Runs in the background, which answers with a message when there is something to say. */
const tab = (op: TabOp) => async (count: number) => {
  const note = await send<string | undefined>({ type: 'tab', op, count });
  if (note) toast(note, 2200);
};

function focusFirstInput(count: number): void {
  const inputs: HTMLElement[] = [];
  for (const e of walkElements(document)) {
    if (e instanceof HTMLElement && isEditable(e) && !(e instanceof HTMLSelectElement) && visibleRect(e)) inputs.push(e);
  }
  const target = inputs[Math.min(count, inputs.length) - 1];
  if (!target) {
    toast('No text field in view');
    return;
  }
  flashRect(target.getBoundingClientRect());
  activateElement(target);
}

const NEXT_RE = /^\s*(next|more|older|newer posts|наступна|далі|вперед|weiter|suivant|siguiente|[›»→>]+)\s*[›»→>]*\s*$/i;
const PREV_RE = /^\s*[‹«←<]*\s*(prev|previous|back|newer|попередня|назад|zurück|précédent|anterior|[‹«←<]+)\s*$/i;

function followRel(rel: 'next' | 'prev'): void {
  const link = document.querySelector<HTMLElement>(`a[rel~="${rel}"], link[rel~="${rel}"]`);
  if (link instanceof HTMLLinkElement && link.href) {
    location.href = link.href;
    return;
  }
  if (link) {
    activateElement(link);
    return;
  }
  const re = rel === 'next' ? NEXT_RE : PREV_RE;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>('a[href], button, [role="button"], [role="link"]')).filter((a) => {
    const text = (a.innerText || a.getAttribute('aria-label') || '').trim();
    return text.length < 40 && re.test(text);
  });
  const target = candidates[candidates.length - 1];
  if (target) {
    flashRect(target.getBoundingClientRect());
    activateElement(target);
  } else toast(`No “${rel}” link on this page`);
}

function urlUp(count: number): void {
  const u = new URL(location.href);
  u.hash = '';
  u.search = '';
  const parts = u.pathname.split('/').filter(Boolean);
  u.pathname = '/' + parts.slice(0, Math.max(0, parts.length - count)).join('/');
  location.href = u.href;
}

async function copy(text: string, what: string): Promise<void> {
  toast((await copyText(text)) ? `Copied ${what}` : 'Copy failed');
}

type Runner = (count: number) => unknown;

function runners(app: AppApi, settings: Settings): Record<string, Runner> {
  const step = settings.scrollStep;
  return {
    'scroll.down': (n) => scrollBy(0, step * n),
    'scroll.up': (n) => scrollBy(0, -step * n),
    'scroll.left': (n) => scrollBy(-step * n, 0),
    'scroll.right': (n) => scrollBy(step * n, 0),
    'scroll.halfDown': (n) => scrollBy(0, (pageHeight() / 2) * n),
    'scroll.halfUp': (n) => scrollBy(0, (-pageHeight() / 2) * n),
    'scroll.pageDown': (n) => scrollBy(0, pageHeight() * 0.9 * n),
    'scroll.pageUp': (n) => scrollBy(0, -pageHeight() * 0.9 * n),
    'scroll.top': () => (rememberSpot(), scrollTo({ y: 0 })),
    'scroll.bottom': () => (rememberSpot(), scrollTo({ y: Infinity })),

    'hints.open': () => app.hints('open'),
    'hints.newtab': () => app.hints('newtab'),
    'hints.copy': () => app.hints('copy'),
    'hints.hover': () => app.hints('hover'),
    'hints.multi': () => app.hints('multi'),
    'page.focusInput': (n) => focusFirstInput(n),

    'find.start': () => app.find(),
    'find.next': (n) => (rememberSpot(), findNext(n)),
    'find.prev': (n) => (rememberSpot(), findNext(-n)),
    'mark.set': () => app.marks('set'),
    'mark.jump': () => app.marks('jump'),

    'visual.start': () => app.visual(false),
    'visual.line': () => app.visual(true),

    'page.back': (n) => history.go(-n),
    'page.forward': (n) => history.go(n),
    'page.reload': () => location.reload(),
    'page.hardReload': () => send({ type: 'reload', bypassCache: true }),
    'page.up': (n) => urlUp(n),
    'page.root': () => (location.href = location.origin + '/'),
    'page.next': () => followRel('next'),
    'page.prev': () => followRel('prev'),

    ...Object.fromEntries(Object.entries(TAB_OPS).map(([id, op]) => [id, tab(op)])),

    'split.open': () => app.palette('all', 'split'),
    'split.link': () => app.hints('split'),

    'palette.open': () => app.palette('all', 'current'),
    'palette.openNew': () => app.palette('all', 'newtab'),
    'palette.newTab': () => app.palette('all', 'newtab'),
    'palette.tabs': () => app.palette('tabs', 'current'),
    'palette.commands': () => app.palette('commands', 'current'),
    'palette.history': () => app.palette('history', 'current'),
    'palette.bookmarks': () => app.palette('bookmarks', 'current'),

    'copy.url': () => copy(location.href, 'URL'),
    'copy.markdown': () => copy(`[${document.title}](${location.href})`, 'Markdown link'),
    'copy.title': () => copy(document.title, 'title'),

    'mode.pass': () => app.passMode(),
    'site.toggle': () => send({ type: 'site:toggle' }),
    help: () => app.help(),
    'settings.open': () => send({ type: 'options' }),
  };
}

/** All commands, bound or not (for the command palette). */
export function buildCommands(app: AppApi, settings: Settings): Command[] {
  const run = runners(app, settings);
  return AVAILABLE_COMMANDS.map((c) => ({ ...c, run: run[c.id] ?? (() => toast(`Not implemented: ${c.id}`)) }));
}

/** Whether a mapping is one of a site rule's `only` keys, or continues one ("g" keeps "gg" and "gi"). */
function allowed(keys: string, only: string[]): boolean {
  const seq = parseKeys(keys);
  return only.some((o) => parseKeys(o).every((k, i) => seq[i] === k));
}

/** `only`: leave out every mapping a site rule doesn't list. */
export function buildKeymap(commands: Command[], settings: Settings, only?: string[]): Keymap {
  const byId = new Map(commands.map((c) => [c.id, c]));
  const k = new Keymap();
  const list = effectiveMappings(DEFAULT_MAPPINGS, settings.mappings);
  for (const [keys, id] of list) {
    const cmd = byId.get(id);
    if (cmd && (!only || allowed(keys, only))) k.bind(keys, cmd);
  }
  for (const [prefix, label] of PREFIX_LABELS) k.label(prefix, label);
  return k;
}
