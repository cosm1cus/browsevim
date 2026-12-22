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
| Leave a text field with | `Esc` only (the default), or also `jk`, `kj`, both, or `jj`, typed quickly. Needs a Latin keyboard layout. |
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

Your mapping wins over the defaults it overlaps with: after `map <Space>x tab.close`, the default `<Space>xo` is gone. The page notes each one.

Keys are written vim-style: `j`, `G`, `gg`, `<Space>f`, `<C-d>` (Ctrl+D), `<Esc>`, `<CR>` (Enter). Mistakes are listed under the box with their line number.

## Site rules

One rule per line; the first one that matches wins.

| Rule | What it does |
| --- | --- |
| `notion.so` | browsevim is off |
| `linear.app j k` | `j` and `k` go to the site, the rest works |
| `example.com only j k gg G f` | only these keys work; everything else goes to the site, `Esc` in text fields included (add `<Esc>` to keep it) |
| `docs.google.com on` | every key works; overrides a built-in rule |

`example.com` covers its subdomains, `example.com/docs` a part of the site, `https://app.example.com/*` exactly that address. After `only`, a prefix keeps everything under it: `only g` keeps `gg`, `gi` and the rest.

<kbd>Space</kbd><kbd>i</kbd> on a page adds or removes such a rule for its site, and so does `Ctrl+Shift+U`.

The built-in rules (Gmail, GitHub, Google Docs, Figma, Excalidraw, tldraw, music players) are listed on the page and can be turned off with *Built-in site rules*.

## Global shortcuts

The shortcuts that work on every page, including browser pages: the palette popup (`Ctrl+Shift+Space`), previous / next tab (`Ctrl+Shift+,` / `Ctrl+Shift+.`) and the site switch (`Ctrl+Shift+U`). The browser owns them, so *Change shortcuts…* takes you to its own page.

## Backup

*Export settings* saves everything to a JSON file, *Import settings* loads one, *Reset to defaults* starts over.
