# browsevim

Modern, lightweight vim motions for Chromium and Firefox.

- **Hints with search.** Press `f`, then type a label, or press `/` (or start with Shift) and type part of the element's text. Hints also cover cursor-pointer `div`s and open and closed shadow DOM.
- **Which-key.** After a prefix (`g`, `y`, `Space`) a panel shows what can follow. `?` shows every key.
- **Vim search.** `/` highlights matches as you type, Enter keeps them, `n`/`N` jump between them and Esc clears them. It's smartcase and never inserts `<mark>` elements (it uses the CSS Custom Highlight API).
- **One palette.** Tabs, bookmarks, history, URLs, web search and commands (`o`, `O`, `t`, `b`, `:`).
- **Scrolling that finds the right container.** Works in Gmail-, Slack- and Notion-style inner scroll areas, with smooth easing.
- **Layout-independent.** Motions work with a Ukrainian (or any non-Latin) layout active.
- **Gets out of the way.** Gmail and GitHub keep their own shortcuts. Docs, Figma and Excalidraw are left alone. Esc leaves a text field but not a code editor's vim mode.
- **Small.** About 50 KB content script, no framework, no `unload` listeners (bfcache stays intact). The UI lives in a closed shadow root in the top layer.

## Develop

```sh
npm install
npm run dev            # Chromium with hot reload
npm run dev:firefox    # Firefox
npm run build          # .output/chrome-mv3
npm run build:firefox  # .output/firefox-mv2
npm run compile        # type-check
```

To load a build by hand, use `chrome://extensions` → Developer mode → *Load unpacked* → `.output/chrome-mv3`. In Firefox, use `about:debugging` → *Load Temporary Add-on* → `.output/firefox-mv2/manifest.json`.

## Layout

```
src/entrypoints/  background.ts (tabs, history, palette data) · content.ts (mode + key routing)
src/core/         keys, keymap/dispatcher, commands, scroll, dom helpers, fuzzy, site rules
src/ui/           shadow-root host, styles, hints, find, palette, which-key/help, status/toast
src/entrypoints/popup/  the palette as a toolbar popup (Ctrl+Shift+Space)
```

## Internal pages (`chrome://`, the new tab page, the Web Store)

Browsers don't let any extension run scripts on these pages, so single-key motions can't work there. Global shortcuts still do:

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+Space` | Palette in a popup (tabs, bookmarks, history, URL / search) |
| `Ctrl+Shift+,` / `Ctrl+Shift+.` | Previous / next tab |

Alt-based defaults were avoided on purpose: tiling window managers usually own Alt. You can change them at `chrome://extensions/shortcuts` (Firefox: `about:addons` → ⚙ → *Manage Extension Shortcuts*).
