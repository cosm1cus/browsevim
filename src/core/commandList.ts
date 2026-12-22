// Static list of commands and default key mappings. Pure data, so the options page can show
// it without pulling in any page code.

import type { Group } from './keymap';

export interface CommandInfo {
  id: string;
  desc: string;
  group: Group;
}

export const COMMANDS: CommandInfo[] = [
  { id: 'scroll.down', desc: 'Scroll down', group: 'Scroll' },
  { id: 'scroll.up', desc: 'Scroll up', group: 'Scroll' },
  { id: 'scroll.left', desc: 'Scroll left', group: 'Scroll' },
  { id: 'scroll.right', desc: 'Scroll right', group: 'Scroll' },
  { id: 'scroll.halfDown', desc: 'Half page down', group: 'Scroll' },
  { id: 'scroll.halfUp', desc: 'Half page up', group: 'Scroll' },
  { id: 'scroll.pageDown', desc: 'Full page down', group: 'Scroll' },
  { id: 'scroll.pageUp', desc: 'Full page up', group: 'Scroll' },
  { id: 'scroll.top', desc: 'Top of page', group: 'Scroll' },
  { id: 'scroll.bottom', desc: 'Bottom of page', group: 'Scroll' },

  { id: 'hints.open', desc: 'Click / open an element', group: 'Hints' },
  { id: 'hints.newtab', desc: 'Open link in background tab', group: 'Hints' },
  { id: 'hints.copy', desc: 'Copy a link', group: 'Hints' },
  { id: 'hints.hover', desc: 'Hover over an element (opens menus)', group: 'Hints' },
  { id: 'hints.multi', desc: 'Open several links in background tabs', group: 'Hints' },
  { id: 'page.focusInput', desc: 'Focus text field (count = nth)', group: 'Hints' },

  { id: 'find.start', desc: 'Search in page', group: 'Find' },
  { id: 'find.next', desc: 'Next match', group: 'Find' },
  { id: 'find.prev', desc: 'Previous match', group: 'Find' },

  { id: 'visual.start', desc: 'Visual mode: select text', group: 'Visual' },
  { id: 'visual.line', desc: 'Visual line mode', group: 'Visual' },

  { id: 'page.back', desc: 'Back', group: 'Page' },
  { id: 'page.forward', desc: 'Forward', group: 'Page' },
  { id: 'page.reload', desc: 'Reload', group: 'Page' },
  { id: 'page.hardReload', desc: 'Reload, bypassing the cache', group: 'Page' },
  { id: 'page.up', desc: 'Go up the URL path', group: 'Page' },
  { id: 'page.root', desc: 'Go to site root', group: 'Page' },
  { id: 'page.next', desc: 'Next page', group: 'Page' },
  { id: 'mark.set', desc: 'Set a mark (a–z page, A–Z global)', group: 'Page' },
  { id: 'mark.jump', desc: 'Go to a mark (` again: back)', group: 'Page' },
  { id: 'page.prev', desc: 'Previous page', group: 'Page' },

  { id: 'tab.next', desc: 'Next tab', group: 'Tabs' },
  { id: 'tab.prev', desc: 'Previous tab', group: 'Tabs' },
  { id: 'tab.first', desc: 'First tab', group: 'Tabs' },
  { id: 'tab.last', desc: 'Last tab', group: 'Tabs' },
  { id: 'tab.mru', desc: 'Last used tab', group: 'Tabs' },
  { id: 'tab.close', desc: 'Close tab', group: 'Tabs' },
  { id: 'tab.restore', desc: 'Reopen closed tab', group: 'Tabs' },
  { id: 'tab.duplicate', desc: 'Duplicate tab', group: 'Tabs' },
  { id: 'tab.pin', desc: 'Pin / unpin tab', group: 'Tabs' },
  { id: 'tab.mute', desc: 'Mute / unmute tab', group: 'Tabs' },
  { id: 'tab.moveLeft', desc: 'Move tab left', group: 'Tabs' },
  { id: 'tab.moveRight', desc: 'Move tab right', group: 'Tabs' },
  { id: 'tab.newWindow', desc: 'Move tab to a new window', group: 'Tabs' },
  { id: 'tab.nextWindow', desc: 'Move tab to the next window', group: 'Tabs' },
  { id: 'tab.closeOthers', desc: 'Close other tabs', group: 'Tabs' },
  { id: 'tab.closeLeft', desc: 'Close tabs to the left', group: 'Tabs' },
  { id: 'tab.closeRight', desc: 'Close tabs to the right', group: 'Tabs' },
  { id: 'group.new', desc: 'Group this tab (count = with the next ones)', group: 'Tabs' },
  { id: 'group.join', desc: 'Join the group next to this tab', group: 'Tabs' },
  { id: 'group.leave', desc: 'Take tab out of its group', group: 'Tabs' },
  { id: 'group.close', desc: 'Close the whole group', group: 'Tabs' },

  { id: 'split.open', desc: 'Split view: open a tab or URL beside this one', group: 'Split' },
  { id: 'split.link', desc: 'Split view: open a link beside this page', group: 'Split' },
  { id: 'split.close', desc: 'Split view: separate the two tabs', group: 'Split' },

  { id: 'palette.open', desc: 'Open URL, bookmark, history', group: 'Open' },
  { id: 'palette.openNew', desc: 'Open … in new tab', group: 'Open' },
  { id: 'palette.newTab', desc: 'New tab', group: 'Open' },
  { id: 'palette.tabs', desc: 'Switch tab', group: 'Open' },
  { id: 'palette.commands', desc: 'Command palette', group: 'Open' },
  { id: 'palette.history', desc: 'Search history', group: 'Open' },
  { id: 'palette.bookmarks', desc: 'Search bookmarks', group: 'Open' },

  { id: 'copy.url', desc: 'Copy page URL', group: 'Clipboard' },
  { id: 'copy.markdown', desc: 'Copy Markdown link', group: 'Clipboard' },
  { id: 'copy.title', desc: 'Copy page title', group: 'Clipboard' },

  { id: 'mode.pass', desc: 'Pass keys to page (Esc exits)', group: 'Modes' },
  { id: 'site.toggle', desc: 'Turn browsevim off / on for this site', group: 'Modes' },
  { id: 'help', desc: 'Show all keys', group: 'Modes' },
  { id: 'settings.open', desc: 'Open browsevim settings', group: 'Modes' },
];

