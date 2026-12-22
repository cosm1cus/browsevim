import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  // The source archive AMO reviewers rebuild from: no screenshots or store images.
  zip: { excludeSources: ['tests/e2e/shots/**', 'store/assets/**', '.claude/**'] },
  manifest: ({ browser }) => ({
    name: 'browsevim',
    description: 'Modern, lightweight vim motions for the browser',
    homepage_url: 'https://github.com/cosm1cus/browsevim',
    permissions: [
      'tabs', 'history', 'bookmarks', 'sessions', 'storage', 'clipboardWrite',
      // To start in tabs that are already open when the extension is installed or updated.
      // Firefox does that by itself.
      ...(browser === 'firefox' ? [] : ['scripting']),
    ],
    ...(browser !== 'firefox' && { host_permissions: ['<all_urls>'] }),
    // Global shortcuts: they also work on chrome:// pages, the new tab page and the Web Store,
    // where no extension may run a content script. Chrome requires a modifier for these.
    // Ctrl+Shift rather than Alt: Alt is the usual modifier of tiling window managers
    // (GlazeWM, komorebi…), which grab Alt+hjkl before the browser sees them.
    commands: {
      [browser === 'firefox' ? '_execute_browser_action' : '_execute_action']: {
        suggested_key: { default: 'Ctrl+Shift+Space' },
        description: 'Open the palette (tabs, bookmarks, history) on any page',
      },
      'tab-prev': { suggested_key: { default: 'Ctrl+Shift+Comma' }, description: 'Previous tab (works on any page)' },
      'tab-next': { suggested_key: { default: 'Ctrl+Shift+Period' }, description: 'Next tab (works on any page)' },
      'toggle-site': { suggested_key: { default: 'Ctrl+Shift+U' }, description: 'Turn browsevim off / on for this site' },
    },
    // Oldest versions with everything the UI relies on: the top layer (popover) in Chromium,
    // the CSS Custom Highlight API (search highlights) in Firefox.
    ...(browser !== 'firefox' && { minimum_chrome_version: '116' }),
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          // Permanent: AMO ties the listing and updates to this id.
          id: '{1575f907-5cfe-4319-a439-39d966b10103}',
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none'] },
        },
        // Firefox for Android reads data_collection_permissions from 142 on.
        gecko_android: { strict_min_version: '142.0' },
      },
    }),
  }),
});
