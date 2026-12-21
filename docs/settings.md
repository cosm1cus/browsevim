# Settings

[← Docs](README.md) · [Keys](keys.md) · [Features](features.md) · **Settings** · [Development](development.md)

Open them from the extension's menu (*Options*) or map `settings.open` to a key. Changes save as you type, apply to open tabs at once, and sync through your browser account.

<img src="img/settings.png" width="720" alt="The settings page">

- [General](#general)
- [Remap keys](#remap-keys)
- [Site rules](#site-rules)
- [Global shortcuts](#global-shortcuts)
- [Backup](#backup)

## General

| Setting | What it does |
| --- | --- |
| Search engine | Google, DuckDuckGo, Bing, Kagi, Brave, or your own URL with `%s` for the query. Used by the palette and by `s` in visual mode. |
| Scroll step | How far <kbd>j</kbd> / <kbd>k</kbd> scroll, in pixels. |
| Smooth scrolling | Eased scrolling instead of jumps. |
| Hint letters | The letters labels are made of; the first ones are used most, so put your strongest fingers first. |
| New tab page | Use the palette as the new tab page. |
| Start typing right away | Takes the cursor from the address bar into the palette on a new tab. |
| Panel theme | Match the page, light or dark. Hint labels always contrast with it. |

## Remap keys

Mappings go into a text box, one per line, on top of the defaults. Command names are in [Keys → All commands](keys.md#all-commands).

```vim
" comments start with " or #
map <Space>f hints.newtab
map <C-d> scroll.halfDown
unmap x
unmapAll          " start from nothing
```

Keys are written vim-style: `j`, `G`, `gg`, `<Space>f`, `<C-d>` (Ctrl+D), `<Esc>`, `<CR>` (Enter). Mistakes are listed under the box with their line number.

## Site rules

One rule per line. A site alone turns browsevim off there; keys after it are handed to the site:

```
notion.so
linear.app j k
https://app.example.com/*
```

The built-in rules (Gmail, GitHub, Google Docs, Figma, Excalidraw, tldraw, music players) are listed on the page and can be turned off with *Built-in site rules*.

## Global shortcuts

The shortcuts that work on every page, including browser pages: the palette popup (`Ctrl+Shift+Space`) and previous / next tab (`Ctrl+Shift+,` / `Ctrl+Shift+.`). The browser owns them, so *Change shortcuts…* takes you to its own page.

## Backup

*Export settings* saves everything to a JSON file, *Import settings* loads one, *Reset to defaults* starts over.
