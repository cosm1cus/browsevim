# Store submission kit

Everything to paste into the Chrome Web Store dashboard and addons.mozilla.org (AMO).

Files:

- Packages: `npm run zip` and `npm run zip:firefox`, which write to `.output/`.
- Images: `store/assets/`, made by `node store/make-assets.mjs`.
- Icon source: `store/icon.svg`, rendered by `node store/make-icons.mjs`.

## Before the first upload

- **Privacy policy URL:** https://github.com/cosm1cus/browsevim/blob/master/PRIVACY.md (contact: the repository's issues).
- **Version.** The packages use `package.json` → `version` (now `0.2.0`). Each new upload needs a higher number.
- **Firefox add-on ID.** `{1575f907-5cfe-4319-a439-39d966b10103}` in `wxt.config.ts` is permanent once uploaded: keep it.

---

## Common text

**Name:** browsevim

**Summary** (Chrome: 132 characters max. Comes from the manifest description, so change it in `wxt.config.ts`):

> Modern, lightweight vim motions for the browser

A longer alternative, if you want to change the manifest:

> Browse with vim keys: hints to click anything, / search, visual mode, marks and one palette for tabs, history and bookmarks.

**Description:**

```
Browse the web from the keyboard with vim motions — fast, modern and out of your way.

HINTS
Press f and every link, button and field gets a short label. Type it to click. Or type part of the text instead: "f /sign in" finds the Sign in button. Works in shadow DOM and inside iframes. Space f opens several links in background tabs at once. gh hovers to open menus.

SEARCH
/ highlights matches as you type, n and N jump between them, across iframes too. Smart case. The page itself is never modified.

VISUAL MODE
v selects text with vim motions (w e b, j k, 0 $, { }, iw, ip…). y copies it, s searches the web for it. Starts from your mouse selection, the last search match, or any paragraph you pick.

ONE PALETTE
o, t and b search open tabs, bookmarks, history and commands in one place. Type a URL to go there or anything else to search. It's also the new tab page (can be turned off).

AND
• j k d u gg G scroll the right thing — inner scroll areas included, smoothly
• J K x X ^ for tabs, H L for back and forward, yy to copy the URL
• Tab groups, move tabs between windows, close others, mute
• Split view in Chrome 155+: Space v or Space s opens a tab or link side by side
• Space i turns it off for a site; optional jk / kj to leave a text field
• Marks: ma to remember a spot, `a to come back; capital letters work across tabs
• Which-key: after g, y or Space a panel shows what can follow; ? shows every key
• Works with any keyboard layout, Cyrillic included
• Leaves Gmail, GitHub, Google Docs and Figma their own shortcuts; add your own site rules
• Remap anything in a vimrc-style settings box; settings sync with your browser

PRIVATE BY DESIGN
No account, no analytics, no network requests. Your history and bookmarks are searched locally and never leave your browser.

