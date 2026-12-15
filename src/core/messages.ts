import { browser } from 'wxt/browser';

export type TabOp = 'next' | 'prev' | 'first' | 'last' | 'close' | 'restore' | 'duplicate' | 'pin' | 'previous-used';
export type OpenWhere = 'current' | 'newtab' | 'background';

export interface PaletteItemData {
  kind: 'tab' | 'history' | 'bookmark';
  title: string;
  url: string;
  tabId?: number;
  windowId?: number;
  lastAccessed?: number;
  visits?: number;
}

export type Request =
  | { type: 'tab'; op: TabOp; count?: number }
  | { type: 'open'; url: string; where: OpenWhere }
  | { type: 'activate'; tabId: number; windowId?: number }
  | { type: 'palette:initial' }
  | { type: 'palette:search'; query: string }
  | { type: 'palette:relay'; scope: string; where: OpenWhere }
  | { type: 'reload'; bypassCache: boolean }
  | { type: 'options' };

export function send<T = unknown>(msg: Request): Promise<T> {
  return browser.runtime.sendMessage(msg) as Promise<T>;
}
