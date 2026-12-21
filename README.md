<p align="center">
  <img src="public/icon/128.png" width="96" alt="browsevim icon">
</p>

<h1 align="center">browsevim</h1>

<p align="center">
  <b>Modern, lightweight vim motions for Chromium and Firefox.</b><br>
  Hints, search, visual mode, marks and one palette for tabs, bookmarks and history.
</p>

<p align="center">
  <a href="https://github.com/cosm1cus/browsevim/actions/workflows/ci.yml"><img src="https://github.com/cosm1cus/browsevim/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-8b5cf6" alt="MIT license"></a>
  <a href="https://chromewebstore.google.com/detail/browsevim/boldjkffallbjhoecbffamlmiapcgdkl"><img src="https://img.shields.io/chrome-web-store/v/boldjkffallbjhoecbffamlmiapcgdkl?label=Chrome%20Web%20Store&logo=googlechrome&logoColor=white&color=7c3aed" alt="Chrome Web Store"></a>
  <img src="https://img.shields.io/badge/Chrome%20%2F%20Edge%20%2F%20Brave-116%2B-27272a?logo=googlechrome&logoColor=white" alt="Chromium 116+">
  <a href="https://addons.mozilla.org/firefox/addon/browsevim/"><img src="https://img.shields.io/amo/v/browsevim?label=Firefox%20Add-ons&logo=firefoxbrowser&logoColor=white&color=7c3aed" alt="Firefox Add-ons"></a>
  <img src="https://img.shields.io/badge/Firefox-140%2B-27272a?logo=firefoxbrowser&logoColor=white" alt="Firefox 140+">
  <img src="https://img.shields.io/badge/content%20script-~90%20KB-27272a" alt="about 90 KB">
  <a href="https://ko-fi.com/cosm1cus"><img src="https://img.shields.io/badge/Ko--fi-support-7c3aed?logo=kofi&logoColor=white" alt="Support on Ko-fi"></a>
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/browsevim/boldjkffallbjhoecbffamlmiapcgdkl"><img src="https://img.shields.io/badge/Add_to_Chrome-free-7c3aed?style=for-the-badge&logo=googlechrome&logoColor=white" width="270" alt="Add to Chrome — free"></a>
  &nbsp;
  <a href="https://addons.mozilla.org/firefox/addon/browsevim/"><img src="https://img.shields.io/badge/Add_to_Firefox-free-ff7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white" width="272" alt="Add to Firefox — free"></a>
</p>
<p align="center"><sub>Works in Chrome, Edge, Brave, Arc and other Chromium browsers, and in Firefox (desktop and Android).</sub></p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/browsevim/boldjkffallbjhoecbffamlmiapcgdkl"><img src="store/assets/screenshot-1-hints.png" width="860" alt="Link hints on a page"></a>
</p>

## Highlights

- **Hints with search.** Press `f`, then type a label, or press `/` (or start with Shift) and type part of the element's text. Hints also cover cursor-pointer `div`s, open and closed shadow DOM, and iframes (cross-origin and nested ones too). `<Space>f` opens several links in background tabs without leaving hint mode.
- **Which-key.** After a prefix (`g`, `y`, `Space`) a panel shows what can follow. `?` shows every key.
- **Vim search.** `/` highlights matches as you type, Enter keeps them, `n`/`N` jump between them and Esc clears them. It's smartcase, searches inside shadow DOM and iframes in page order, and never inserts `<mark>` elements (it uses the CSS Custom Highlight API).
- **Visual mode.** `v` selects text with vim motions. It starts from your mouse selection, from the last `/` match, or from a hint on any paragraph. Then use `w e b`, `j k`, `0 $`, `{ }`, `iw`, `ip`, `n`/`N` and `o`, `y` to copy or `s` to search the web. `V` selects whole lines. Words work the same on every OS and in any script (Cyrillic included).
- **One palette.** Tabs, bookmarks, history, URLs, web search and commands (`o`, `O`, `t`, `b`, `:`). It's also the new tab page (it can be turned off).
- **Marks.** `ma` remembers the scroll position on this page, `` `a `` goes back to it; capital letters (`mA`) work across pages and tabs. ``` `` ``` returns to where you were before the last jump (`gg`, `G`, search, marks). On a Ukrainian layout `'` works as well as `` ` ``.
- **`^` that remembers.** The last-used tab order survives the browser putting the extension's background to sleep.
- **Scrolling that finds the right container.** Works in Gmail-, Slack- and Notion-style inner scroll areas, with smooth easing.
- **Layout-independent.** Motions work with a Ukrainian (or any non-Latin) layout active.
- **Gets out of the way.** Gmail and GitHub keep their own shortcuts. Docs, Figma and Excalidraw are left alone. With a video on screen (YouTube, Vimeo, Twitch) and on Spotify, YouTube Music and SoundCloud, Space plays and pauses. Esc leaves a text field but not a code editor's vim mode.
- **Settings that sync.** Remap keys in a vimrc-like text box, turn browsevim off or pass keys to particular sites, pick the search engine, hint letters, scroll step and panel theme. Changes apply to open tabs at once and sync through your browser account.
- **Small.** About 90 KB content script, no framework, no `unload` listeners (bfcache stays intact). The UI lives in a closed shadow root in the top layer.

