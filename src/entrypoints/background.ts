import { browser, type Browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import type { PaletteItemData, Request } from '../core/messages';

type Tab = Browser.tabs.Tab;

// Most-recently-used tab order, for "go to previous tab" and palette ordering.
const mru: number[] = [];

async function currentTab(sender: Browser.runtime.MessageSender): Promise<Tab | undefined> {
  if (sender.tab) return sender.tab;
  const [t] = await browser.tabs.query({ active: true, currentWindow: true });
  return t;
}

async function tabOp(op: string, count: number, tab: Tab): Promise<void> {
  const tabs = await browser.tabs.query({ windowId: tab.windowId });
  const i = tabs.findIndex((t) => t.id === tab.id);
  const go = (idx: number) => {
    const t = tabs[((idx % tabs.length) + tabs.length) % tabs.length];
    if (t?.id !== undefined) return browser.tabs.update(t.id, { active: true });
  };
  switch (op) {
    case 'next':
      await go(i + count);
      break;
    case 'prev':
      await go(i - count);
      break;
    case 'first':
      await go(0);
      break;
    case 'last':
      await go(tabs.length - 1);
      break;
    case 'close': {
      const ids = tabs.slice(i, i + count).map((t) => t.id!);
      await browser.tabs.remove(ids);
      break;
    }
    case 'restore':
      for (let n = 0; n < count; n++) await browser.sessions.restore();
      break;
    case 'duplicate':
      await browser.tabs.duplicate(tab.id!);
      break;
    case 'pin':
      await browser.tabs.update(tab.id!, { pinned: !tab.pinned });
      break;
    case 'previous-used': {
      const prev = mru.find((id) => id !== tab.id);
      if (prev !== undefined) {
        const t = await browser.tabs.get(prev);
        await browser.tabs.update(prev, { active: true });
        await browser.windows.update(t.windowId, { focused: true });
      }
      break;
    }
  }
}

function tabItem(t: Tab): PaletteItemData {
  return {
    kind: 'tab',
    title: t.title ?? t.url ?? '',
    url: t.url ?? '',
    tabId: t.id,
    windowId: t.windowId,
    lastAccessed: (t as Tab & { lastAccessed?: number }).lastAccessed ?? 0,
  };
}

async function paletteInitial(): Promise<PaletteItemData[]> {
  const tabs = await browser.tabs.query({});
  const rank = (id?: number) => {
    const i = id === undefined ? -1 : mru.indexOf(id);
    return i === -1 ? 1e6 : i;
  };
  tabs.sort((a, b) => rank(a.id) - rank(b.id));
  const history = await browser.history.search({ text: '', maxResults: 60, startTime: Date.now() - 1000 * 60 * 60 * 24 * 14 });
  return [
    ...tabs.map(tabItem),
    ...history.map((h) => ({ kind: 'history' as const, title: h.title || h.url || '', url: h.url ?? '', visits: h.visitCount ?? 0, lastAccessed: h.lastVisitTime ?? 0 })),
  ];
}

async function paletteSearch(query: string): Promise<PaletteItemData[]> {
  const [history, bookmarks] = await Promise.all([
    browser.history.search({ text: query, maxResults: 80, startTime: 0 }),
    browser.bookmarks.search(query).catch(() => []),
  ]);
  return [
    ...bookmarks.filter((b) => b.url).slice(0, 40).map((b) => ({ kind: 'bookmark' as const, title: b.title || b.url!, url: b.url! })),
    ...history.map((h) => ({ kind: 'history' as const, title: h.title || h.url || '', url: h.url ?? '', visits: h.visitCount ?? 0, lastAccessed: h.lastVisitTime ?? 0 })),
  ];
}

async function handle(msg: Request, sender: Browser.runtime.MessageSender): Promise<unknown> {
  switch (msg.type) {
    case 'tab': {
      const tab = await currentTab(sender);
      if (tab) await tabOp(msg.op, msg.count ?? 1, tab);
      return;
    }
    case 'open': {
      const tab = await currentTab(sender);
      if (msg.where === 'current' && tab?.id !== undefined) await browser.tabs.update(tab.id, { url: msg.url });
      else await browser.tabs.create({ url: msg.url, active: msg.where === 'newtab', index: tab ? tab.index + 1 : undefined, openerTabId: tab?.id });
      return;
    }
    case 'activate':
      await browser.tabs.update(msg.tabId, { active: true });
      if (msg.windowId !== undefined) await browser.windows.update(msg.windowId, { focused: true });
      return;
    case 'palette:initial':
      return paletteInitial();
    case 'palette:search':
      return paletteSearch(msg.query);
    case 'reload': {
      const tab = await currentTab(sender);
      if (tab?.id !== undefined) await browser.tabs.reload(tab.id, { bypassCache: msg.bypassCache });
      return;
    }
    case 'options':
      await browser.runtime.openOptionsPage();
      return;
    case 'palette:relay':
      // A key pressed inside an iframe: show the palette in the top frame instead.
      if (sender.tab?.id !== undefined) {
        await browser.tabs.sendMessage(sender.tab.id, { type: 'palette:open', scope: msg.scope, where: msg.where }, { frameId: 0 });
      }
      return;
  }
}

export default defineBackground(() => {
  browser.tabs.onActivated.addListener(({ tabId }) => {
    const i = mru.indexOf(tabId);
    if (i !== -1) mru.splice(i, 1);
    mru.unshift(tabId);
    if (mru.length > 200) mru.length = 200;
  });
  browser.tabs.onRemoved.addListener((tabId) => {
    const i = mru.indexOf(tabId);
    if (i !== -1) mru.splice(i, 1);
  });

  browser.commands.onCommand.addListener(async (command) => {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    if (command === 'tab-next') await tabOp('next', 1, tab);
    else if (command === 'tab-prev') await tabOp('prev', 1, tab);
  });

  // sendResponse + `return true` works in every Chromium version and in Firefox.
  browser.runtime.onMessage.addListener((msg: Request, sender, sendResponse) => {
    handle(msg, sender).then(sendResponse, (err) => {
      console.warn('[browsevim]', err);
      sendResponse(undefined);
    });
    return true;
  });
});