/** Every known id: a mapping for a command this browser lacks is no mistake (settings sync). */
export const COMMAND_IDS = new Set(COMMANDS.map((c) => c.id));

/** Firefox shows split views but doesn't let extensions create them, so it goes without. */
export const AVAILABLE_COMMANDS: CommandInfo[] = import.meta.env.FIREFOX ? COMMANDS.filter((c) => c.group !== 'Split') : COMMANDS;

/** [keys, command id], in the order they appear in help. */
export const DEFAULT_MAPPINGS: [string, string][] = [
  ['j', 'scroll.down'],
  ['k', 'scroll.up'],
  ['h', 'scroll.left'],
  ['l', 'scroll.right'],
  ['d', 'scroll.halfDown'],
  ['u', 'scroll.halfUp'],
  ['gg', 'scroll.top'],
  ['G', 'scroll.bottom'],
  ['f', 'hints.open'],
  ['F', 'hints.newtab'],
  ['yf', 'hints.copy'],
  ['<Space>f', 'hints.multi'],
  ['gh', 'hints.hover'],
  ['gi', 'page.focusInput'],
  ['/', 'find.start'],
  ['n', 'find.next'],
  ['N', 'find.prev'],
  ['v', 'visual.start'],
  ['V', 'visual.line'],
  ['H', 'page.back'],
  ['L', 'page.forward'],
  ['r', 'page.reload'],
  ['gu', 'page.up'],
  ['gU', 'page.root'],
  [']]', 'page.next'],
  ['[[', 'page.prev'],
  ['m', 'mark.set'],
  ['`', 'mark.jump'],
  ["'", 'mark.jump'],
  ['K', 'tab.next'],
  ['J', 'tab.prev'],
  ['g0', 'tab.first'],
  ['g$', 'tab.last'],
  ['^', 'tab.mru'],
  ['x', 'tab.close'],
  ['X', 'tab.restore'],
  ['<Space>d', 'tab.duplicate'],
  ['<Space>p', 'tab.pin'],
  ['<Space>m', 'tab.mute'],
  ['<<', 'tab.moveLeft'],
  ['>>', 'tab.moveRight'],
  ['W', 'tab.newWindow'],
  ['<Space>w', 'tab.nextWindow'],
  ['<Space>xo', 'tab.closeOthers'],
  ['<Space>xh', 'tab.closeLeft'],
  ['<Space>xl', 'tab.closeRight'],
  ['<Space>gn', 'group.new'],
  ['<Space>gj', 'group.join'],
  ['<Space>gl', 'group.leave'],
  ['<Space>gx', 'group.close'],
  ['<Space>v', 'split.open'],
  ['<Space>s', 'split.link'],
  ['<Space>u', 'split.close'],
  ['o', 'palette.open'],
  ['O', 'palette.openNew'],
  ['t', 'palette.newTab'],
  ['b', 'palette.tabs'],
  [':', 'palette.commands'],
  ['<Space>h', 'palette.history'],
  ['<Space>b', 'palette.bookmarks'],
  ['yy', 'copy.url'],
  ['ym', 'copy.markdown'],
  ['yt', 'copy.title'],
  ['i', 'mode.pass'],
  ['<Space>i', 'site.toggle'],
  ['?', 'help'],
];

export const PREFIX_LABELS: [string, string][] = [
  ['g', 'go to'],
  ['y', 'copy'],
  ['<Space>', 'leader'],
  ['<Space>g', 'tab group'],
  ['<Space>x', 'close tabs'],
  ['<', 'move tab left'],
  ['>', 'move tab right'],
  [']', 'next'],
  ['[', 'previous'],
];
