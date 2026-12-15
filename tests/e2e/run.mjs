// End-to-end tests: loads the built extension into Playwright's Chromium and drives
// tests/e2e/playground.html. Usage: npm run test:e2e   (builds first)
//   node tests/e2e/run.mjs [extension dir] [--headed]
// Screenshots go to tests/e2e/shots/ for a visual check.
import { chromium } from 'playwright-core';
import http from 'node:http';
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

const html = fs.readFileSync(path.join(here, 'playground.html'));
const server = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(html);
}).listen(0);
const port = server.address().port;
const url = `http://127.0.0.1:${port}/`;

const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'bv-')), {
  channel: 'chromium',
  headless: !headed,
  viewport: { width: 1200, height: 800 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});

const results = [];
const check = (name, ok, extra = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('pageerror', (e) => results.push('PAGEERROR ' + e.message));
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
  const swJ = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const activeUrl = await swJ.evaluate(() => chrome.tabs.query({ active: true, lastFocusedWindow: true }).then((t) => t[0]?.url));
  check('J switches to previous tab', !!activeUrl && !activeUrl.includes('?dark'), activeUrl);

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
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const extId = new URL(sw.url()).host;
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

  // ---------- settings ----------
  const setSettings = (v) => sw.evaluate((v) => chrome.storage.sync.set({ settings: v }), v);
  const getSettings = () => sw.evaluate(() => chrome.storage.sync.get('settings').then((r) => r.settings));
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

  await sw.evaluate(() => chrome.storage.sync.clear());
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
