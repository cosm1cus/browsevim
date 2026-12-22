// What Playwright's Chromium can't do, in the installed Chrome (155+) with a throwaway profile:
// installing while tabs are open, updating, and split view.
//   node tests/e2e/chrome.mjs [--headed]      (after npm run build)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from './server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '../../.output/chrome-mv3');
const { server, url } = startServer();
const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'bv-chrome-')), {
  channel: 'chrome',
  headless: !process.argv.includes('--headed'),
  viewport: null,
  args: ['--enable-unsafe-extension-debugging', '--window-size=1280,900'],
  ignoreDefaultArgs: ['--disable-extensions'],
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);

try {
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto(`${url}frames`); await sleep(400);
  const cdp = await ctx.browser().newBrowserCDPSession();
  results.push(`PASS  running in ${(await cdp.send('Browser.getVersion')).product}`);
  const load = async () => {
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: dir });
    await sleep(1500);
    return id;
  };
  const type = async (p, keys) => { for (const key of keys) await p.keyboard.press(key); };
  /** f, then the text of a button inside a nested iframe: needs the script in every frame. */
  const clicksInFrame = async () => {
    await page.bringToFront();
    const leaf = page.frames().find((f) => f.url().includes('/leaf'));
    await leaf.evaluate(() => { document.getElementById('out').textContent = 'none'; });
    await page.evaluate(() => { document.activeElement?.blur(); window.focus(); });
    await type(page, ['f']); await sleep(500);
    await type(page, ['/', 'l', 'e', 'a', 'f']); await sleep(150);
    await type(page, ['Enter']); await sleep(400);
    return leaf.locator('#out').textContent();
  };

  const id = await load();
  check('a tab opened before the install works without a reload, iframes included', (await clicksInFrame()) === 'leaf-clicked');
  await load();
  const again = await clicksInFrame();
  const uis = await page.evaluate(() => document.querySelectorAll('browsevim-ui').length);
  check('it keeps working after the extension is updated, with one script', again === 'leaf-clicked' && uis === 1, `${again}, ui=${uis}`);

  // ---------- split view ----------
  const probe = await ctx.newPage();
  await probe.goto(`chrome-extension://${id}/popup.html?probe`);
  const tabs = () => probe.evaluate(() => chrome.tabs.query({}).then((ts) => ts.map((t) => ({ id: t.id, url: t.url || t.pendingUrl, split: t.splitViewId, active: t.active, index: t.index }))));
  const find = async (end) => (await tabs()).find((t) => t.url?.endsWith(end));
  const a = await ctx.newPage(); await a.goto(`${url}?a`); await sleep(400);
  await a.bringToFront();
  await type(a, ['Space', 's']); await sleep(300);
  await type(a, ['/', 'd', 'o', 'c', 's', 'Enter']); await sleep(1200);
  let [left, right] = [await find('?a'), await find('?a#docs')];
  check('<Space>s opens a link beside the page', left.split !== -1 && left.split === right?.split && right.index === left.index + 1, JSON.stringify([left, right]));
  await type(a, ['Space', 's']); await sleep(300);
  await type(a, ['/', 'p', 'r', 'i', 'c', 'Enter']); await sleep(1000);
  [left, right] = [await find('?a'), await find('?a#pricing')];
  check('a second one goes to the other pane', left.split !== -1 && left.split === right?.split && !(await find('?a#docs')), JSON.stringify([left, right]));
  await a.bringToFront();
  await type(a, ['Space', 'u']); await sleep(700);
  left = await find('?a');
  check('<Space>u separates them', left.split === -1 && !!(await find('?a#pricing')), JSON.stringify(left));
  const b = await ctx.newPage(); await b.goto(`${url}?zed`); await sleep(400);
  await a.bringToFront(); await sleep(200);
  await type(a, ['Space', 'v']); await sleep(500);
  await type(a, ['z', 'e', 'd']); await sleep(300);
  await type(a, ['Enter']); await sleep(1000);
  const z = await find('?zed'); left = await find('?a');
  check('<Space>v puts an open tab beside this one', left.split !== -1 && left.split === z.split, JSON.stringify([left, z]));
} catch (e) {
  results.push('ERROR ' + (e.stack || e));
} finally {
  console.log(results.join('\n'));
  const failed = results.filter((r) => !r.startsWith('PASS')).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  await ctx.close();
  server.close();
  process.exit(failed ? 1 : 0);
}
