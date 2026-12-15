// The palette as a toolbar popup. Content scripts can't run on chrome:// pages, the new tab
// page or the Web Store, but the popup (and the global shortcuts that open it) work everywhere.

import { toKey } from '../../core/keys';
import { loadSettings } from '../../core/settings';
import { PaletteOverlay, setSearchEngine } from '../../ui/palette';

const scope = new URLSearchParams(location.search).get('scope') === 'tabs' ? 'tabs' : 'all';
void loadSettings().then((s) => setSearchEngine(s.searchEngine));
const palette = new PaletteOverlay(scope, 'current', [], () => window.close(), 'popup');
palette.open();

window.addEventListener(
  'keydown',
  (e) => {
    const key = toKey(e);
    if (key && palette.handleKey(e, key) === 'consume') e.preventDefault();
  },
  true,
);
