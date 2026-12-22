// Starts Playwright's Chromium with the built extension, for run.mjs and features.mjs.
import { chromium } from 'playwright-core';
import { startServer } from './server.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

export async function launchChromium() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dir = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(here, '../../.output/chrome-mv3'));
  const shots = path.join(here, 'shots');
  fs.mkdirSync(shots, { recursive: true });
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) {
    console.error(`No built extension at ${dir}. Run "npm run build" first.`);
    process.exit(2);
  }
  const { server, url } = startServer();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'bv-')), {
    channel: 'chromium',
    headless: !process.argv.includes('--headed'),
    viewport: { width: 1200, height: 800 },
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  // The extension's id, from its service worker. Later checks talk to the extension through one of
  // its own pages instead: a test stops the worker on purpose, and Playwright keeps the stale handle.
  const extId = new URL((ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))).url()).host;

  const results = [];
  const check = (name, ok, extra = '') => {
    results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('pageerror', (e) => results.push('PAGEERROR ' + e.message));
  // An extension page in a background tab: chrome.tabs / chrome.storage for the checks.
  const extPage = await ctx.newPage();
  await extPage.goto(`chrome-extension://${extId}/popup.html?probe`);
  const ext = (fn, arg) => extPage.evaluate(fn, arg);
  // First in the tab strip, so it never sits between the tabs that J / K cycle through.
  await ext(async () => { const t = await chrome.tabs.getCurrent(); await chrome.tabs.move(t.id, { index: 0 }); });

  /** Prints the results, closes everything and sets the exit code. */
  const finish = async () => {
    console.log(results.join('\n'));
    const failed = results.filter((r) => !r.startsWith('PASS')).length;
    console.log(`\n${results.length - failed} passed, ${failed} failed`);
    await ctx.close();
    server.close();
    process.exitCode = failed ? 1 : 0;
  };
  return { ctx, url, page, extPage, ext, extId, shots, results, check, sleep, finish };
}
