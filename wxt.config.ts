import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  manifest: ({ browser }) => ({
    name: 'browsevim',
    description: 'Modern, lightweight vim motions for the browser',
    permissions: ['tabs', 'history', 'bookmarks', 'sessions', 'storage', 'clipboardWrite'],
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
    },
    ...(browser === 'firefox' && { browser_specific_settings: { gecko: { id: 'browsevim@local', data_collection_permissions: { required: ['none'] } } } }),
  }),
});
