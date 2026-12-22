// End-to-end tests of hover hints, jk, site rules, tab commands and permissions.
//   node tests/e2e/features.mjs [extension dir] [--headed]
import path from 'node:path';
import { launchChromium } from './chromium-launch.mjs';

const { ctx, url, page, ext, shots, results, check, sleep, finish } = await launchChromium();
const k = (key) => page.keyboard.press(key);
const type = async (s) => { for (const ch of s) await page.keyboard.press(ch === ' ' ? 'Space' : ch); };
const setSettingsEarly = (v) => ext((v) => chrome.storage.sync.set({ settings: v }), v);

try {
  await page.bringToFront();
  // ---------- hover ----------
  await page.goto(url); await sleep(400);
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.innerHTML = '<div id="menuwrap" style="display:inline-block"><button id="menu" aria-haspopup="true">Hovermenu</button><a id="sub" href="#sub" hidden>Submenu entry</a></div>';
    document.body.prepend(box); scrollTo(0, 0);
    const w = document.getElementById('menuwrap');
    window.__clicks = 0;
    w.addEventListener('mouseenter', () => { document.getElementById('sub').hidden = false; });
    w.addEventListener('mouseleave', () => { document.getElementById('sub').hidden = true; });
    w.addEventListener('click', () => window.__clicks++);
  });
  const subShown = () => page.evaluate(() => !document.getElementById('sub').hidden);
  await type('gh'); await sleep(250); await type('/hovermenu'); await k('Enter'); await sleep(200);
  check('gh opens a hover menu without clicking', (await subShown()) && (await page.evaluate(() => window.__clicks)) === 0);
  await page.screenshot({ path: path.join(shots, '24-hover.png') });
  await k('f'); await sleep(250); await type('/submenu'); await k('Enter'); await sleep(200);
  check('f then reaches the menu entry', page.url().endsWith('#sub'), page.url());
  await k('Escape'); await sleep(150);
  check('Esc ends the hover', !(await subShown()));

  // ---------- jk leaves a text field ----------
  const focused = () => page.evaluate(() => document.activeElement?.id ?? '');
  await page.goto(url); await sleep(400);
  await type('gi'); await type('ajkb'); await sleep(100);
  check('jk is plain text by default', (await page.inputValue('#name')) === 'ajkb' && (await focused()) === 'name');
  await setSettingsEarly({ insertEscape: 'jk kj' }); await sleep(300);
  await page.fill('#name', ''); await page.focus('#name');
  await type('abjk'); await sleep(100);
  check('jk leaves an input and takes its letters back', (await page.inputValue('#name')) === 'ab' && (await focused()) === '', JSON.stringify([await page.inputValue('#name'), await focused()]));
  await page.focus('#notes'); await type('cdkj'); await sleep(100);
  check('kj leaves a textarea', (await page.inputValue('#notes')) === 'cd' && (await focused()) === '', await page.inputValue('#notes'));
  await page.focus('#notes'); await k('j'); await sleep(450); await k('k'); await sleep(100);
  check('j, a pause, k types both letters', (await page.inputValue('#notes')).includes('jk') && (await focused()) === 'notes', await page.inputValue('#notes'));
  await page.evaluate(() => {
    const d = document.createElement('div'); d.id = 'ce'; d.contentEditable = 'true'; d.textContent = 'x'; document.body.prepend(d);
    const p = document.createElement('input'); p.id = 'pw'; p.type = 'password'; document.body.prepend(p);
    const m = document.createElement('input'); m.id = 'em'; m.type = 'email'; document.body.prepend(m);
  });
  await page.focus('#ce'); await k('End'); await type('yjk'); await sleep(100);
  check('jk leaves a contenteditable', (await page.locator('#ce').textContent()) === 'xy' && (await focused()) === '', await page.locator('#ce').textContent());
  await page.focus('#em'); await type('mejk'); await sleep(100);
  check('jk leaves an email field', (await page.inputValue('#em')) === 'me' && (await focused()) === '', await page.inputValue('#em'));
  await page.focus('#pw'); await type('ajkb'); await sleep(100);
  check('a password may contain jk', (await page.inputValue('#pw')) === 'ajkb' && (await focused()) === 'pw');
  await ext(() => chrome.storage.sync.clear());
  await k('Escape'); await sleep(200);

  // ---------- site switch and "only" rules ----------
  await page.goto(url); await sleep(400);
  await page.evaluate(() => { window.__seen = []; addEventListener('keydown', (e) => window.__seen.push(e.key)); });
  const seenKeys = () => page.evaluate(() => { const s = window.__seen.join(''); window.__seen.length = 0; return s; });
  await k('Space'); await k('i'); await sleep(500);
  await page.screenshot({ path: path.join(shots, '25-site-off.png') });
  const ruleOff = await ext(() => chrome.storage.sync.get('settings').then((r) => r.settings?.siteRules));
  await seenKeys(); await k('j'); await sleep(200);
  check('<Space>i turns browsevim off for the site', ruleOff === url + '*' && (await seenKeys()) === 'j', String(ruleOff));
  await ext(() => chrome.storage.sync.clear()); await sleep(300);
  await ext((r) => chrome.storage.sync.set({ settings: { siteRules: r } }), `${url}* only j gg`); await sleep(300);
  await k('j'); await k('3'); await k('k'); await k('x'); await sleep(400);
  const seenOnly = await seenKeys();
  const yOnly = await page.evaluate(() => scrollY);
  await type('gg'); await sleep(700);
  check('an "only" rule keeps the listed keys and hands over the rest', seenOnly === '3kx' && yOnly > 30 && (await page.evaluate(() => scrollY)) === 0 && !page.isClosed(), `page saw ${seenOnly}, y=${yOnly}`);
  await ext(() => chrome.storage.sync.clear()); await sleep(300);

  // ---------- tab commands ----------
  {
  const t = [];
  for (const n of ['t1', 't2', 't3', 't4']) { const p = await ctx.newPage(); await p.goto(`${url}?${n}`); t.push(p); }
  await sleep(400);
  const strip = () => ext(() => chrome.tabs.query({}).then((ts) => ts.filter((x) => /\?t\d$/.test(x.url)).map((x) => ({ n: x.url.slice(-2), g: x.groupId, w: x.windowId, m: x.mutedInfo.muted }))));
  const names = async () => (await strip()).map((x) => x.n).join(' ');
  const on = async (p, s) => { await p.bringToFront(); await sleep(150); for (const key of s) await p.keyboard.press(key); await sleep(450); };
  await on(t[1], ['>', '>']);
  const right = await names();
  await on(t[1], ['2', '<', '<']);
  check('>> and 2<< move the tab', right === 't1 t3 t2 t4' && (await names()) === 't2 t1 t3 t4', `${right} → ${await names()}`);
  await on(t[1], ['2', 'Space', 'g', 'n']);
  let s = await strip();
  check('2<Space>gn groups this tab and the next', s[0].g !== -1 && s[0].g === s[1].g && s[2].g === -1, JSON.stringify(s.map((x) => x.g)));
  await on(t[2], ['Space', 'g', 'j']);
  s = await strip();
  const joined = s[2].g === s[0].g;
  await on(t[1], ['Space', 'g', 'l']);
  s = await strip();
  check('<Space>gj joins the neighbour group, <Space>gl leaves it', joined && s.find((x) => x.n === 't2').g === -1, JSON.stringify(s));
  await on(t[1], ['Space', 'm']);
  check('<Space>m mutes', (await strip()).find((x) => x.n === 't2').m === true);
  await on(t[3], ['W']); await sleep(500);
  s = await strip();
  const own = s.find((x) => x.n === 't4').w !== s.find((x) => x.n === 't1').w;
  await on(t[3], ['Space', 'w']); await sleep(400);
  s = await strip();
  check('W gives the tab its own window, <Space>w brings it back', own && s.find((x) => x.n === 't4').w === s.find((x) => x.n === 't1').w, JSON.stringify(s.map((x) => x.w)));
  await on(t[1], ['Space', 's']); await sleep(200);
  for (const key of ['/', 'd', 'o', 'c', 's', 'Enter']) await t[1].keyboard.press(key);
  await sleep(400);
  await t[1].screenshot({ path: path.join(shots, '26-split-note.png') });
  await on(t[0], ['Space', 'g', 'x']);
  check('<Space>gx closes the whole group', !/t1|t3/.test(await names()) && /t2/.test(await names()), await names());
  await ext((u) => chrome.tabs.query({}).then((ts) => chrome.tabs.update(ts.find((x) => x.url === u).id, { pinned: true })), url);
  await ext(() => chrome.tabs.getCurrent().then((x) => chrome.tabs.update(x.id, { pinned: true })));
  await on(t[1], ['Space', 'x', 'o']);
  const left = await ext(() => chrome.tabs.query({}).then((ts) => ts.map((x) => x.url)));
  check('<Space>xo closes the others but not pinned tabs', left.length === 3 && left.includes(url) && left.some((u) => u.endsWith('?t2')), left.join(' | '));
  await ext(() => chrome.tabs.query({ pinned: true }).then((ts) => Promise.all(ts.map((x) => chrome.tabs.update(x.id, { pinned: false })))));
  await t[1].close();
  await page.bringToFront(); await sleep(200);
  }

  // ---------- permissions ----------
  const warn = (perms, hosts) => ext(([p, h]) => new Promise((r) => chrome.management.getPermissionWarningsByManifest(JSON.stringify({
    manifest_version: 3, name: 'x', version: '1', permissions: p, ...(h && { host_permissions: ['<all_urls>'] }), content_scripts: [{ matches: ['<all_urls>'], js: ['a.js'] }],
  }), r)), [perms, hosts]);
  const was = ['tabs', 'history', 'bookmarks', 'sessions', 'storage', 'clipboardWrite'];
  const [w1, w2] = [await warn(was, false), await warn([...was, 'scripting'], true)];
  check('scripting + host access add no permission warning since 0.1.1', w1.length > 0 && w1.join() === w2.join(), JSON.stringify(w2));
} catch (e) {
  results.push('ERROR ' + (e.stack || e));
} finally {
  await finish();
}
