// The palette as a toolbar popup. Content scripts can't run on chrome:// pages, the new tab
// page or the Web Store, but the popup (and the global shortcuts that open it) work everywhere.

import { AVAILABLE_COMMANDS } from '../../core/commandList';
import { toKey } from '../../core/keys';
import type { Binding } from '../../core/keymap';
import { send, TAB_OPS, type Request } from '../../core/messages';
import { loadSettings } from '../../core/settings';
import { PaletteOverlay, setSearchEngine } from '../../ui/palette';

const scope = new URLSearchParams(location.search).get('scope') === 'tabs' ? 'tabs' : 'all';
void loadSettings().then((s) => setSearchEngine(s.searchEngine));

// The commands that don't need a content script: they work here even where the page's keys can't,
// and this is how to turn browsevim back on for a site.
const requests = new Map<string, Request>([
  ['site.toggle', { type: 'site:toggle' }],
  ['settings.open', { type: 'options' }],
  ...Object.entries(TAB_OPS).map(([id, op]): [string, Request] => [id, { type: 'tab', op }]),
]);
const commands: Binding[] = AVAILABLE_COMMANDS.filter((c) => requests.has(c.id))
  .sort((a, b) => Number(b.id === 'site.toggle') - Number(a.id === 'site.toggle'))
  .map((c) => ({ keys: '', cmd: { ...c, run: () => send(requests.get(c.id)!) } }));

const palette = new PaletteOverlay(scope, 'current', commands, () => window.close(), 'popup');
palette.open();

window.addEventListener(
  'keydown',
  (e) => {
    const key = toKey(e);
    if (key && palette.handleKey(e, key) === 'consume') e.preventDefault();
  },
  true,
);
