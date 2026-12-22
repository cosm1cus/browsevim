// End-to-end checks in Firefox (Playwright's build, with the add-on installed the way web-ext
// does it). Usage: npm run test:firefox   (builds first)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchFirefox } from './firefox-launch.mjs';
import { startServer } from './server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots');
fs.mkdirSync(shots, { recursive: true });
const { server, url } = startServer();
const { ctx, base, evalBackground, close } = await launchFirefox({ headless: !process.argv.includes('--headed') });

const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('pageerror', (e) => results.push('PAGEERROR ' + e.message));
  const k = (key) => page.keyboard.press(key);
  const type = async (s) => { for (const ch of s) await page.keyboard.press(ch === ' ' ? 'Space' : ch); };
  const text = (sel) => page.locator(sel).textContent();

  await page.goto(url); await sleep(800);

  // scrolling
  for (let i = 0; i < 4; i++) await k('j');
  await sleep(500);
  check('j scrolls', (await page.evaluate(() => scrollY)) > 100);
  await type('gg'); await sleep(700);
  check('gg goes to the top', (await page.evaluate(() => scrollY)) === 0);

  // hints
  await k('f'); await sleep(300);
  await page.screenshot({ path: path.join(shots, 'ff-1-hints.png') });
  await type('/increment'); await sleep(100); await k('Enter'); await sleep(200);
  check('f + text filter clicks a button', (await text('#count')) === '1');
  await k('f'); await sleep(300); await type('/closed shadow'); await sleep(100); await k('Enter'); await sleep(200);
  check('f reaches a closed shadow root (openOrClosedShadowRoot)', (await text('#out')) === 'closed-shadow');

  // find, including a closed shadow root and a slot
  await k('/'); await type('zebracorn'); await sleep(400);
  const z = await page.evaluate(() => CSS.highlights.get('browsevim-match')?.size ?? 0);
  await k('Enter'); await sleep(200);
  check('/ highlights a match inside a closed shadow root', z === 1, `size=${z}`);
  // visual mode from the current match
  await k('v'); await k('e'); await k('e'); await sleep(150);
  const sel = await page.evaluate(() => getSelection().toString());
  check('v from the match, e e extends by words', sel === 'zebracorn lives here', JSON.stringify(sel));
  await page.screenshot({ path: path.join(shots, 'ff-2-visual.png') });
  await k('Escape'); await k('Escape'); await k('Escape'); await sleep(100);

  // marks
  await type('gg'); await sleep(600);
  await k('j'); await k('j'); await k('j'); await sleep(500);
  const markY = await page.evaluate(() => scrollY);
  await type('ma'); await k('Shift+G'); await sleep(700);
  await type('`a'); await sleep(700);
  check('ma / `a come back to the same place', Math.abs((await page.evaluate(() => scrollY)) - markY) < 3);

  // jk, hover, the site switch and tab groups
  const set = (v) => evalBackground(`browser.storage.sync.set({ settings: ${JSON.stringify(v)} }).then(() => true)`);
  await page.goto(url); await sleep(500);
  await set({ insertEscape: 'jk' }); await sleep(300);
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'ce'; d.contentEditable = 'true'; d.textContent = 'x'; document.body.prepend(d); });
  const left = [];
  for (const [id, read] of [['name', () => page.inputValue('#name')], ['notes', () => page.inputValue('#notes')], ['ce', () => text('#ce')]]) {
    await page.focus('#' + id); await k('End'); await type('abjk'); await sleep(150);
    left.push(await read(), await page.evaluate(() => document.activeElement === document.body));
  }
  check('jk leaves an input, a textarea and a contenteditable', left.join() === 'ab,true,ab,true,xab,true', left.join());
  await page.evaluate(() => { window.__over = []; for (const t of ['mouseenter', 'mouseleave', 'click']) document.getElementById('counter').addEventListener(t, () => window.__over.push(t)); });
  await type('gh'); await sleep(300); await type('/increment'); await k('Enter'); await sleep(200); await k('Escape'); await sleep(100);
  check('gh hovers and Esc ends it', (await page.evaluate(() => window.__over.join())) === 'mouseenter,mouseleave', await page.evaluate(() => window.__over.join()));
  await k('Space'); await k('i'); await sleep(500);
  await page.evaluate(() => scrollTo(0, 0)); await k('j'); await sleep(300);
  check('<Space>i turns the site off', (await page.evaluate(() => scrollY)) === 0);
  await set({}); await sleep(300);
  await k('Space'); await k('g'); await k('n'); await sleep(500);
  const grouped = await evalBackground('browser.tabs.query({ active: true, currentWindow: true }).then(([t]) => (t.groupId ?? -2) !== -1 && t.groupId !== undefined)');
  check('<Space>gn groups the tab', grouped === true, String(grouped));
  await k('Space'); await k('g'); await k('l'); await sleep(300);

  // iframes
  await page.goto(`${url}frames`); await sleep(1000);
  const fr = (part) => page.frames().find((f) => f.url().includes(part));
  const inner = fr('/inner');
  const leaf = fr('/leaf');
  await k('f'); await sleep(500);
  await page.screenshot({ path: path.join(shots, 'ff-3-frame-hints.png') });
  await type('/inner button'); await sleep(100); await k('Enter'); await sleep(300);
  check('f hints a button inside a cross-origin iframe', (await inner.locator('#out').textContent()) === 'inner-clicked');
  await k('f'); await sleep(500); await type('/leaf'); await sleep(100); await k('Enter'); await sleep(300);
  check('f hints a button in a nested iframe', (await leaf.locator('#out').textContent()) === 'leaf-clicked');
  // Keys pressed while an iframe has focus (the leaf button above took it).
  await k('f'); await sleep(500); await type('/top link'); await sleep(100); await k('Enter'); await sleep(300);
  check('f pressed inside an iframe hints the whole page', page.url().endsWith('#top-clicked'), page.url());
  await leaf.locator('p').click(); await sleep(100);
  await k('/'); await type('ocelot'); await sleep(500); await k('Escape'); await sleep(200);
  check('/ typed fast inside an iframe still searches', page.url().endsWith('#top-clicked') && page.frames().length === 3, `${page.url()} frames=${page.frames().length}`);
  const cur = (f) => f.evaluate(() => CSS.highlights.get('browsevim-current')?.size ?? 0);
  const where = async () => [await cur(page), await cur(inner), await cur(leaf)].join('');
  await k('/'); await type('ocelot'); await sleep(500); await k('Enter'); await sleep(200);
  const order = [await where()];
  for (let i = 0; i < 3; i++) { await k('n'); await sleep(250); order.push(await where()); }
  check('n walks matches through the frames', order.join(' ') === '100 010 001 100', order.join(' '));
  await k('Escape');

  // palette → settings page. Playwright doesn't see extension tabs in Firefox: ask the background.
  const extTabs = () => evalBackground('browser.tabs.query({}).then((ts) => ts.map((t) => t.url))');
  await k('o'); await sleep(300); await type('>settings'); await sleep(300); await k('Enter'); await sleep(1000);
  const tabsNow = await extTabs();
  check('palette runs "Open browsevim settings"', tabsNow.some((u) => u.startsWith(base + 'options.html')), tabsNow.join(' | '));
  const optionsOk = await evalBackground(`browser.extension.getViews({ type: 'tab' }).some((v) => v.location.pathname === '/options.html' && v.document.querySelector('#hintAlphabet, input, textarea'))`);
  check('settings page renders', optionsOk === true);

  // New tab page
  await evalBackground('browser.tabs.create({})'); await sleep(1500);
  const nt = await evalBackground(`(() => { const v = browser.extension.getViews({ type: 'tab' }).find((w) => w.location.pathname === '/newtab.html'); return v ? { ui: !!v.document.querySelector('browsevim-ui'), clock: v.document.querySelector('.time')?.textContent ?? '' } : null; })()`);
  check('new tab page is ours: palette and clock render', !!nt?.ui && /\d/.test(nt?.clock ?? ''), JSON.stringify(nt));
} catch (e) {
  results.push('ERROR ' + (e?.stack ?? e));
} finally {
  close();
  await ctx.close().catch(() => {});
  server.close();
}

console.log(results.join('\n'));
const failed = results.filter((r) => !r.startsWith('PASS')).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
