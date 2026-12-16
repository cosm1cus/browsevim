// The new tab page: the palette, ready to type into.

import { browser } from 'wxt/browser';
import { toKey } from '../../core/keys';
import { loadSettings } from '../../core/settings';
import { refreshTheme } from '../../ui/host';
import { PaletteOverlay, setSearchEngine } from '../../ui/palette';

const isFirefox = navigator.userAgent.includes('Firefox/');

function showOff(): void {
  const p = document.createElement('p');
  p.className = 'off';
  p.textContent = isFirefox
    ? 'The browsevim new tab page is turned off. To get Firefox’s back, choose it in Settings → Home → New tabs.'
    : 'The browsevim new tab page is turned off.';
  document.body.append(p);
}

function startClock(): void {
  const box = document.querySelector<HTMLElement>('.clock')!;
  const time = box.querySelector<HTMLElement>('.time')!;
  const date = box.querySelector<HTMLElement>('.date')!;
  const tick = () => {
    const now = new Date();
    time.textContent = now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    date.textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  };
  tick();
  box.hidden = false;
  window.setInterval(tick, 10_000);
}

async function main(): Promise<void> {
  const settings = await loadSettings();
  const tab = await browser.tabs.getCurrent().catch(() => undefined);

  if (!settings.newTab) {
    // Chrome's own page can be opened directly; Firefox only lets its settings switch back.
    if (!isFirefox && tab?.id !== undefined) await browser.tabs.update(tab.id, { url: 'chrome://new-tab-page/' }).catch(showOff);
    else showOff();
    return;
  }

  // Browsers put the keyboard in the address bar on a new tab page. Reopening the page as a
  // normal navigation moves it here instead (the address bar then shows this page's URL).
  const params = new URLSearchParams(location.search);
  if (settings.newTabFocus && !params.has('focus') && !document.hasFocus() && tab?.id !== undefined) {
    await browser.tabs.update(tab.id, { url: browser.runtime.getURL('/newtab.html?focus') });
    return;
  }

  setSearchEngine(settings.searchEngine);
  startClock();
  document.querySelector<HTMLElement>('.note')!.hidden = false;
  const palette = new PaletteOverlay('all', 'current', [], () => {}, 'newtab');
  palette.open();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => refreshTheme());
  window.addEventListener(
    'keydown',
    (e) => {
      const key = toKey(e);
      if (key && palette.handleKey(e, key) === 'consume') e.preventDefault();
    },
    true,
  );
  // Clicking the empty page shouldn't leave you without a cursor.
  document.addEventListener('mousedown', (e) => {
    if (!(e.composedPath()[0] instanceof Element && (e.composedPath()[0] as Element).closest?.('browsevim-ui'))) e.preventDefault();
  });
}

void main();
