# browsevim privacy policy

*Last updated: 22 December 2026*

browsevim is a browser extension that adds vim-style keyboard navigation to web pages. It has no server, no account, no analytics and no tracking. **Nothing you do is sent to the developer or to anyone else.**

## What it reads, and why

All of this stays inside your browser.

| Data | Why | Where it goes |
|---|---|---|
| Open tabs (titles and addresses) | Switching tabs from the palette, tab commands, going back to the last used tab | Nowhere. Read when you use these features. |
| Browsing history and bookmarks | Searching them from the palette | Nowhere. Searched when you type in the palette. |
| Recently closed tabs | Reopening a closed tab | Nowhere. |
| The content of the page you're on | Finding links and buttons to label, searching text, selecting text | Nowhere. Read on the page, when you press a key. |

## What it stores

| Data | Stored in | Notes |
|---|---|---|
| Your settings (key mappings, site rules, search engine, theme…) | Browser sync storage | If you sign in to your browser and turn sync on, your browser (Google or Mozilla) syncs them between your devices, like any extension setting. |
| Marks you set (`ma`, `mA`): a page address and a scroll position | Local extension storage | Only on this device. Kept for the 300 most recent pages. Remove them by removing the extension. |
| The order you last used tabs in | Session storage | Cleared when the browser closes. |

## What it sends

Only what you ask for, and only as ordinary browsing:

- When you search the web from the palette or from visual mode, the search engine you picked in the settings opens in a tab with your query, as if you had typed it into the address bar.
- When you copy a link or text, it goes to your clipboard.

browsevim makes no network requests of its own, loads no remote code and contains no third-party libraries that do.

## Permissions

- **Access to all websites.** Keys must work on every page you visit. The extension reads pages only to respond to your keys and never sends their content anywhere.
- **Tabs, history, bookmarks, sessions.** For the palette and tab commands described above.
- **Storage.** For settings, marks and tab order.
- **Scripting (Chromium only).** To start working in tabs that were already open when browsevim is installed or updated. It only runs browsevim's own packaged script.
- **Clipboard (write).** For the copy commands. browsevim never reads your clipboard.

## Changes and contact

If this policy changes, the new version will be published here with a new date. Questions: open an issue at <https://github.com/cosm1cus/browsevim/issues>.
