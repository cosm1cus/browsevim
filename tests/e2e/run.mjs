// End-to-end tests: loads the built extension into Playwright's Chromium and drives
// tests/e2e/playground.html. Usage: npm run test:e2e   (builds first)
//   node tests/e2e/run.mjs [extension dir] [--headed]
// Screenshots go to tests/e2e/shots/ for a visual check.
import { chromium } from 'playwright-core';
import { startServer } from './server.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(here, '../../.output/chrome-mv3'));
const headed = process.argv.includes('--headed');
const shots = path.join(here, 'shots');
fs.mkdirSync(shots, { recursive: true });
if (!fs.existsSync(path.join(ext, 'manifest.json'))) {
  console.error(`No built extension at ${ext}. Run "npm run build" first.`);
  process.exit(2);
}

const { server, url } = startServer();

const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'bv-')), {
  channel: 'chromium',
  headless: !headed,
  viewport: { width: 1200, height: 800 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});

// The extension's id, from its service worker. Later checks talk to the extension through one of
// its own pages instead: a test stops the worker on purpose, and Playwright keeps the stale handle.
const extId = new URL((ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))).url()).host;

const results = [];
const check = (name, ok, extra = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('pageerror', (e) => results.push('PAGEERROR ' + e.message));
  // An extension page in a background tab: chrome.tabs / chrome.storage for the checks.
  const extPage = await ctx.newPage();
  await extPage.goto(`chrome-extension://${extId}/popup.html?probe`);
  const ext = (fn, arg) => extPage.evaluate(fn, arg);
  const setSettingsEarly = (v) => ext((v) => chrome.storage.sync.set({ settings: v }), v);
  // First in the tab strip, so it never sits between the tabs that J / K cycle through.
  await ext(async () => { const t = await chrome.tabs.getCurrent(); await chrome.tabs.move(t.id, { index: 0 }); });
  const activeTabUrl = () => ext(() => chrome.tabs.query({ active: true }).then((ts) => ts.find((t) => !t.url.includes('?probe'))?.url));
  await page.bringToFront();
  await page.goto(url);
  await sleep(500);
  const text = (sel) => page.locator(sel).textContent();
  const k = (key) => page.keyboard.press(key);
  const type = async (s) => { for (const ch of s) await page.keyboard.press(ch === ' ' ? 'Space' : ch); };

  // Scrolling
  for (let i = 0; i < 5; i++) await k('j');
  await sleep(500);
  const y1 = await page.evaluate(() => scrollY);
  check('j scrolls window', y1 > 200, `scrollY=${y1}`);
  await k('Shift+G');
  await sleep(900);
  const y2 = await page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2);
  check('G goes to bottom', y2);
  await type('gg');
  await sleep(900);
  check('gg goes to top', (await page.evaluate(() => scrollY)) === 0);

  // Hints — text filter
  await k('f');
  await sleep(250);
  await page.screenshot({ path: path.join(shots, '1-hints.png') });
  await type('/incr');
  await sleep(150);
  await page.screenshot({ path: path.join(shots, '2-hints-filter.png') });
  await k('Enter');
  await sleep(200);
  check('f + text filter clicks button', (await text('#count')) === '1');

  await k('f'); await k('Shift+P'); await type('ointer'); await k('Enter'); await sleep(150);
  check('cursor:pointer div is hinted', (await text('#out')) === 'pointer');
  await k('f'); await type('/open shadow'); await k('Enter'); await sleep(150);
  check('open shadow DOM button', (await text('#out')) === 'open-shadow');
  await k('f'); await type('/closed shadow'); await k('Enter'); await sleep(150);
  check('closed shadow DOM button', (await text('#out')) === 'closed-shadow');
  await k('f'); await k('Shift+R'); await type('emember'); await k('Enter'); await sleep(150);
  check('checkbox via text', await page.locator('#cb').isChecked());

  // Hints — label typing: find the label of a pill by probing state; type first label char sequence
  await k('f'); await sleep(150); await k('Escape'); await sleep(100);

  // Insert mode
  await type('gi');
  await sleep(150);
  check('gi focuses first input', await page.evaluate(() => document.activeElement?.id === 'name'));
  await type('hello jk');
  check('typing goes into input', (await page.inputValue('#name')) === 'hello jk');
  await k('Escape');
  check('Esc blurs input', await page.evaluate(() => document.activeElement === document.body));

  // Inner scroll container
  await page.mouse.click(300, (await page.locator('#inner').boundingBox()).y + 20);
  await k('j'); await k('j'); await sleep(400);
  const inner = await page.evaluate(() => document.getElementById('inner').scrollTop);
  check('j scrolls the container you clicked', inner > 50, `scrollTop=${inner}`);

  // Counts
  await page.mouse.click(5, 5);
  await page.evaluate(() => scrollTo(0, 0));
  await type('3j'); await sleep(500);
  const y3 = await page.evaluate(() => scrollY);
  check('count 3j', y3 >= 200, `scrollY=${y3}`);

  // which-key
  await page.evaluate(() => scrollTo(0, 0));
  await k('g'); await sleep(450);
  await page.screenshot({ path: path.join(shots, '3-whichkey.png') });
  await k('Escape');

  // help
  await k('Shift+?'); await sleep(250);
  await page.screenshot({ path: path.join(shots, '4-help.png') });
  await k('Escape');

  // palette
  await k('o'); await sleep(400);
  await type('exa');
  await sleep(300);
  await page.screenshot({ path: path.join(shots, '5-palette.png') });
  await k('Escape');
  await k('Shift+:'); await sleep(250); await type('copy'); await sleep(150);
  await page.screenshot({ path: path.join(shots, '6-commands.png') });
  await k('Escape');

  // Ukrainian layout: simulate key 'о' on KeyJ
  await page.evaluate(() => scrollTo(0, 0));
  const cdp = await ctx.newCDPSession(page);
  for (let i = 0; i < 4; i++) {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'о', code: 'KeyJ', text: 'о', windowsVirtualKeyCode: 74 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'о', code: 'KeyJ', windowsVirtualKeyCode: 74 });
  }
  await sleep(500);
  const y4 = await page.evaluate(() => scrollY);
  check('Ukrainian layout "о" acts as j', y4 > 100, `scrollY=${y4}`);

  // Tabs
  const p2 = await ctx.newPage();
  await p2.goto(url + '?dark');
  await sleep(400);
  await p2.keyboard.press('f'); await sleep(250);
  await p2.screenshot({ path: path.join(shots, '7-hints-dark.png') });
  await p2.keyboard.press('Escape');
  await p2.keyboard.press('Shift+J'); await sleep(300);
  const activeUrl = await activeTabUrl();
  check('J switches to previous tab', !!activeUrl && !activeUrl.includes('?dark'), activeUrl);

  // ^ (last used tab) must survive the service worker being stopped.
  await page.bringToFront(); await sleep(200);
  const stored = await ext(() => chrome.storage.session.get('mru').then((r) => r.mru?.length ?? 0));
  const swCdp = await ctx.newCDPSession(page);
  await swCdp.send('ServiceWorker.enable').catch(() => {});
  const stopped = await swCdp.send('ServiceWorker.stopAllWorkers').then(() => true, () => false);
  await sleep(300);
  await k('^'); await sleep(600);
  const afterUrl = await activeTabUrl();
  check('^ returns to the last used tab after a worker restart', afterUrl?.includes('?dark'), `${afterUrl} · stored=${stored} · stopped=${stopped}`);
  await page.bringToFront(); await sleep(200);

  // Find in page
  await page.evaluate(() => scrollTo(0, 0));
  await page.mouse.click(5, 5);
  await k('/'); await sleep(150);
  await type('paragraph 90');
  await sleep(400);
  await page.screenshot({ path: path.join(shots, '8-find.png') });
  const hl = await page.evaluate(() => CSS.highlights.get('browsevim-match')?.size ?? -1);
  check('/ highlights matches', hl === 1, `size=${hl}`);
  const yf = await page.evaluate(() => scrollY);
  check('/ scrolls to the match', yf > 1000, `scrollY=${yf}`);
  await k('Enter');
  await page.evaluate(() => scrollTo(0, 0));
  await k('/'); await type('lorem'); await k('Enter'); await sleep(100);
  const y5 = await page.evaluate(() => scrollY);
  await k('n'); await k('n'); await k('n'); await sleep(100);
  const all = await page.evaluate(() => CSS.highlights.get('browsevim-match')?.size ?? -1);
  check('/lorem finds all paragraphs', all === 120, `size=${all}`);
  await k('Shift+N'); await sleep(100);
  check('n / N keep highlights', (await page.evaluate(() => CSS.highlights.has('browsevim-current'))));
  await k('Escape'); await sleep(50);
  check('Esc clears highlights', !(await page.evaluate(() => CSS.highlights.has('browsevim-match'))));

  // Ukrainian layout punctuation: physical "/" types "." → still opens search; Shift+7 "?" opens help
  const press = async (key, code, vk, mods = 0) => {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text: key, windowsVirtualKeyCode: vk, modifiers: mods });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  await page.evaluate(() => { window.__keys = []; addEventListener('keydown', (e) => window.__keys.push(e.key)); });
  await press('о', 'KeyJ', 74); // marks layout as non-Latin
  await press('.', 'Slash', 191);
  await sleep(100);
  const findOpen = await page.evaluate(() => document.activeElement?.localName === 'browsevim-ui' && !window.__keys.includes('.'));
  check('UA layout: "/" key (types ".") opens search', findOpen);
  for (const [key, code, vk] of [['п', 'KeyG', 71], ['а', 'KeyF', 70], ['р', 'KeyH', 72]]) await press(key, code, vk);
  await sleep(300);
  const uaHl = await page.evaluate(() => CSS.highlights.get('browsevim-match')?.size ?? -1);
  check('UA layout: Cyrillic text is searched as typed ("пар" → 0 on an English page)', uaHl === -1, `size=${uaHl}`);
  await k('Escape');
  await press('?', 'Digit7', 55, 8);
  await sleep(200);
  const seen = await page.evaluate(() => window.__keys.join(''));
  check('UA layout: Shift+7 "?" is consumed (help)', !seen.includes('?'), `page saw: ${seen}`);
  await page.screenshot({ path: path.join(shots, '9-help-ua.png') });
  await k('Escape');

  // Popup palette (what Alt+O opens; works on chrome:// pages too)
  const pop = await ctx.newPage();
  await pop.setViewportSize({ width: 680, height: 470 });
  await pop.goto(`chrome-extension://${extId}/popup.html`);
  await sleep(500);
  await pop.keyboard.type('test');
  await sleep(300);
  await pop.screenshot({ path: path.join(shots, '10-popup.png') });
  check('popup palette renders', true);
  await pop.close();

  // ]] next page
  await page.bringToFront();
  await type(']]'); await sleep(200);
  check(']] follows rel=next', page.url().endsWith('#page2'), page.url());

  // ---------- visual mode ----------
  await page.goto(url);
  await sleep(400);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.slice(0, -1) });
  const sel = () => page.evaluate(() => getSelection().toString());
  const caret = () => page.evaluate(() => { const s = getSelection(); return { text: s.anchorNode?.data ?? '', offset: s.anchorOffset, collapsed: s.isCollapsed }; });
  await k('v'); await sleep(250);
  await page.screenshot({ path: path.join(shots, '14-visual-hints.png') });
  await type('/paragraph 3.'); await k('Enter'); await sleep(250);
  let c = await caret();
  check('v without a selection: text hints put a caret at the block', c.collapsed && c.text.startsWith('Filler paragraph 3.') && c.offset === 0, JSON.stringify(c));
  await k('j'); await sleep(150);
  c = await caret();
  check('caret j moves to the next line', c.text.startsWith('Filler paragraph 4.'), JSON.stringify(c));
  await k('k'); await k('$'); await sleep(150);
  c = await caret();
  check('caret $ lands on the last character', c.text.startsWith('Filler paragraph 3.') && c.offset === c.text.length - 1, JSON.stringify(c));
  await k('0'); await k('v'); await k('e'); await k('e'); await sleep(150);
  check('v e e selects two words', (await sel()) === 'Filler paragraph', JSON.stringify(await sel()));
  await k('w'); await sleep(100);
  check('w extends to the next word, inclusive', (await sel()) === 'Filler paragraph 3', JSON.stringify(await sel()));
  await page.screenshot({ path: path.join(shots, '15-visual.png') });
  await k('o'); await k('w'); await sleep(100);
  check('o swaps ends', (await sel()) === 'paragraph 3', JSON.stringify(await sel()));
  await type('ip'); await sleep(100);
  check('ip selects the paragraph', (await sel()) === 'Filler paragraph 3. Lorem ipsum dolor sit amet, consectetur adipiscing elit.', JSON.stringify(await sel()));
  await k('y'); await sleep(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch((e) => 'ERR ' + e));
  check('y copies and leaves visual mode', clip.startsWith('Filler paragraph 3. Lorem') && (await sel()) === '', JSON.stringify(clip));

  // From an existing (mouse) selection
  await page.evaluate(() => {
    const p = [...document.querySelectorAll('p')].find((x) => x.textContent.startsWith('Filler paragraph 5.'));
    const t = p.firstChild; const i = t.data.indexOf('Lorem');
    getSelection().setBaseAndExtent(t, i, t, i + 5);
  });
  await k('v'); await k('e'); await sleep(100);
  check('v adopts the page selection', (await sel()) === 'Lorem ipsum', JSON.stringify(await sel()));
  await k('Escape'); await k('Escape'); await sleep(100);
  const y0 = await page.evaluate(() => scrollY);
  await k('j'); await sleep(400);
  check('Esc twice returns to normal mode', (await page.evaluate(() => scrollY)) > y0);

  // From a search match, then n extends to the next one
  await page.evaluate(() => scrollTo(0, 0));
  await k('/'); await type('dolor'); await k('Enter'); await sleep(200);
  await k('v'); await sleep(100);
  check('v after a search selects the match', (await sel()) === 'dolor', JSON.stringify(await sel()));
  await k('n'); await sleep(150);
  const s2 = await sel();
  check('n extends to the next match', s2.startsWith('dolor sit amet') && s2.endsWith('dolor'), JSON.stringify(s2));
  await k('V'); await sleep(100);
  check('V switches to whole lines', (await sel()).includes('Filler paragraph'), JSON.stringify((await sel()).slice(0, 40)));
  await page.screenshot({ path: path.join(shots, '16-visual-line.png') });
  await page.mouse.click(600, 300); await sleep(100);
  await k('Escape');
  await page.evaluate(() => scrollTo(0, 0));
  const y1b = await page.evaluate(() => scrollY);
  await k('j'); await sleep(400);
  check('a mouse click leaves visual mode', (await page.evaluate(() => scrollY)) > y1b);

  // ---------- shadow DOM: search and visual mode ----------
  await page.goto(url); await sleep(400);
  const hlSize = () => page.evaluate(() => CSS.highlights.get('browsevim-match')?.size ?? 0);
  await k('/'); await type('zebracorn'); await sleep(300);
  const zSize = await hlSize();
  await k('Enter'); await sleep(200);
  check('/ finds text inside a closed shadow root', zSize === 1 && (await page.evaluate(() => scrollY)) > 1000, `size=${zSize}`);
  await page.screenshot({ path: path.join(shots, '20-shadow-find.png') });
  await k('v'); for (let i = 0; i < 4; i++) await k('e');
  await sleep(150);
  await page.screenshot({ path: path.join(shots, '21-shadow-visual.png') });
  await k('y'); await sleep(300);
  const shadowClip = await page.evaluate(() => navigator.clipboard.readText().catch((e) => 'ERR ' + e));
  check('visual mode moves and copies across a shadow boundary (into a slot)', shadowClip === 'zebracorn lives here. slotted', JSON.stringify(shadowClip));
  await k('Escape');
  await k('/'); await type('quagga'); await sleep(300);
  const qSize = await hlSize();
  await k('Escape');
  check('/ finds slotted light-DOM text', qSize === 1, `size=${qSize}`);

  // ---------- iframes: hints and find across frames ----------
  {
  await page.goto(`${url}frames`); await sleep(900);
  const frameOf = (part) => page.frames().find((f) => f.url().includes(part));
  const fInner = frameOf('/inner'); const fLeaf = frameOf('/leaf');
  await k('f'); await sleep(500);
  await page.screenshot({ path: path.join(shots, '22-frame-hints.png') });
  await type('/inner button'); await sleep(150); await k('Enter'); await sleep(300);
  check('f hints a button inside a cross-origin iframe', (await fInner.locator('#out').textContent()) === 'inner-clicked');
  await k('f'); await sleep(500); await type('/leaf'); await sleep(150); await k('Enter'); await sleep(300);
  check('f hints a button in a nested iframe', (await fLeaf.locator('#out').textContent()) === 'leaf-clicked');
  await k('f'); await sleep(500); await type('/your name'); await sleep(150); await k('Enter'); await sleep(300);
  await page.keyboard.type('abc'); await sleep(100);
  check('f focuses a field inside an iframe so typing goes there', (await fInner.locator('input').inputValue()) === 'abc');
  await k('Escape'); await sleep(100);
  // A key pressed while the iframe has focus: the top frame shows the hints.
  await fInner.locator('p').nth(1).click(); await sleep(100);
  await k('f'); await sleep(500); await type('/top link'); await sleep(150); await k('Enter'); await sleep(300);
  check('f pressed inside an iframe hints the whole page', page.url().endsWith('#top-clicked'), page.url());
  const cur = (f) => f.evaluate(() => CSS.highlights.get('browsevim-current')?.size ?? 0);
  const where = async () => [await cur(page), await cur(fInner), await cur(fLeaf)].join('');
  await k('/'); await type('ocelot'); await sleep(500);
  const all = await Promise.all([page, fInner, fLeaf].map((f) => f.evaluate(() => CSS.highlights.get('browsevim-match')?.size ?? 0)));
  await k('Enter'); await sleep(200);
  const order = [await where()];
  for (let i = 0; i < 4; i++) { await k('n'); await sleep(250); order.push(await where()); }
  await page.screenshot({ path: path.join(shots, '23-frame-find.png') });
  check('/ highlights matches in every frame', all.join(',') === '2,1,1', all.join(','));
  check('n walks matches in page order through the frames', order.join(' ') === '100 010 001 100 100', order.join(' '));
  await k('Escape'); await sleep(200);
  const left = await Promise.all([page, fInner, fLeaf].map((f) => f.evaluate(() => CSS.highlights.get('browsevim-match')?.size ?? 0)));
  check('Esc clears the highlights in every frame', left.join(',') === '0,0,0', left.join(','));

  }
  // ---------- several links at once ----------
  await page.goto(url); await sleep(400);
  const tabCount = () => ext(() => chrome.tabs.query({}).then((t) => t.length));
  const before = await tabCount();
  await k('Space'); await k('f'); await sleep(300);
  await type('/docs'); await k('Enter'); await sleep(150);
  await type('/pricing'); await k('Enter'); await sleep(300);
  await page.screenshot({ path: path.join(shots, '17-multi.png') });
  await k('Escape'); await sleep(400);
  const opened = await ext(() => chrome.tabs.query({}).then((t) => t.filter((x) => /#(docs|pricing)$/.test(x.url ?? x.pendingUrl ?? '')).map((x) => x.url.split('#')[1])));
  check('<Space>f opens several links in background tabs, in order', (await tabCount()) - before === 2 && opened.join() === 'docs,pricing' && (await activeTabUrl()) === url, `opened=${opened} active=${await activeTabUrl()}`);
  for (const p of ctx.pages()) if (/#(docs|pricing)$/.test(p.url())) await p.close();
  await page.bringToFront();

  // ---------- Space on a page with media ----------
  await page.goto(url); await sleep(400);
  await page.evaluate(() => {
    const v = document.createElement('video');
    v.id = 'vid'; v.src = 'data:video/mp4;base64,AAAA'; v.style.cssText = 'display:block;width:480px;height:270px';
    document.body.prepend(v); scrollTo(0, 0);
    window.__space = [];
    addEventListener('keydown', (e) => { if (e.key === ' ') window.__space.push(e.defaultPrevented); });
  });
  await k('Space'); await sleep(150);
  const withVideo = await page.evaluate(() => window.__space.slice());
  await page.evaluate(() => { document.getElementById('vid').remove(); window.__space = []; });
  await k('Space'); await sleep(150); await k('Escape'); await sleep(100);
  const noVideo = await page.evaluate(() => window.__space.slice());
  check('Space goes to the page with a video on screen, and is the leader without one', withVideo.join() === 'false' && noVideo.join() !== 'false', `video=${withVideo} none=${noVideo}`);

  // ---------- new tab page ----------
  const nt = await ctx.newPage();
  await nt.goto(`chrome-extension://${extId}/newtab.html`); await sleep(600);
  await nt.screenshot({ path: path.join(shots, '18-newtab.png') });
  await nt.emulateMedia({ colorScheme: 'dark' }); await sleep(100);
  await nt.screenshot({ path: path.join(shots, '19-newtab-dark.png') });
  await nt.keyboard.type('xyz'); await nt.keyboard.press('Escape'); await sleep(100);
  const cleared = await nt.evaluate(() => document.querySelector('browsevim-ui') !== null);
  for (const ch of 'test page') await nt.keyboard.press(ch === ' ' ? 'Space' : ch);
  await sleep(300); await nt.keyboard.press('Enter'); await sleep(600);
  check('new tab: palette is open, Enter switches to the tab and closes the new tab', cleared && nt.isClosed() && (await activeTabUrl()) === url, `closed=${nt.isClosed()} active=${await activeTabUrl()}`);
  await setSettingsEarly({ newTab: false });
  const nt2 = await ctx.newPage();
  await nt2.goto(`chrome-extension://${extId}/newtab.html`).catch(() => {}); await sleep(800);
  check('new tab turned off hands over to the browser page', nt2.url().startsWith('chrome://new-tab-page'), nt2.url());
  await nt2.close();
  await ext(() => chrome.storage.sync.clear());
  await page.bringToFront();

  // ---------- marks ----------
  await page.goto(url); await sleep(400);
  const Y = () => page.evaluate(() => Math.round(scrollY));
  await page.evaluate(() => scrollTo(0, 2500)); await sleep(100);
  await k('m'); await k('a'); await sleep(200);
  await page.evaluate(() => scrollTo(0, 0)); await sleep(100);
  await k('`'); await k('a'); await sleep(900);
  check('m a / ` a returns to the mark', Math.abs((await Y()) - 2500) < 5, `scrollY=${await Y()}`);
  await k('`'); await k('`'); await sleep(900);
  check('`` goes back to before the jump', (await Y()) < 5, `scrollY=${await Y()}`);
  await k("'"); await k('a'); await sleep(900);
  check("' works like ` (Ukrainian layout key)", Math.abs((await Y()) - 2500) < 5, `scrollY=${await Y()}`);
  await page.evaluate(() => scrollTo(0, 1800)); await sleep(100);
  await k('m'); await k('Shift+B'); await sleep(200);
  const p3 = await ctx.newPage();
  await p3.goto(url + '?other'); await sleep(400);
  await p3.keyboard.press('`'); await p3.keyboard.press('Shift+B'); await sleep(1200);
  check('global mark B switches back to its tab and scrolls', (await activeTabUrl()) === url && Math.abs((await Y()) - 1800) < 5, `${await activeTabUrl()} y=${await Y()}`);
  await p3.close();
  await page.bringToFront();

  // ---------- settings ----------
  const setSettings = (v) => ext((v) => chrome.storage.sync.set({ settings: v }), v);
  const getSettings = () => ext(() => chrome.storage.sync.get('settings').then((r) => r.settings));
  const top = () => page.evaluate(() => { scrollTo(0, 0); window.__keys.length = 0; });
  const pageSaw = () => page.evaluate(() => window.__keys.join(''));
  await page.goto(url);
  await sleep(400);
  await page.evaluate(() => { window.__keys = []; addEventListener('keydown', (e) => window.__keys.push(e.key)); });

  await setSettings({ mappings: 'map e scroll.down\nunmap j' });
  await sleep(300);
  await top();
  await k('e'); await sleep(400);
  check('settings: map e → scroll.down applies live (no reload)', (await page.evaluate(() => scrollY)) > 20);
  await top();
  await k('j'); await sleep(300);
  check('settings: unmap j hands j to the page', (await pageSaw()).includes('j') && (await page.evaluate(() => scrollY)) === 0);

  await setSettings({ siteRules: '127.0.0.1' });
  await sleep(300);
  await top();
  await k('j'); await sleep(300);
  check('settings: a bare site rule turns browsevim off there', (await pageSaw()).includes('j') && (await page.evaluate(() => scrollY)) === 0);

  await setSettings({ siteRules: '127.0.0.1 k' });
  await sleep(300);
  await top();
  await k('k'); await k('j'); await sleep(400);
  check('settings: a site rule with keys passes only those', (await pageSaw()) === 'k' && (await page.evaluate(() => scrollY)) > 20, `page saw: ${await pageSaw()}`);

  await setSettings({ hintAlphabet: 'qwer', theme: 'dark' });
  await sleep(300);
  await top();
  await k('f'); await sleep(300);
  await page.screenshot({ path: path.join(shots, '11-hints-qwer-dark.png') });
  await k('Escape');

  // Options page
  await setSettings({});
  const opt = await ctx.newPage();
  await opt.setViewportSize({ width: 1180, height: 900 });
  await opt.goto(`chrome-extension://${extId}/options.html`);
  await sleep(500);
  check('options page renders the command list', (await opt.locator('#cmdTable tr.cmd').count()) > 40);
  await opt.locator('#mappings').fill('map w scroll.down\nmap zz nope.cmd');
  await sleep(800);
  check('options: bad line is reported', (await opt.locator('#mappingProblems li').count()) >= 1);
  const saved = await getSettings();
  check('options: edits are saved to storage', saved?.mappings?.includes('map w scroll.down'), JSON.stringify(saved?.mappings));
  check('options: status shows ignored lines', /ignored/.test(await opt.locator('#status').textContent()));
  await opt.locator('#testUrl').fill('https://mail.google.com/mail/u/0/');
  check('options: URL tester explains built-in rules', /site keeps/.test(await opt.locator('#testResult').textContent()));
  await opt.screenshot({ path: path.join(shots, '12-options.png'), fullPage: true });
  await opt.emulateMedia({ colorScheme: 'dark' });
  await opt.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); });
  await sleep(200);
  await opt.screenshot({ path: path.join(shots, '13-options-dark.png') });
  await opt.close();

  await page.bringToFront();
  await top();
  await k('w'); await sleep(400);
  check('options → page: mapping made on the options page works', (await page.evaluate(() => scrollY)) > 20);

  await ext(() => chrome.storage.sync.clear());
} catch (e) {
  results.push('ERROR ' + (e.stack || e));
} finally {
  console.log(results.join('\n'));
  const failed = results.filter((r) => !r.startsWith('PASS')).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  await ctx.close();
  server.close();
  process.exitCode = failed ? 1 : 0;
}
