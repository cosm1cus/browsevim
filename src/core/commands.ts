import type { HintAction } from '../ui/hints';
import { activateElement, copyText } from '../ui/hints';
import type { Scope } from '../ui/palette';
import { findNext } from '../ui/find';
import { flashRect, toast } from '../ui/status';
import { isEditable, visibleRect, walkElements } from './dom';
import { Keymap, type Command, type Group } from './keymap';
import { send, type OpenWhere, type TabOp } from './messages';
import { pageHeight, scrollBy, scrollTo } from './scroll';

export interface AppApi {
  hints(action: HintAction): void;
  palette(scope: Scope, where: OpenWhere): void;
  find(): void;
  help(): void;
  passMode(): void;
}

const STEP = 70;

function cmd(id: string, desc: string, group: Group, run: Command['run']): Command {
  return { id, desc, group, run };
}

const tab = (op: TabOp) => (count: number) => send({ type: 'tab', op, count });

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

export function buildKeymap(app: AppApi): Keymap {
  const k = new Keymap();

  // Scroll
  k.bind('j', cmd('scroll.down', 'Scroll down', 'Scroll', (n) => scrollBy(0, STEP * n)));
  k.bind('k', cmd('scroll.up', 'Scroll up', 'Scroll', (n) => scrollBy(0, -STEP * n)));
  k.bind('h', cmd('scroll.left', 'Scroll left', 'Scroll', (n) => scrollBy(-STEP * n, 0)));
  k.bind('l', cmd('scroll.right', 'Scroll right', 'Scroll', (n) => scrollBy(STEP * n, 0)));
  k.bind('d', cmd('scroll.halfDown', 'Half page down', 'Scroll', (n) => scrollBy(0, (pageHeight() / 2) * n)));
  k.bind('u', cmd('scroll.halfUp', 'Half page up', 'Scroll', (n) => scrollBy(0, (-pageHeight() / 2) * n)));
  k.bind('gg', cmd('scroll.top', 'Top of page', 'Scroll', () => scrollTo({ y: 0 })));
  k.bind('G', cmd('scroll.bottom', 'Bottom of page', 'Scroll', () => scrollTo({ y: Infinity })));

  // Hints
  k.bind('f', cmd('hints.open', 'Click / open an element', 'Hints', () => app.hints('open')));
  k.bind('F', cmd('hints.newtab', 'Open link in background tab', 'Hints', () => app.hints('newtab')));
  k.bind('yf', cmd('hints.copy', 'Copy a link', 'Hints', () => app.hints('copy')));
  k.bind('gi', cmd('page.focusInput', 'Focus text field (count = nth)', 'Hints', (n) => focusFirstInput(n)));

  // Page
  k.bind('H', cmd('page.back', 'Back', 'Page', (n) => history.go(-n)));
  k.bind('L', cmd('page.forward', 'Forward', 'Page', (n) => history.go(n)));
  k.bind('r', cmd('page.reload', 'Reload', 'Page', () => location.reload()));
  k.bind('gu', cmd('page.up', 'Go up the URL path', 'Page', (n) => urlUp(n)));
  k.bind('gU', cmd('page.root', 'Go to site root', 'Page', () => (location.href = location.origin + '/')));
  k.bind(']]', cmd('page.next', 'Next page', 'Page', () => followRel('next')));
  k.bind('[[', cmd('page.prev', 'Previous page', 'Page', () => followRel('prev')));

  // Tabs
  k.bind('K', cmd('tab.next', 'Next tab', 'Tabs', tab('next')));
  k.bind('J', cmd('tab.prev', 'Previous tab', 'Tabs', tab('prev')));
  k.bind('g0', cmd('tab.first', 'First tab', 'Tabs', tab('first')));
  k.bind('g$', cmd('tab.last', 'Last tab', 'Tabs', tab('last')));
  k.bind('^', cmd('tab.mru', 'Last used tab', 'Tabs', tab('previous-used')));
  k.bind('x', cmd('tab.close', 'Close tab', 'Tabs', tab('close')));
  k.bind('X', cmd('tab.restore', 'Reopen closed tab', 'Tabs', tab('restore')));
  k.bind('<Space>d', cmd('tab.duplicate', 'Duplicate tab', 'Tabs', tab('duplicate')));
  k.bind('<Space>p', cmd('tab.pin', 'Pin / unpin tab', 'Tabs', tab('pin')));

  // Find in page
  k.bind('/', cmd('find.start', 'Search in page', 'Find', () => app.find()));
  k.bind('n', cmd('find.next', 'Next match', 'Find', (n) => findNext(n)));
  k.bind('N', cmd('find.prev', 'Previous match', 'Find', (n) => findNext(-n)));

  // Palette
  k.bind('o', cmd('palette.open', 'Open URL, bookmark, history', 'Open', () => app.palette('all', 'current')));
  k.bind('O', cmd('palette.openNew', 'Open … in new tab', 'Open', () => app.palette('all', 'newtab')));
  k.bind('t', cmd('palette.newTab', 'New tab', 'Open', () => app.palette('all', 'newtab')));
  k.bind('b', cmd('palette.tabs', 'Switch tab', 'Open', () => app.palette('tabs', 'current')));
  k.bind(':', cmd('palette.commands', 'Command palette', 'Open', () => app.palette('commands', 'current')));
  k.bind('<Space>h', cmd('palette.history', 'Search history', 'Open', () => app.palette('history', 'current')));
  k.bind('<Space>b', cmd('palette.bookmarks', 'Search bookmarks', 'Open', () => app.palette('bookmarks', 'current')));

  // Clipboard
  k.bind('yy', cmd('copy.url', 'Copy page URL', 'Clipboard', () => copy(location.href, 'URL')));
  k.bind('ym', cmd('copy.markdown', 'Copy Markdown link', 'Clipboard', () => copy(`[${document.title}](${location.href})`, 'Markdown link')));
  k.bind('yt', cmd('copy.title', 'Copy page title', 'Clipboard', () => copy(document.title, 'title')));

  // Modes
  k.bind('i', cmd('mode.pass', 'Pass keys to page (Esc exits)', 'Modes', () => app.passMode()));
  k.bind('?', cmd('help', 'Show all keys', 'Modes', () => app.help()));

  k.label('g', 'go to').label('y', 'copy').label('<Space>', 'leader').label(']', 'next').label('[', 'previous');
  return k;
}
