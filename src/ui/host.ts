// One isolated UI layer per frame: a closed shadow root (page CSS can't touch it) promoted to
// the browser's top layer via the Popover API, so it stays above the page's own modals and
// fullscreen elements.

import { pageIsDark } from '../core/dom';
import { CSS } from './styles';

let host: HTMLElement | null = null;
let root: HTMLDivElement | null = null;

const HOST_STYLE = [
  'position: fixed', 'inset: 0', 'width: 100vw', 'height: 100vh', 'max-width: none', 'max-height: none',
  'margin: 0', 'padding: 0', 'border: 0', 'background: transparent', 'overflow: visible',
  'pointer-events: none', 'z-index: 2147483647', 'display: block', 'color-scheme: normal',
].map((d) => d + ' !important').join(';');

export function uiRoot(): HTMLDivElement {
  if (host?.isConnected && root) return root;
  host = document.createElement('browsevim-ui');
  host.setAttribute('style', HOST_STYLE);
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = CSS;
  root = document.createElement('div');
  root.className = 'root';
  shadow.append(style, root);
  document.documentElement.appendChild(host);
  if ('popover' in host) host.setAttribute('popover', 'manual');
  refreshTheme();
  bringToFront();
  return root;
}

/** Takes the whole UI off the page. */
export function removeUi(): void {
  host?.remove();
  host = root = null;
}

let theme: 'auto' | 'light' | 'dark' = 'auto';

/** 'auto' follows the page; 'light' / 'dark' force the look of panels and hints. */
export function setTheme(t: 'auto' | 'light' | 'dark'): void {
  theme = t;
  refreshTheme();
}

export function refreshTheme(): void {
  const dark = theme === 'auto' ? pageIsDark() : theme === 'dark';
  root?.setAttribute('data-page', dark ? 'dark' : 'light');
}

/** Re-enter the top layer so we sit above anything the page promoted after us. */
export function bringToFront(): void {
  if (!host || !('showPopover' in host)) return;
  try {
    if (host.matches(':popover-open')) host.hidePopover();
    host.showPopover();
  } catch {
    /* not supported or document not fully active */
  }
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Renders `text` with the given character indices wrapped in <mark>. */
export function highlighted(text: string, positions: number[] | undefined): DocumentFragment {
  const frag = document.createDocumentFragment();
  if (!positions?.length) {
    frag.append(text);
    return frag;
  }
  const set = new Set(positions);
  let buf = '';
  let inMark = false;
  const flush = () => {
    if (!buf) return;
    if (inMark) frag.append(el('mark', undefined, buf));
    else frag.append(buf);
    buf = '';
  };
  for (let i = 0; i < text.length; i++) {
    const m = set.has(i);
    if (m !== inMark) {
      flush();
      inMark = m;
    }
    buf += text[i];
  }
  flush();
  return frag;
}
