# Features

[← Docs](README.md) · [Keys](keys.md) · **Features** · [Settings](settings.md) · [Development](development.md)

- [Hints](#hints)
- [Search](#search)
- [Visual mode](#visual-mode)
- [Palette and new tab page](#palette-and-new-tab-page)
- [Marks](#marks)
- [Tabs](#tabs)
- [Scrolling](#scrolling)
- [Which-key and help](#which-key-and-help)
- [Any keyboard layout](#any-keyboard-layout)
- [Sites with their own shortcuts](#sites-with-their-own-shortcuts)
- [Videos and music](#videos-and-music)
- [Iframes and shadow DOM](#iframes-and-shadow-dom)
- [Browser pages](#browser-pages)
- [Small and private](#small-and-private)

## Hints

<img src="../store/assets/screenshot-1-hints.png" width="720" alt="Link hints on a page">

<kbd>f</kbd> puts a short label on everything you can click: links, buttons, fields, checkboxes, and `div`s that only look clickable (`cursor: pointer`). Type the label to click it. <kbd>F</kbd> opens a link in a background tab, <kbd>y</kbd><kbd>f</kbd> copies it.

You don't have to read labels. Press `/` (or start with a capital letter) and type part of the element's text; the matches are numbered, so `1`–`9` or `Enter` picks one.

<kbd>Space</kbd><kbd>f</kbd> opens several links in background tabs, in order, without leaving hint mode. <kbd>g</kbd><kbd>i</kbd> jumps into the first text field (`2gi` the second).

`javascript:` links can't open in a tab, so <kbd>F</kbd> clicks them instead.

## Search

<img src="../store/assets/screenshot-2-search.png" width="720" alt="Vim search with highlighted matches">

<kbd>/</kbd> highlights matches as you type. It's smartcase: lowercase finds any case, a capital letter makes it exact. `Enter` keeps the highlights and lands on the match; if the match is a link or a button, it gets focus, so `Enter` again opens it. <kbd>n</kbd> / <kbd>N</kbd> jump between matches, <kbd>Esc</kbd> clears them.

Search covers shadow DOM and iframes, in page order. It never changes the page: matches are drawn with the CSS Custom Highlight API, not `<mark>` elements, so pages don't break and nothing is left behind.

## Visual mode

<img src="../store/assets/screenshot-3-visual.png" width="720" alt="Visual mode selecting text">

<kbd>v</kbd> selects text with vim motions. It starts from your mouse selection, from the last `/` match, or from a hint on any paragraph. Then move with `w e b`, `j k`, `0 $`, `{ }`, select `iw` / `ip`, jump with `n` / `N`, swap ends with `o`. `y` copies, `s` searches the web for the selection. <kbd>V</kbd> selects whole lines.

Words work the same on every OS and in any script, Cyrillic included. The selection is the browser's own, so `Ctrl+C` and the page's own selection features keep working. All keys are in [Keys → Visual mode](keys.md#visual-mode).

## Palette and new tab page

<img src="../store/assets/screenshot-4-palette.png" width="720" alt="Palette with tabs, bookmarks and history">

One palette for tabs, bookmarks, history, URLs, web search and commands: <kbd>o</kbd> opens here, <kbd>O</kbd> in a new tab, <kbd>t</kbd> in a new tab, <kbd>b</kbd> switches tabs, <kbd>:</kbd> runs a command, <kbd>Space</kbd><kbd>h</kbd> / <kbd>Space</kbd><kbd>b</kbd> search history and bookmarks. Results are fuzzy-matched; `Tab` switches the scope.

The palette is also the new tab page, with a clock: start typing to search, or type a URL. Browsers put the cursor in the address bar on a new tab. With *Start typing right away* on (the default), browsevim reopens the page so the cursor lands in the palette; the address bar then shows the page's own address. Turn *New tab page* off in the settings to get the browser's page back. In Firefox, also pick it again in Settings → Home → New tabs.

<img src="../store/assets/screenshot-5-newtab.png" width="720" alt="The new tab page">

`Ctrl+Shift+Space` opens the palette as a popup from anywhere, browser pages included.

## Marks

<kbd>m</kbd><kbd>a</kbd> remembers the scroll position on this page, <kbd>`</kbd><kbd>a</kbd> goes back to it. Capital letters (`mA`) are global: they work across pages and tabs and switch to the right tab. <kbd>`</kbd><kbd>`</kbd> returns to where you were before the last jump (`gg`, `G`, search, marks). On a Ukrainian layout <kbd>'</kbd> works as well as <kbd>`</kbd>.

## Tabs

<kbd>K</kbd> / <kbd>J</kbd> move between tabs, <kbd>g</kbd><kbd>0</kbd> / <kbd>g</kbd><kbd>$</kbd> go to the first and last, <kbd>x</kbd> closes and <kbd>X</kbd> reopens. <kbd>^</kbd> goes to the last used tab, and it remembers even after the browser puts the extension's background to sleep.

## Scrolling

<kbd>j</kbd> / <kbd>k</kbd> scroll whatever you're looking at: the page, or the inner scroll area of apps like Gmail, Slack and Notion (the one you last clicked wins). Scrolling is smooth by default; the step and smoothness are in the settings.

## Which-key and help

<img src="../store/assets/screenshot-6-whichkey.png" width="720" alt="Which-key panel after g">

After a prefix (<kbd>g</kbd>, <kbd>y</kbd>, <kbd>Space</kbd>, <kbd>]</kbd>, <kbd>[</kbd>) a panel shows what can follow, so you don't have to remember everything. <kbd>?</kbd> shows every key, including your own mappings.

## Any keyboard layout

Motions work with a Ukrainian (or any non-Latin) layout active: browsevim reads the physical key, so <kbd>о</kbd> scrolls like <kbd>j</kbd>. Text you type into search and hints stays as typed, so you can search Cyrillic pages.

## Sites with their own shortcuts

Built-in rules keep sites' own keys working:

- **Gmail:** its own j/k/o/u/e/r/a/c/x/s/#, g-sequences and `/` search.
- **GitHub:** `t` file finder, `s` and `/` search, `.` github.dev, `w` branches.
- **Google Docs, Sheets, Slides, Figma, Excalidraw, tldraw:** browsevim stays off entirely.
- **Spotify, YouTube Music, SoundCloud, Apple Music:** Space plays and pauses.

You can turn the built-in rules off and add your own: see [Settings → Site rules](settings.md#site-rules). <kbd>i</kbd> hands every key to the page until <kbd>Esc</kbd>. <kbd>Esc</kbd> in a text field leaves it, except in code editors with their own vim mode.

## Videos and music

When a video is on screen (YouTube, Vimeo, Twitch, a video in an article) or audio is playing, <kbd>Space</kbd> goes to the player and plays or pauses. Scroll the video out of view and <kbd>Space</kbd> sequences work again.

## Iframes and shadow DOM

Hints and search cover the whole page, iframes included (cross-origin and nested ones too), and open and closed shadow DOM. The top frame shows them, and each iframe reports what's inside it. Frames talk only through the extension's background, addressed by frame id, so the page can't read or fake those messages. If you press <kbd>f</kbd> or <kbd>/</kbd> while an iframe has focus, the top frame takes the keyboard. Scrolling and visual mode stay in the frame you're in.

## Browser pages

Browsers don't let any extension run scripts on their own pages (`chrome://`, `about:`, the Chrome Web Store, addons.mozilla.org), so single-key motions can't work there. The [global shortcuts](keys.md#global-shortcuts) still do.

## Small and private

- About 90 KB content script, no framework.
- No `unload` listeners, so the browser's back/forward cache keeps working.
- The UI lives in a closed shadow root in the top layer: pages can't restyle or read it.
- No data leaves your browser; settings sync through your browser account. See the [privacy policy](../PRIVACY.md).
