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
  <img src="https://img.shields.io/badge/content%20script-~100%20KB-27272a" alt="about 100 KB">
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

- **Hints you can search.** <kbd>f</kbd> labels everything clickable, even in iframes and shadow DOM. Type the label, or type the element's text.
- **Vim search.** <kbd>/</kbd> highlights as you type, <kbd>n</kbd> / <kbd>N</kbd> jump, and the page is never modified.
- **Visual mode.** <kbd>v</kbd> selects text with `w e b`, `ip`, `n`, then <kbd>y</kbd> copies it.
- **One palette.** Tabs, bookmarks, history, URLs and commands in one fuzzy list. It's also the new tab page.
- **Tabs, groups, split view.** Move, group and close tabs from the keyboard; <kbd>Space</kbd><kbd>v</kbd> puts two side by side (Chrome 155+).
- **Marks.** <kbd>m</kbd><kbd>a</kbd> / <kbd>`</kbd><kbd>a</kbd> on a page; capital letters jump across tabs.
- **Which-key.** After <kbd>g</kbd>, <kbd>y</kbd> or <kbd>Space</kbd> a panel shows what comes next.
- **Gets out of the way.** Gmail, GitHub and video players keep their keys; Docs and Figma are left alone; <kbd>Space</kbd><kbd>i</kbd> turns it off for any other site. Any keyboard layout works.
- **Small and private.** About 100 KB, no framework, no tracking. Settings sync through your browser.

More in [**Features**](docs/features.md).

## Five keys to start

| Key | Does |
| --- | --- |
| <kbd>j</kbd> / <kbd>k</kbd> | scroll down / up |
| <kbd>f</kbd> | click something without the mouse |
| <kbd>/</kbd> | search the page |
| <kbd>o</kbd> | open a tab, bookmark, history entry or URL |
| <kbd>?</kbd> | show every key |

All of them, with visual mode and the shortcuts for browser pages: [**Keys**](docs/keys.md).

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
- **Firefox (desktop and Android):** [**install from Firefox Add-ons**](https://addons.mozilla.org/firefox/addon/browsevim/).
- **From source:** see [Development → Build from source](docs/development.md#build-from-source).

## Documentation

| | |
| --- | --- |
| [**Keys**](docs/keys.md) | every key, visual mode, global shortcuts, command names |
| [**Features**](docs/features.md) | hints, search, palette, marks, sites, iframes, with screenshots |
| [**Settings**](docs/settings.md) | remapping keys, site rules, search engine, theme, backup |
| [**Development**](docs/development.md) | build, tests, code layout, publishing |

## Support

browsevim is free, with no ads and no tracking, and it stays that way. If it saves you a few clicks a day, you can [buy me a coffee on Ko-fi](https://ko-fi.com/cosm1cus). Bug reports and ideas in [issues](https://github.com/cosm1cus/browsevim/issues) help just as much.

## License

[MIT](LICENSE)
