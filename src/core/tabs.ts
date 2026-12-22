// Tab groups, windows and split view, for the background script. Each function returns a message
// when it has something to tell the user, usually why nothing happened.

import { browser, type Browser } from 'wxt/browser';

type Tab = Browser.tabs.Tab;
type Note = string | void;

/** tabGroups.TAB_GROUP_ID_NONE and tabs.SPLIT_VIEW_ID_NONE. */
const NONE = -1;
const groupOf = (t: Tab) => t.groupId ?? NONE;
const splitOf = (t: Tab) => t.splitViewId ?? NONE;
const ids = (tabs: Tab[]) => tabs.map((t) => t.id!) as [number, ...number[]];

/** Pinned tabs stay. */
export async function closeTabs(tabs: Tab[]): Promise<Note> {
  const doomed = tabs.filter((t) => !t.pinned);
  if (!doomed.length) return 'No tabs to close there';
  await browser.tabs.remove(ids(doomed));
  return `Closed ${doomed.length} tab${doomed.length > 1 ? 's' : ''} · X reopens`;
}

export async function moveTab(tab: Tab, tabs: Tab[], by: number): Promise<Note> {
  // Pinned tabs come first and don't mix with the others.
  const zone = tabs.filter((t) => t.pinned === tab.pinned);
  const at = zone.findIndex((t) => t.id === tab.id);
  const to = zone[Math.max(0, Math.min(zone.length - 1, at + by))];
  if (to && to.id !== tab.id) await browser.tabs.move(tab.id!, { index: to.index });
}

export async function toNextWindow(tab: Tab): Promise<Note> {
  const wins = (await browser.windows.getAll({ windowTypes: ['normal'] })).filter((w) => w.incognito === tab.incognito);
  if (wins.length < 2) return "There's no other window";
  const next = wins[(wins.findIndex((w) => w.id === tab.windowId) + 1) % wins.length]!;
  await browser.tabs.move(tab.id!, { windowId: next.id, index: -1 });
  await browser.tabs.update(tab.id!, { active: true });
  await browser.windows.update(next.id!, { focused: true });
}

export async function groupOp(op: 'group' | 'group-join' | 'ungroup' | 'group-close', count: number, tab: Tab, tabs: Tab[]): Promise<Note> {
  if (!browser.tabs.group) return "This browser doesn't have tab groups";
  const i = tabs.findIndex((t) => t.id === tab.id);
  switch (op) {
    case 'group':
      await browser.tabs.group({ tabIds: ids(tabs.slice(i, i + count)), createProperties: { windowId: tab.windowId } });
      return;
    case 'group-join': {
      const groupId = [tabs[i - 1], tabs[i + 1]].map((t) => (t ? groupOf(t) : NONE)).find((g) => g !== NONE && g !== groupOf(tab));
      if (groupId === undefined) return 'No group next to this tab';
      await browser.tabs.group({ groupId, tabIds: tab.id! });
      return;
    }
    case 'ungroup':
      if (groupOf(tab) === NONE) return "This tab isn't in a group";
      await browser.tabs.ungroup(tab.id!);
      return;
    case 'group-close': {
      if (groupOf(tab) === NONE) return "This tab isn't in a group";
      const members = tabs.filter((t) => groupOf(t) === groupOf(tab));
      await browser.tabs.remove(ids(members));
      return `Closed a group of ${members.length} · X reopens`;
    }
  }
}

// ---------- split view (Chrome 155+) ----------

const NO_SPLIT = 'Split view needs Chrome 155 or newer';

async function otherPane(tab: Tab): Promise<Tab | undefined> {
  if (splitOf(tab) === NONE) return undefined;
  return (await browser.tabs.query({ windowId: tab.windowId })).find((t) => t.id !== tab.id && splitOf(t) === splitOf(tab));
}

/** Opens a URL beside the tab; if the tab is already split, in the other pane. */
export async function openInSplit(tab: Tab, url: string): Promise<Note> {
  if (!browser.tabs.createSplit) return NO_SPLIT;
  const other = await otherPane(tab);
  if (other) await browser.tabs.update(other.id!, { url, active: true });
  else await browser.tabs.create({ url, splitWithTabId: tab.id, openerTabId: tab.id });
}

/** Puts an open tab beside this one. */
export async function splitWithTab(tab: Tab, otherId: number): Promise<Note> {
  if (!browser.tabs.createSplit) return NO_SPLIT;
  if (otherId === tab.id) return 'Pick another tab to put beside this one';
  let other = await browser.tabs.get(otherId);
  if (splitOf(tab) !== NONE && splitOf(tab) === splitOf(other)) {
    await browser.tabs.update(otherId, { active: true });
    return;
  }
  if (splitOf(tab) !== NONE) return 'This tab is already in a split view';
  if (splitOf(other) !== NONE) return 'That tab is already in a split view';
  if (other.incognito !== tab.incognito) return "Private and normal tabs can't share a split view";
  // Both must be neighbours in one window, equally pinned and in the same group.
  if (other.windowId !== tab.windowId) await browser.tabs.move(otherId, { windowId: tab.windowId, index: -1 });
  if (other.pinned !== tab.pinned) await browser.tabs.update(otherId, { pinned: tab.pinned });
  other = await browser.tabs.get(otherId);
  if (groupOf(tab) !== groupOf(other)) {
    if (groupOf(tab) === NONE) await browser.tabs.ungroup(otherId);
    else await browser.tabs.group({ groupId: groupOf(tab), tabIds: otherId });
  }
  const [me, it] = await Promise.all([browser.tabs.get(tab.id!), browser.tabs.get(otherId)]);
  if (Math.abs(it.index - me.index) !== 1) await browser.tabs.move(otherId, { index: it.index < me.index ? me.index : me.index + 1 });
  const now = await browser.tabs.get(otherId);
  const mine = await browser.tabs.get(tab.id!);
  await browser.tabs.createSplit(now.index < mine.index ? [otherId, tab.id!] : [tab.id!, otherId]);
}

export async function unsplit(tab: Tab): Promise<Note> {
  if (!browser.tabs.unsplit) return NO_SPLIT;
  if (splitOf(tab) === NONE) return "This tab isn't in a split view";
  await browser.tabs.unsplit(splitOf(tab));
}