## A closer look

<table>
  <tr>
    <td width="50%"><img src="store/assets/screenshot-2-search.png" alt="Vim search with highlighted matches"></td>
    <td width="50%"><img src="store/assets/screenshot-3-visual.png" alt="Visual mode selecting text"></td>
  </tr>
  <tr>
    <td align="center"><b>Search</b>: <code>/</code> highlights as you type, <code>n</code> / <code>N</code> jump</td>
    <td align="center"><b>Visual mode</b>: select text with <code>v</code>, <code>w</code>, <code>e</code>, <code>ip</code>…</td>
  </tr>
  <tr>
    <td width="50%"><img src="store/assets/screenshot-4-palette.png" alt="Palette with tabs, bookmarks and history"></td>
    <td width="50%"><img src="store/assets/screenshot-6-whichkey.png" alt="Which-key panel after g"></td>
  </tr>
  <tr>
    <td align="center"><b>Palette</b>: tabs, bookmarks, history and commands with <code>o</code></td>
    <td align="center"><b>Which-key</b>: after <code>g</code>, <code>y</code> or <code>Space</code> it shows what comes next</td>
  </tr>
</table>

## Install

- **Chrome, Edge, Brave, Arc:** [**install from the Chrome Web Store**](https://chromewebstore.google.com/detail/browsevim/boldjkffallbjhoecbffamlmiapcgdkl). In Edge, allow extensions from other stores when it asks.
- **Firefox:** [**install from Firefox Add-ons**](https://addons.mozilla.org/firefox/addon/browsevim/).

### Build from source

```sh
git clone https://github.com/cosm1cus/browsevim.git
cd browsevim
npm ci
npm run build          # Chromium → .output/chrome-mv3
npm run build:firefox  # Firefox  → .output/firefox-mv2
```

- **Chromium browsers:** `chrome://extensions` → turn on *Developer mode* → *Load unpacked* → pick `.output/chrome-mv3`.
- **Firefox:** `about:debugging` → *This Firefox* → *Load Temporary Add-on* → pick `.output/firefox-mv2/manifest.json`. It stays until Firefox restarts.

## Keys

Press `?` on any page to see them all. Every key can be remapped in the settings.

<table>
  <tr><th colspan="2" align="left">Scroll</th></tr>
  <tr><td nowrap><kbd>j</kbd> &nbsp;/&nbsp; <kbd>k</kbd></td><td>down / up</td></tr>
  <tr><td nowrap><kbd>h</kbd> &nbsp;/&nbsp; <kbd>l</kbd></td><td>left / right</td></tr>
  <tr><td nowrap><kbd>d</kbd> &nbsp;/&nbsp; <kbd>u</kbd></td><td>half page down / up</td></tr>
  <tr><td nowrap><kbd>g</kbd><kbd>g</kbd> &nbsp;/&nbsp; <kbd>G</kbd></td><td>top / bottom</td></tr>
  <tr><th colspan="2" align="left">Hints</th></tr>
  <tr><td nowrap><kbd>f</kbd></td><td>click or open an element</td></tr>
  <tr><td nowrap><kbd>F</kbd></td><td>open a link in a background tab</td></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>f</kbd></td><td>open several links</td></tr>
  <tr><td nowrap><kbd>y</kbd><kbd>f</kbd></td><td>copy a link</td></tr>
  <tr><td nowrap><kbd>g</kbd><kbd>i</kbd></td><td>focus a text field</td></tr>
  <tr><th colspan="2" align="left">Search and select</th></tr>
  <tr><td nowrap><kbd>/</kbd></td><td>search the page</td></tr>
  <tr><td nowrap><kbd>n</kbd> &nbsp;/&nbsp; <kbd>N</kbd></td><td>next / previous match</td></tr>
  <tr><td nowrap><kbd>v</kbd> &nbsp;/&nbsp; <kbd>V</kbd></td><td>select text / whole lines</td></tr>
  <tr><th colspan="2" align="left">Page</th></tr>
  <tr><td nowrap><kbd>H</kbd> &nbsp;/&nbsp; <kbd>L</kbd></td><td>back / forward</td></tr>
  <tr><td nowrap><kbd>r</kbd></td><td>reload</td></tr>
  <tr><td nowrap><kbd>g</kbd><kbd>u</kbd> &nbsp;/&nbsp; <kbd>g</kbd><kbd>U</kbd></td><td>up the URL path / site root</td></tr>
  <tr><td nowrap><kbd>]</kbd><kbd>]</kbd> &nbsp;/&nbsp; <kbd>[</kbd><kbd>[</kbd></td><td>next / previous page</td></tr>
  <tr><td nowrap><kbd>m</kbd>&nbsp;<i>x</i> &nbsp;/&nbsp; <kbd>`</kbd>&nbsp;<i>x</i></td><td>set / go to mark <i>x</i></td></tr>
  <tr><th colspan="2" align="left">Tabs</th></tr>
  <tr><td nowrap><kbd>K</kbd> &nbsp;/&nbsp; <kbd>J</kbd></td><td>next / previous tab</td></tr>
  <tr><td nowrap><kbd>g</kbd><kbd>0</kbd> &nbsp;/&nbsp; <kbd>g</kbd><kbd>$</kbd></td><td>first / last tab</td></tr>
  <tr><td nowrap><kbd>^</kbd></td><td>last used tab</td></tr>
  <tr><td nowrap><kbd>x</kbd> &nbsp;/&nbsp; <kbd>X</kbd></td><td>close / reopen closed tab</td></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>d</kbd> &nbsp;/&nbsp; <kbd>Space</kbd><kbd>p</kbd></td><td>duplicate / pin tab</td></tr>
  <tr><th colspan="2" align="left">Open</th></tr>
  <tr><td nowrap><kbd>o</kbd> &nbsp;/&nbsp; <kbd>O</kbd></td><td>open a URL, bookmark or history entry (<kbd>O</kbd>: in a new tab)</td></tr>
  <tr><td nowrap><kbd>t</kbd></td><td>new tab</td></tr>
  <tr><td nowrap><kbd>b</kbd></td><td>switch tab</td></tr>
  <tr><td nowrap><kbd>:</kbd></td><td>command palette</td></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>h</kbd> &nbsp;/&nbsp; <kbd>Space</kbd><kbd>b</kbd></td><td>search history / bookmarks</td></tr>
  <tr><th colspan="2" align="left">Copy</th></tr>
  <tr><td nowrap><kbd>y</kbd><kbd>y</kbd></td><td>page URL</td></tr>
  <tr><td nowrap><kbd>y</kbd><kbd>m</kbd></td><td>Markdown link <code>[title](url)</code></td></tr>
  <tr><td nowrap><kbd>y</kbd><kbd>t</kbd></td><td>page title</td></tr>
  <tr><th colspan="2" align="left">Modes</th></tr>
  <tr><td nowrap><kbd>i</kbd></td><td>pass keys to the page (<kbd>Esc</kbd> exits)</td></tr>
  <tr><td nowrap><kbd>?</kbd></td><td>show all keys</td></tr>
</table>

## Visual mode

| Key | In caret / visual mode |
| --- | --- |
| `h` `l` `j` `k` | character / line (j and k keep the column) |
| `w` `e` `b` (`W` `E` `B`) | word start / end / back (blank-separated words) |
| `0` `^` `$` | start of line, first word, end of line |
| `{` `}` `gg` `G` | paragraph back / forward, start / end of page |
| `n` `N` `/` | jump to search matches; `/` searches and moves there |
| `v` `V` | caret ↔ visual, visual ↔ whole lines |
| `iw` `aw` `ip` | select word, word and blank, paragraph |
| `o` | jump to the other end of the selection |
| `y` / `s` | copy and exit / search the web in a new tab |
| `Esc` | visual → caret → normal mode; a mouse click also exits |

The selection is the browser's own, so `Ctrl+C` and the page's own selection features work too.

## Settings

Open them from the extension's menu (*Options*) or bind `settings.open` to a key. Key mappings are applied on top of the defaults:

```vim
" comments start with " or #
map <Space>f hints.newtab
map <C-d> scroll.halfDown
unmap x
unmapAll          " start from nothing
```

Site rules, one per line. A site alone turns browsevim off there; keys after it are handed to the site:

```
notion.so
linear.app j k
https://app.example.com/*
```

## New tab page

The new tab page is the palette with a clock: start typing to search tabs, bookmarks and history, or type a URL. Browsers put the cursor in the address bar on a new tab. With *Start typing right away* on (the default), browsevim reopens the page so the cursor lands in the palette instead; the address bar then shows the page's own address. Turn *New tab page* off in the settings to get the browser's own page back. In Firefox, also pick it again in Settings → Home → New tabs.

## Iframes

Hints and search cover the whole page, iframes included. The top frame shows them, and each iframe reports what's inside it. Frames talk only through the extension's background, addressed by frame id, so the page can't read or fake those messages. If you press `f` or `/` while an iframe has focus, the top frame takes the keyboard. Scrolling and visual mode stay in the frame you're in.

## Browser pages (`chrome://`, the Web Store)

Browsers don't let any extension run scripts on these pages, so single-key motions can't work there. Global shortcuts still do:

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+Space` | Palette in a popup (tabs, bookmarks, history, URL / search) |
| `Ctrl+Shift+,` / `Ctrl+Shift+.` | Previous / next tab |

Alt-based defaults were avoided on purpose: tiling window managers usually own Alt. You can change them at `chrome://extensions/shortcuts` (Firefox: `about:addons` → ⚙ → *Manage Extension Shortcuts*).

## Develop

```sh
npm install
npm run dev            # Chromium with hot reload
npm run dev:firefox    # Firefox
npm run build          # .output/chrome-mv3
npm run build:firefox  # .output/firefox-mv2
npm run compile        # type-check
npm test               # unit tests (vitest)
npm run test:e2e       # build, then drive the extension in Chromium (Playwright)
npm run test:firefox   # build for Firefox, then drive it in Firefox (Playwright)
```

The e2e runs use Playwright's own browsers (`npx playwright-core install chromium firefox` once).

- `test:e2e` loads `.output/chrome-mv3` into a fresh profile, runs ~65 checks against `tests/e2e/playground.html` and a page with nested cross-origin iframes, and leaves screenshots in `tests/e2e/shots/`. Add `--headed` (`node tests/e2e/run.mjs --headed`) to watch it.
- `test:firefox` installs `.output/firefox-mv2` as a temporary add-on through Firefox's remote debugging protocol (as `web-ext` does) and runs the main checks there. Playwright can't open `moz-extension://` pages, so the settings and new tab pages are checked through the background page.

## Layout

```
src/entrypoints/  background.ts (tabs, history, palette data) · content.ts (mode + key routing)
src/core/         keys, keymap/dispatcher, commands, scroll, dom helpers, text motions, fuzzy, site rules
src/ui/           shadow-root host, styles, hints, find, visual mode, marks, frames, palette, which-key/help, status/toast
src/entrypoints/popup/  the palette as a toolbar popup (Ctrl+Shift+Space)
src/entrypoints/newtab/  the new tab page
src/entrypoints/options/  the settings page
store/            store listing texts, icon source, screenshot and promo generators
tests/unit/       vitest: keys, dispatcher, labels, fuzzy, settings parsers, text motions
tests/e2e/        Playwright runs against the built extension (Chromium and Firefox)
```

## Publishing

[store/listing.md](store/listing.md) has everything the Chrome Web Store and addons.mozilla.org ask for:

- the description;
- permission justifications;
- privacy answers;
- notes for reviewers.

The privacy policy is [PRIVACY.md](PRIVACY.md).

```sh
npm run zip            # .output/browsevim-<version>-chrome.zip
npm run zip:firefox    # .output/browsevim-<version>-firefox.zip + -sources.zip for AMO
node store/make-icons.mjs    # public/icon/*.png from store/icon.svg
node store/make-assets.mjs   # store/assets/: screenshots and promo tiles (needs npm run build first)
```

### Building from source (for add-on reviewers)

Node.js 20 or newer (built with Node 24 and npm 11):

```sh
npm ci
npm run zip:firefox
```

The add-on is in `.output/firefox-mv2` and zipped as `.output/browsevim-<version>-firefox.zip`. [WXT](https://wxt.dev) bundles and minifies `src/` with Vite. The build is reproducible: the same sources give the same files, byte for byte. There's no remote code, and no runtime dependencies besides WXT's browser API wrapper.

## Support

browsevim is free, with no ads and no tracking, and it stays that way. If it saves you a few clicks a day, you can [buy me a coffee on Ko-fi](https://ko-fi.com/cosm1cus). Bug reports and ideas in [issues](https://github.com/cosm1cus/browsevim/issues) help just as much.

## License

[MIT](LICENSE)
