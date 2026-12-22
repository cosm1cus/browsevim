# Keys

[← Docs](README.md) · **Keys** · [Features](features.md) · [Settings](settings.md) · [Development](development.md)

Press <kbd>?</kbd> on any page to see every key. After a prefix (<kbd>g</kbd>, <kbd>y</kbd>, <kbd>Space</kbd>, <kbd>]</kbd>, <kbd>[</kbd>) a panel shows what can follow. A number before a motion repeats it: <kbd>3</kbd><kbd>j</kbd> scrolls three steps, <kbd>2</kbd><kbd>g</kbd><kbd>i</kbd> focuses the second text field.

Every key can be remapped: see [Settings → Remap keys](settings.md#remap-keys) and the [list of commands](#all-commands) below.

- [Normal mode](#normal-mode)
- [Inside hints](#inside-hints)
- [Inside search](#inside-search)
- [Inside the palette](#inside-the-palette)
- [Visual mode](#visual-mode)
- [Global shortcuts](#global-shortcuts)
- [All commands](#all-commands)

## Normal mode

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
  <tr><td nowrap><kbd>g</kbd><kbd>h</kbd></td><td>hover over an element, to open its menu (<kbd>Esc</kbd> ends it)</td></tr>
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
  <tr><td nowrap><kbd>m</kbd>&nbsp;<i>x</i> &nbsp;/&nbsp; <kbd>`</kbd>&nbsp;<i>x</i></td><td>set / go to mark <i>x</i> (<kbd>'</kbd> works like <kbd>`</kbd>)</td></tr>
  <tr><th colspan="2" align="left">Tabs</th></tr>
  <tr><td nowrap><kbd>K</kbd> &nbsp;/&nbsp; <kbd>J</kbd></td><td>next / previous tab</td></tr>
  <tr><td nowrap><kbd>g</kbd><kbd>0</kbd> &nbsp;/&nbsp; <kbd>g</kbd><kbd>$</kbd></td><td>first / last tab</td></tr>
  <tr><td nowrap><kbd>^</kbd></td><td>last used tab</td></tr>
  <tr><td nowrap><kbd>x</kbd> &nbsp;/&nbsp; <kbd>X</kbd></td><td>close / reopen closed tab</td></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>d</kbd> &nbsp;/&nbsp; <kbd>Space</kbd><kbd>p</kbd> &nbsp;/&nbsp; <kbd>Space</kbd><kbd>m</kbd></td><td>duplicate / pin / mute tab</td></tr>
  <tr><td nowrap><kbd>&lt;</kbd><kbd>&lt;</kbd> &nbsp;/&nbsp; <kbd>&gt;</kbd><kbd>&gt;</kbd></td><td>move tab left / right</td></tr>
  <tr><td nowrap><kbd>W</kbd> &nbsp;/&nbsp; <kbd>Space</kbd><kbd>w</kbd></td><td>move tab to a new window / to the next window</td></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>x</kbd> then <kbd>o</kbd> <kbd>h</kbd> <kbd>l</kbd></td><td>close other tabs / tabs to the left / to the right (pinned ones stay)</td></tr>
  <tr><th colspan="2" align="left">Tab groups</th></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>g</kbd><kbd>n</kbd></td><td>group this tab (<kbd>3</kbd> first: with the next two)</td></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>g</kbd><kbd>j</kbd> &nbsp;/&nbsp; <kbd>Space</kbd><kbd>g</kbd><kbd>l</kbd></td><td>join the group next to the tab / leave the group</td></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>g</kbd><kbd>x</kbd></td><td>close the whole group</td></tr>
  <tr><th colspan="2" align="left">Split view (Chrome 155+)</th></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>v</kbd></td><td>open a tab, bookmark or URL beside this one</td></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>s</kbd></td><td>open a link beside this page</td></tr>
  <tr><td nowrap><kbd>Space</kbd><kbd>u</kbd></td><td>separate the two tabs</td></tr>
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
  <tr><td nowrap><kbd>Space</kbd><kbd>i</kbd></td><td>turn browsevim off for this site, and back on (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>U</kbd> does it too)</td></tr>
  <tr><td nowrap><kbd>Esc</kbd></td><td>leave a text field; clear search highlights</td></tr>
  <tr><td nowrap><kbd>?</kbd></td><td>show all keys</td></tr>
</table>

With a video on screen, or on Spotify, YouTube Music, SoundCloud and Apple Music, <kbd>Space</kbd> goes to the player (play / pause) instead of starting a <kbd>Space</kbd> sequence.

With *Leave a text field with* set in the [settings](settings.md#general), typing `jk` (or `kj`, `jj`) quickly works like <kbd>Esc</kbd> in a text field.

## Inside hints

After <kbd>f</kbd>, <kbd>F</kbd>, <kbd>y</kbd><kbd>f</kbd>, <kbd>g</kbd><kbd>h</kbd>, <kbd>Space</kbd><kbd>f</kbd> or <kbd>Space</kbd><kbd>s</kbd>:

| Key | Action |
| --- | --- |
| letters | type a label to pick that element |
| `/`, a capital letter, or a letter no label starts with | search by the element's text instead |
| `1`–`9` | pick one of the text matches |
| `Tab` / `Shift+Tab`, `Ctrl+N` / `Ctrl+P`, `↓` / `↑` | move between text matches |
| `Enter` | pick the selected match |
| `Backspace` | erase the last typed character |
| `Esc` | close the hints |

## Inside search

After <kbd>/</kbd>:

| Key | Action |
| --- | --- |
| text | highlights matches as you type (smartcase) |
| `Enter` | keep the highlights and land on the match; a link or button there gets focus, so `Enter` again opens it |
| `Tab` / `Shift+Tab`, `Ctrl+N` / `Ctrl+P`, `↓` / `↑` | next / previous match while typing |
| `Esc` | cancel and scroll back to where you started |

Then <kbd>n</kbd> / <kbd>N</kbd> jump between matches and <kbd>Esc</kbd> clears them.

## Inside the palette

After <kbd>o</kbd>, <kbd>O</kbd>, <kbd>t</kbd>, <kbd>b</kbd>, <kbd>:</kbd>, <kbd>Space</kbd><kbd>h</kbd>, <kbd>Space</kbd><kbd>b</kbd>, on the new tab page and in the toolbar popup:

| Key | Action |
| --- | --- |
| text | filter tabs, bookmarks, history and commands, or type a URL / search |
| `↓` / `↑`, `Ctrl+N` / `Ctrl+P`, `Ctrl+J` / `Ctrl+K` | move the selection |
| `Tab` / `Shift+Tab` | switch the scope: all, tabs, bookmarks, history, commands (or start with `>` for commands) |
| `Enter` | open the selection |
| `Shift+Enter` | open it in a new tab |
| `Esc` | close (on the new tab page: clear the input) |

## Visual mode

<kbd>v</kbd> starts from your mouse selection, from the last <kbd>/</kbd> match, or shows hints on paragraphs to put a caret in one. <kbd>V</kbd> selects whole lines.

| Key | In caret / visual mode |
| --- | --- |
| `h` `l` `j` `k` | character / line (`j` and `k` keep the column) |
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

## Global shortcuts

Browsers don't let extensions run on their own pages (`chrome://`, `about:`, the Chrome Web Store, addons.mozilla.org), so single keys can't work there. These shortcuts work everywhere:

| Shortcut | Action |
| --- | --- |
| `Ctrl+Shift+Space` | palette in a popup (tabs, bookmarks, history, URL / search) |
| `Ctrl+Shift+,` / `Ctrl+Shift+.` | previous / next tab |
| `Ctrl+Shift+U` | turn browsevim off / on for this site |

The palette popup also runs commands that don't need the page: type `>` for tab commands and the site switch.

Change them at `chrome://extensions/shortcuts` (Firefox: `about:addons` → ⚙ → *Manage Extension Shortcuts*). There are no Alt-based defaults on purpose: tiling window managers usually own Alt.

## All commands

Use these names with `map` in the settings. Commands without a default key can still be mapped.

| Command | Default | Action |
| --- | --- | --- |
| `scroll.down` | `j` | Scroll down |
| `scroll.up` | `k` | Scroll up |
| `scroll.left` | `h` | Scroll left |
| `scroll.right` | `l` | Scroll right |
| `scroll.halfDown` | `d` | Half page down |
| `scroll.halfUp` | `u` | Half page up |
| `scroll.pageDown` | — | Full page down |
| `scroll.pageUp` | — | Full page up |
| `scroll.top` | `gg` | Top of page |
| `scroll.bottom` | `G` | Bottom of page |
| `hints.open` | `f` | Click / open an element |
| `hints.newtab` | `F` | Open link in background tab |
| `hints.copy` | `yf` | Copy a link |
| `hints.hover` | `gh` | Hover over an element (opens menus) |
| `hints.multi` | `<Space>f` | Open several links in background tabs |
| `page.focusInput` | `gi` | Focus text field (count = nth) |
| `find.start` | `/` | Search in page |
| `find.next` | `n` | Next match |
| `find.prev` | `N` | Previous match |
| `visual.start` | `v` | Visual mode: select text |
| `visual.line` | `V` | Visual line mode |
| `page.back` | `H` | Back |
| `page.forward` | `L` | Forward |
| `page.reload` | `r` | Reload |
| `page.hardReload` | — | Reload, bypassing the cache |
| `page.up` | `gu` | Go up the URL path |
| `page.root` | `gU` | Go to site root |
| `page.next` | `]]` | Next page |
| `page.prev` | `[[` | Previous page |
| `mark.set` | `m` | Set a mark (a–z page, A–Z global) |
| `mark.jump` | `` ` `` `'` | Go to a mark (`` ` `` again: back) |
| `tab.next` | `K` | Next tab |
| `tab.prev` | `J` | Previous tab |
| `tab.first` | `g0` | First tab |
| `tab.last` | `g$` | Last tab |
| `tab.mru` | `^` | Last used tab |
| `tab.close` | `x` | Close tab |
| `tab.restore` | `X` | Reopen closed tab |
| `tab.duplicate` | `<Space>d` | Duplicate tab |
| `tab.pin` | `<Space>p` | Pin / unpin tab |
| `tab.mute` | `<Space>m` | Mute / unmute tab |
| `tab.moveLeft` | `<<` | Move tab left |
| `tab.moveRight` | `>>` | Move tab right |
| `tab.newWindow` | `W` | Move tab to a new window |
| `tab.nextWindow` | `<Space>w` | Move tab to the next window |
| `tab.closeOthers` | `<Space>xo` | Close other tabs |
| `tab.closeLeft` | `<Space>xh` | Close tabs to the left |
| `tab.closeRight` | `<Space>xl` | Close tabs to the right |
| `group.new` | `<Space>gn` | Group this tab (count = with the next ones) |
| `group.join` | `<Space>gj` | Join the group next to this tab |
| `group.leave` | `<Space>gl` | Take tab out of its group |
| `group.close` | `<Space>gx` | Close the whole group |
| `split.open` | `<Space>v` | Split view: open a tab or URL beside this one |
| `split.link` | `<Space>s` | Split view: open a link beside this page |
| `split.close` | `<Space>u` | Split view: separate the two tabs |
| `palette.open` | `o` | Open URL, bookmark, history |
| `palette.openNew` | `O` | Open … in new tab |
| `palette.newTab` | `t` | New tab |
| `palette.tabs` | `b` | Switch tab |
| `palette.commands` | `:` | Command palette |
| `palette.history` | `<Space>h` | Search history |
| `palette.bookmarks` | `<Space>b` | Search bookmarks |
| `copy.url` | `yy` | Copy page URL |
| `copy.markdown` | `ym` | Copy Markdown link |
| `copy.title` | `yt` | Copy page title |
| `mode.pass` | `i` | Pass keys to page (Esc exits) |
| `site.toggle` | `<Space>i` | Turn browsevim off / on for this site |
| `help` | `?` | Show all keys |
| `settings.open` | — | Open browsevim settings |
