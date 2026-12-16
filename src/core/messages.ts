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
  | { type: 'activate'; tabId: number; windowId?: number; closeSender?: boolean }
  | { type: 'palette:initial' }
  | { type: 'palette:search'; query: string }
  | { type: 'palette:relay'; scope: string; where: OpenWhere }
  | { type: 'reload'; bypassCache: boolean }
  | { type: 'options' }
  | { type: 'mark:jump'; mark: MarkData }
  | { type: 'frame:id' }
  | { type: 'frame:hello'; nonce: string; to: number }
  | { type: 'frame:send'; frameId: number; msg: FrameMsg };

/** Between the content scripts of one tab's frames (relayed by the background). */
export type FrameMsg =
  | { type: 'frame:hello'; nonce: string; frameId: number }
  | { type: 'run'; what: 'hints'; action: 'open' | 'newtab' | 'copy' | 'multi' }
  | { type: 'run'; what: 'find' | 'clearFind' | 'help' }
  | { type: 'run'; what: 'findNext'; delta: number }
  | { type: 'hints:collect'; action: string }
  | { type: 'hints:activate'; index: number; action: string }
  | { type: 'find:search'; query: string }
  | { type: 'find:show'; index: number }
  | { type: 'find:clear' }
  | { type: 'find:focus' };

/** A global mark (A–Z): a page and where it was scrolled to. */
export interface MarkData {
  url: string;
  x: number;
  y: number;
  path: string;
}

export function send<T = unknown>(msg: Request): Promise<T> {
  return browser.runtime.sendMessage(msg) as Promise<T>;
}
