# Development

[← Docs](README.md) · [Keys](keys.md) · [Features](features.md) · [Settings](settings.md) · **Development**

- [Build from source](#build-from-source)
- [Develop](#develop)
- [Tests](#tests)
- [Layout](#layout)
- [Publishing](#publishing)

## Build from source

```sh
git clone https://github.com/cosm1cus/browsevim.git
cd browsevim
npm ci
npm run build          # Chromium → .output/chrome-mv3
npm run build:firefox  # Firefox  → .output/firefox-mv2
```

- **Chromium browsers:** `chrome://extensions` → turn on *Developer mode* → *Load unpacked* → pick `.output/chrome-mv3`.
- **Firefox:** `about:debugging` → *This Firefox* → *Load Temporary Add-on* → pick `.output/firefox-mv2/manifest.json`. It stays until Firefox restarts.

## Develop

```sh
npm install
npm run dev            # Chromium with hot reload
npm run dev:firefox    # Firefox
npm run compile        # type-check
```

## Tests

```sh
npm test               # unit tests (vitest)
npm run test:e2e       # build, then drive the extension in Chromium (Playwright)
npm run test:chrome    # build, then check install, update and split view in your Chrome (155+)
npm run test:firefox   # build for Firefox, then drive it in Firefox (Playwright)
```

The e2e runs use Playwright's own browsers (`npx playwright-core install chromium firefox` once).

- `test:e2e` loads `.output/chrome-mv3` into a fresh profile, runs ~90 checks against `tests/e2e/playground.html` and a page with nested cross-origin iframes, and leaves screenshots in `tests/e2e/shots/`. The two suites (`run.mjs`, `features.mjs`) run side by side; run one alone with `--headed` (`node tests/e2e/run.mjs --headed`) to watch it.
- `test:chrome` starts the installed Chrome with a throwaway profile. It covers what Playwright's Chromium can't: installing and updating while tabs are open, and split view.
- `test:firefox` installs `.output/firefox-mv2` as a temporary add-on through Firefox's remote debugging protocol (as `web-ext` does) and runs the main checks there. Playwright can't open `moz-extension://` pages, so the settings and new tab pages are checked through the background page.

CI runs the type check, unit tests and both store builds on every push.

## Layout

```
src/entrypoints/          background.ts (tabs, history, palette data) · content.ts (mode + key routing)
src/entrypoints/popup/    the palette as a toolbar popup (Ctrl+Shift+Space)
src/entrypoints/newtab/   the new tab page
src/entrypoints/options/  the settings page
src/core/                 keys, keymap/dispatcher, commands, tab groups/moves/split view, settings and site rules, jk in text fields, scroll, dom helpers, text motions, fuzzy
src/ui/                   shadow-root host, styles, hints, find, visual mode, marks, frames, palette, which-key/help, status/toast
store/                    store listing texts, icon source, screenshot and promo generators
tests/unit/               vitest: keys, dispatcher, labels, fuzzy, settings parsers, text motions
tests/e2e/                Playwright runs against the built extension (Chromium and Firefox)
docs/                     these pages
```

## Publishing

[store/listing.md](../store/listing.md) has everything the Chrome Web Store and addons.mozilla.org ask for: the description, permission justifications, privacy answers and notes for reviewers. The privacy policy is [PRIVACY.md](../PRIVACY.md).

```sh
npm run zip                  # .output/browsevim-<version>-chrome.zip
npm run zip:firefox          # .output/browsevim-<version>-firefox.zip + -sources.zip for AMO
node store/make-icons.mjs    # public/icon/*.png from store/icon.svg
node store/make-assets.mjs   # store/assets/: screenshots and promo tiles (needs npm run build first)
```

Bump `version` in `package.json` for every upload.

### Building from source (for add-on reviewers)

Node.js 20 or newer (built with Node 24 and npm 11):

```sh
npm ci
npm run zip:firefox
```

The add-on is in `.output/firefox-mv2` and zipped as `.output/browsevim-<version>-firefox.zip`. [WXT](https://wxt.dev) bundles and minifies `src/` with Vite. The build is reproducible: the same sources give the same files, byte for byte. There's no remote code, and no runtime dependencies besides WXT's browser API wrapper.
