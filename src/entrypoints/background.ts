import { browser, type Browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import type { PaletteItemData, Request, TabOp } from '../core/messages';
import { loadSettings, saveSettings, toggleSite } from '../core/settings';
import { closeTabs, groupOp, moveTab, openInSplit, splitWithTab, toNextWindow, unsplit } from '../core/tabs';

type Tab = Browser.tabs.Tab;

// Most-recently-used tab order, for "go to previous tab" and palette ordering.
// MV3 service workers are stopped when idle, so the order is kept in storage.session (cleared
// when the browser quits) and, failing that, rebuilt from the tabs' lastAccessed times.
const mru: number[] = [];
const MRU_KEY = 'mru';
let mruReady: Promise<void> | null = null;

function loadMru(): Promise<void> {
  return (mruReady ??= (async () => {
    const saved = await browser.storage.session?.get(MRU_KEY).then((r) => r[MRU_KEY], () => undefined);
    const tabs = await browser.tabs.query({});
    const live = new Set(tabs.map((t) => t.id));
    const known = new Set(mru);
    if (Array.isArray(saved)) {
      for (const id of saved) if (typeof id === 'number' && live.has(id) && !known.has(id)) (mru.push(id), known.add(id));
    }
    const rest = tabs
      .filter((t) => t.id !== undefined && !known.has(t.id))
      .sort((a, b) => ((b as Tab & { lastAccessed?: number }).lastAccessed ?? 0) - ((a as Tab & { lastAccessed?: number }).lastAccessed ?? 0));
    for (const t of rest) mru.push(t.id!);
  })());
}

function saveMru(): void {
  void browser.storage.session?.set({ [MRU_KEY]: mru.slice(0, 200) }).catch(() => {});
}

async function currentTab(sender: Browser.runtime.MessageSender): Promise<Tab | undefined> {
  if (sender.tab) return sender.tab;
  const [t] = await browser.tabs.query({ active: true, currentWindow: true });
  return t;
}

/** Runs a tab command. Returns a message when there is something to tell the user. */
async function tabOp(op: TabOp, count: number, tab: Tab): Promise<string | void> {
  // Firefox add-ons (Simple Tab Groups, Zen workspaces) hide tabs: those aren't in the strip.
  const tabs = (await browser.tabs.query({ windowId: tab.windowId })).filter((t) => !(t as Tab & { hidden?: boolean }).hidden);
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
    case 'mute': {
      const muted = !tab.mutedInfo?.muted;
      await browser.tabs.update(tab.id!, { muted });
      return muted ? 'Tab muted' : 'Tab unmuted';
    }
    case 'move-left':
      return moveTab(tab, tabs, -count);
    case 'move-right':
      return moveTab(tab, tabs, count);
    case 'new-window':
      if (tabs.length === 1) return 'This tab already has its own window';
      await browser.windows.create({ tabId: tab.id });
      break;
    case 'next-window':
      return toNextWindow(tab);
    case 'close-others':
      return closeTabs(tabs.filter((t) => t.id !== tab.id));
    case 'close-left':
      return closeTabs(tabs.slice(0, i));
    case 'close-right':
      return closeTabs(tabs.slice(i + 1));
    case 'group':
    case 'group-join':
    case 'ungroup':
    case 'group-close':
      return groupOp(op, count, tab, tabs);
    case 'unsplit':
      return unsplit(tab);
    case 'previous-used': {
      await loadMru();
      const prev = mru.find((id) => id !== tab.id);
      if (prev !== undefined) {
        const t = await browser.tabs.get(prev);
        await browser.tabs.update(prev, { active: true });
        await browser.windows?.update(t.windowId, { focused: true });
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

/** Our own new tab page: an empty page, never worth switching or going back to. */
const isNewTabPage = (url?: string) => !!url?.startsWith(browser.runtime.getURL('/newtab.html'));

/** Turns browsevim off / on for the site in a tab and says so on the page. */
async function toggleSiteFor(tab: Tab): Promise<void> {
  const settings = await loadSettings();
  const next = toggleSite(settings, tab.url ?? '');
  if (!next || tab.id === undefined) return;
  let text: string;
  try {
    await saveSettings({ ...settings, siteRules: next.siteRules });
    const host = new URL(tab.url!).host || 'local files';
    text = next.on ? `browsevim is on for ${host}` : `browsevim is off for ${host}`;
    if (!next.on) {
      const key = (await browser.commands?.getAll().catch(() => []))?.find((c) => c.name === 'toggle-site')?.shortcut;
      text += key ? ` · ${key} turns it back on` : ' · turn it back on in the settings';
    }
  } catch {
    text = "Couldn't save the site rule";
  }
  await browser.tabs.sendMessage(tab.id, { type: 'toast', text }, { frameId: 0 }).catch(() => {});
}

async function paletteInitial(sender: Browser.runtime.MessageSender): Promise<PaletteItemData[]> {
  await loadMru();
  const tabs = (await browser.tabs.query({})).filter((t) => !isNewTabPage(t.url));
  // The tab you're on goes last: switching to it does nothing.
  const self = sender.tab?.id ?? (await currentTab(sender))?.id;
  const rank = (id?: number) => {
    if (id === self) return 2e6;
    const i = id === undefined ? -1 : mru.indexOf(id);
    return i === -1 ? 1e6 : i;
  };
  tabs.sort((a, b) => rank(a.id) - rank(b.id));
  const history = (await searchHistory({ text: '', maxResults: 60, startTime: Date.now() - 1000 * 60 * 60 * 24 * 14 }))
    .filter((h) => !isNewTabPage(h.url));
  return [
    ...tabs.map(tabItem),
    ...history.map((h) => ({ kind: 'history' as const, title: h.title || h.url || '', url: h.url ?? '', visits: h.visitCount ?? 0, lastAccessed: h.lastVisitTime ?? 0 })),
  ];
}

// Firefox for Android has no history, bookmarks, windows or commands API.
const searchHistory = async (q: Browser.history.HistoryQuery) => (await browser.history?.search(q)) ?? [];

async function paletteSearch(query: string): Promise<PaletteItemData[]> {
  const [history, bookmarks] = await Promise.all([
    searchHistory({ text: query, maxResults: 80, startTime: 0 }),
    browser.bookmarks?.search(query).catch(() => []) ?? [],
  ]);
  return [
    ...bookmarks.filter((b) => b.url).slice(0, 40).map((b) => ({ kind: 'bookmark' as const, title: b.title || b.url!, url: b.url! })),
    ...history.filter((h) => !isNewTabPage(h.url)).map((h) => ({ kind: 'history' as const, title: h.title || h.url || '', url: h.url ?? '', visits: h.visitCount ?? 0, lastAccessed: h.lastVisitTime ?? 0 })),
  ];
}

async function handle(msg: Request, sender: Browser.runtime.MessageSender): Promise<unknown> {
  switch (msg.type) {
    case 'tab': {
      const tab = await currentTab(sender);
      return tab && tabOp(msg.op, msg.count ?? 1, tab);
    }
    case 'open': {
      const tab = await currentTab(sender);
      if (msg.where === 'split' && tab) return openInSplit(tab, msg.url);
      if (msg.where === 'current' && tab?.id !== undefined) await browser.tabs.update(tab.id, { url: msg.url });
      // Background tabs go after the opener's other children, in order, like Ctrl+click.
      else if (msg.where === 'background') await browser.tabs.create({ url: msg.url, active: false, openerTabId: tab?.id });
      else await browser.tabs.create({ url: msg.url, active: true, index: tab ? tab.index + 1 : undefined, openerTabId: tab?.id });
      return;
    }
    case 'split:tab': {
      const tab = await currentTab(sender);
      return tab && splitWithTab(tab, msg.tabId);
    }
    case 'site:toggle': {
      const tab = await currentTab(sender);
      if (tab) await toggleSiteFor(tab);
      return;
    }
    case 'activate':
      await browser.tabs.update(msg.tabId, { active: true });
      if (msg.windowId !== undefined) await browser.windows?.update(msg.windowId, { focused: true });
      if (msg.closeSender && sender.tab?.id !== undefined && sender.tab.id !== msg.tabId) await browser.tabs.remove(sender.tab.id);
      return;
    case 'palette:initial':
      return paletteInitial(sender);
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
    case 'mark:jump': {
      // A–Z marks: switch to a tab showing that page, or open it, then scroll.
      const tabs = await browser.tabs.query({});
      const strip = (u?: string) => (u ?? '').replace(/#.*$/, '');
      const scroll = (tabId: number) => browser.tabs.sendMessage(tabId, { type: 'mark:scroll', mark: msg.mark }, { frameId: 0 }).catch(() => {});
      const found = tabs.find((t) => strip(t.url) === msg.mark.url);
      if (found?.id !== undefined) {
        await browser.tabs.update(found.id, { active: true });
        await browser.windows?.update(found.windowId, { focused: true });
        await scroll(found.id);
        return;
      }
      const from = await currentTab(sender);
      const created = await browser.tabs.create({ url: msg.mark.url, index: from ? from.index + 1 : undefined });
      const onUpdated = (id: number, info: { status?: string }) => {
        if (id !== created.id || info.status !== 'complete') return;
        browser.tabs.onUpdated.removeListener(onUpdated);
        void scroll(id);
      };
      browser.tabs.onUpdated.addListener(onUpdated);
      return;
    }
    case 'frame:id':
      return sender.frameId ?? 0;
    case 'frame:hello':
      if (sender.tab?.id !== undefined && sender.frameId !== undefined) {
        await browser.tabs.sendMessage(sender.tab.id, { type: 'frame:hello', nonce: msg.nonce, frameId: sender.frameId }, { frameId: msg.to });
      }
      return;
    case 'frame:send':
      if (sender.tab?.id === undefined) return;
      return browser.tabs.sendMessage(sender.tab.id, msg.msg, { frameId: msg.frameId });
    case 'palette:relay':
      // A key pressed inside an iframe: show the palette in the top frame instead.
      if (sender.tab?.id !== undefined) {
        await browser.tabs.sendMessage(sender.tab.id, { type: 'palette:open', scope: msg.scope, where: msg.where }, { frameId: 0 });
      }
      return;
  }
}

/**
 * Chrome runs content scripts only in pages loaded after the install, so tabs that are already
 * open would stay deaf until reloaded. Firefox does this by itself.
 */
async function runInOpenTabs(): Promise<void> {
  const files = browser.runtime.getManifest().content_scripts?.flatMap((c) => c.js ?? []) ?? [];
  const tabs = await browser.tabs.query({ url: ['http://*/*', 'https://*/*', 'file:///*'] });
  await Promise.allSettled(
    tabs
      // Unloaded tabs get the script when they load again.
      .filter((t) => t.id !== undefined && !t.discarded)
      .map((t) => browser.scripting.executeScript({ target: { tabId: t.id!, allFrames: true }, files: files as [], injectImmediately: true })),
  );
}

export default defineBackground(() => {
  if (!import.meta.env.FIREFOX) {
    browser.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
      // Scripts from before 0.2 never let go of the page, so those tabs keep theirs until reloaded.
      const old = reason === 'update' && /^0\.1\./.test(previousVersion ?? '');
      if ((reason === 'install' || reason === 'update') && !old) void runInOpenTabs();
    });
  }

  const touch = async (tabId: number) => {
    await loadMru();
    const i = mru.indexOf(tabId);
    if (i !== -1) mru.splice(i, 1);
    mru.unshift(tabId);
    if (mru.length > 200) mru.length = 200;
    saveMru();
  };
  browser.tabs.onActivated.addListener(({ tabId }) => touch(tabId));
  // Switching windows changes the tab you're looking at without activating anything.
  browser.windows?.onFocusChanged.addListener(async (windowId) => {
    if (windowId === browser.windows.WINDOW_ID_NONE) return;
    const [t] = await browser.tabs.query({ active: true, windowId });
    if (t?.id !== undefined) await touch(t.id);
  });
  browser.tabs.onRemoved.addListener(async (tabId) => {
    await loadMru();
    const i = mru.indexOf(tabId);
    if (i !== -1) mru.splice(i, 1);
    saveMru();
  });

  browser.commands?.onCommand.addListener(async (command) => {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    if (command === 'tab-next') await tabOp('next', 1, tab);
    else if (command === 'tab-prev') await tabOp('prev', 1, tab);
    else if (command === 'toggle-site') await toggleSiteFor(tab);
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