Global shortcuts (also on pages where extensions can't run): Ctrl+Shift+Space opens the palette, Ctrl+Shift+, and Ctrl+Shift+. switch tabs, Ctrl+Shift+U turns browsevim off or on for a site.
```

**Category:**

- Chrome: Productivity → Tools.
- Firefox: Tabs (a second one if offered: Other).

---

## Chrome Web Store: Privacy tab

**Single purpose:**

> browsevim lets people browse the web from the keyboard with vim-style keys: clicking links through hints, searching and selecting page text, scrolling, and finding and switching tabs, history and bookmarks through one keyboard palette (which also serves as the new tab page).

**Permission justifications:**

| Permission | Justification |
|---|---|
| `tabs` | Tab commands (next / previous / close / duplicate / pin / mute / move / group / split view, return to the last used tab) and listing open tabs in the palette so the user can switch to one by typing. |
| `history` | The palette searches the user's history when they type, so they can reopen a page from the keyboard. Searched locally, never sent anywhere. |
| `bookmarks` | The palette searches the user's bookmarks when they type. Searched locally, never sent anywhere. |
| `sessions` | The "reopen closed tab" command (X). |
| `storage` | Saves the user's settings (key mappings, site rules, search engine, theme), the marks they set, and the order of recently used tabs. |
| `clipboardWrite` | The copy commands: copy the page URL, a link (yf) or selected text (visual mode y). |
| `scripting` | When the extension is installed or updated, starts its own packaged content script in tabs that are already open, so the user doesn't have to reload them. No other script is ever injected. |
| Host permission (all sites) | The keys have to work on every page the user visits: the content script listens for key presses, labels clickable elements for hints, highlights search matches and moves the text selection. Page content is only read in response to the user's keys and is never transmitted. |

**Remote code:** No, I am not using remote code. All code is in the package. Nothing is loaded or evaluated at runtime.

**Data usage:** Check **Web history**. The palette reads history and marks store page addresses, even though nothing leaves the device. Declaring it is the safe reading of the policy. Leave everything else unchecked.

Then tick all three certifications:

- does not sell or transfer data to third parties;
- does not use or transfer it for unrelated purposes;
- does not use it for creditworthiness.

**Privacy policy URL:** https://github.com/cosm1cus/browsevim/blob/master/PRIVACY.md

**Notes for the reviewer** (Testing instructions):

```
No account or setup needed. Open any web page and press:
  f        – labels on links/buttons; type a label to click
  /        – search the page; Enter, then n / N
  v        – pick a paragraph, then w/e/b to select words, y to copy
  o        – palette: tabs, bookmarks, history
  ?        – list of all keys
The new tab page is the same palette; it can be turned off in the options page.
The extension makes no network requests.
```

---

## Firefox Add-ons (AMO)

**Description:** the common text without the split view line (Firefox doesn't have it), plus a last line `Source code: https://github.com/cosm1cus/browsevim`. The page has English (US) and Ukrainian versions: change both.

**Submitting:** "Continue" on the source code step can submit the version right away. If it does, add the release notes and the notes to reviewer afterwards: Manage Status & Versions → the version.

**Source code:** Yes, upload it. The add-on is bundled from TypeScript. `npm run zip:firefox` also writes `browsevim-<version>-sources.zip` to `.output/`: upload that.

**Notes to reviewer:**

```
Build: Node.js 20 or newer (built with Node 24, npm 11).
  npm ci
  npm run zip:firefox
The add-on is .output/firefox-mv2 (also zipped in .output/).
WXT (https://wxt.dev) bundles and minifies src/ with Vite; the build is reproducible (same files byte for byte). No remote code.
To try it: open any page and press f (hints), / (search), v (visual mode), o (palette), ? (all keys).
```

**Privacy policy:** paste the text of PRIVACY.md, or give its URL.

**License:** MIT (see LICENSE).

---

## Release notes

**0.2.0**

```
• Turn browsevim off or on for a site with one key (Space i or Ctrl+Shift+U), or keep only the keys you list
• Tab groups, moving tabs between windows, closing others, mute
• Split view in Chrome 155+: open a tab or a link side by side
• gh hovers over an element to open its menu
• Optional jk / kj to leave a text field (settings)
• Works right after the install in tabs that were already open (Chromium)
• Fixed: tab commands and the palette on Firefox for Android
```

As published on AMO:

```
• Turn browsevim off or on for a site with one key (Space i or Ctrl+Shift+U), or keep only the keys you list
• Tab groups, moving tabs between windows, closing others, mute
• gh hovers over an element to open its menu
• Optional jk / kj to leave a text field (settings)
• Your own mappings now win over the defaults they overlap with
• Firefox for Android: startup no longer relies on APIs that are missing there
```

---

## Images (`store/assets/`)

| File | Use |
|---|---|
| `screenshot-1-hints.png` … `screenshot-5-newtab.png` | 1280×800 screenshots. Chrome takes up to 5, AMO takes them all. |
| `promo-small-440x280.png` | Chrome: small promo tile (required) |
| `promo-marquee-1400x560.png` | Chrome: marquee (optional, used if featured) |
| `public/icon/128.png` | Store icon (both stores) |
