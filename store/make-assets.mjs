// Store images: real screenshots of the built extension on a demo page, framed with a caption,
// plus the promo tiles. Usage: npm run build && node store/make-assets.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.resolve(here, '../.output/chrome-mv3');
const out = path.join(here, 'assets');
const raw = path.join(out, 'raw');
fs.mkdirSync(raw, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- demo site ----------
const demo = fs.readFileSync(path.join(here, 'demo.html'), 'utf8');
const titles = {
  '/': 'Your first sourdough loaf',
  '/guides/starter': 'Keeping a sourdough starter alive',
  '/recipes/rye': 'Dark rye with caraway',
  '/recipes/focaccia': 'Overnight focaccia',
  '/notes/ovens': 'Baking without a Dutch oven',
  '/guides/folding': 'Stretch and fold, step by step',
  '/recipes/sourdough-pizza': 'Sourdough pizza in a home oven',
};
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(demo.replaceAll('{{TITLE}}', titles[p] ?? 'Lowtide'));
}).listen(0);
// Shown in the palette: a reserved example domain instead of 127.0.0.1:port.
const site = 'http://lowtide.example';

// ---------- browser ----------
// 1280 wide, and short enough that the whole viewport fits in the framed screenshot.
const W = 1280;
const H = 760;
const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'bv-assets-')), {
  channel: 'chromium',
  headless: true,
  viewport: { width: W, height: H },
  args: [
    `--disable-extensions-except=${ext}`,
    `--load-extension=${ext}`,
    `--host-resolver-rules=MAP lowtide.example:80 127.0.0.1:${server.address().port}`,
  ],
});
const extId = new URL((ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))).url()).host;
const probe = await ctx.newPage();
await probe.goto(`chrome-extension://${extId}/popup.html?probe`);
await probe.evaluate(async () => {
  const t = await chrome.tabs.getCurrent();
  await chrome.tabs.move(t.id, { index: 0 });
});

// Some history, open tabs and bookmarks for the palette.
const page = ctx.pages().find((p) => p !== probe) ?? (await ctx.newPage());
for (const p of ['/recipes/focaccia', '/notes/ovens', '/recipes/sourdough-pizza', '/guides/folding']) {
  await page.goto(site + p);
}
const extra = [];
for (const p of ['/guides/starter', '/recipes/rye']) {
  const t = await ctx.newPage();
  await t.goto(site + p);
  extra.push(t);
}
await probe.evaluate(async (site) => {
  await chrome.bookmarks.create({ title: 'Sourdough starter calculator', url: `${site}/tools/starter-calculator` });
  await chrome.bookmarks.create({ title: 'Sourdough pizza in a home oven', url: `${site}/recipes/sourdough-pizza` });
  // The helper page itself shouldn't show up in the palette's history.
  await chrome.history.deleteUrl({ url: location.href });
}, site);
await probe.close();
await page.bringToFront();
await page.goto(site + '/');
await sleep(600);

const k = (key) => page.keyboard.press(key);
const type = async (s) => { for (const ch of s) await k(ch === ' ' ? 'Space' : ch); };
const shot = async (name, p = page) => p.screenshot({ path: path.join(raw, `${name}.png`) });
const reset = async () => {
  for (let i = 0; i < 3; i++) await k('Escape');
  await page.evaluate(() => { getSelection()?.removeAllRanges(); scrollTo(0, 0); });
  await sleep(200);
};

// 1. hints
await k('f'); await sleep(400);
await shot('hints');
await reset();

// 2. search
await k('/'); await type('starter'); await sleep(500);
await shot('find');
await k('Enter'); await reset();

// 3. visual mode: from a search match, extend by words
await k('/'); await type('stretches'); await sleep(300); await k('Enter'); await sleep(200);
await k('v'); for (let i = 0; i < 9; i++) await k('e');
await sleep(400);
await shot('visual');
await reset();

// 4. palette
await k('o'); await sleep(300); await type('sour'); await sleep(700);
await shot('palette');
await reset();

// 5. which-key
await k('g'); await sleep(1200);
await shot('whichkey');
await reset();

// 6. new tab page
const nt = await ctx.newPage();
await nt.goto(`chrome-extension://${extId}/newtab.html?focus`);
await sleep(800);
await shot('newtab', nt);
await nt.close();

for (const t of extra) await t.close();
await ctx.close();
server.close();

// ---------- framing ----------
const scenes = [
  ['1-hints', 'hints', 'Click anything without the mouse', 'Press f, type a label — or type the text you see'],
  ['2-search', 'find', 'Search the page like in vim', '/ highlights as you type · n and N jump between matches'],
  ['3-visual', 'visual', 'Select text with motions', 'v, then w e b j k { } — y copies, s searches the web'],
  ['4-palette', 'palette', 'Tabs, history and bookmarks in one place', 'o to go anywhere · b to switch tabs · : for commands'],
  ['5-newtab', 'newtab', 'A new tab that starts with the keyboard', 'Start typing — no clicking into a search box'],
  ['6-whichkey', 'whichkey', 'Never memorise a key', 'After g, y or Space a panel shows what comes next · ? shows all'],
];

const b64 = (f) => fs.readFileSync(f).toString('base64');
const icon = `data:image/png;base64,${b64(path.join(here, '../public/icon/128.png'))}`;
const bg = 'radial-gradient(1200px 600px at 15% -10%, #4c1d95 0%, transparent 60%), linear-gradient(160deg, #18181b 0%, #0c0a14 100%)';
const font = `system-ui, 'Segoe UI Variable Display', 'Segoe UI', Roboto, sans-serif`;

const browser = await chromium.launch({ channel: 'chromium' });
const comp = await browser.newPage();
const render = async (html, w, h, file) => {
  await comp.setViewportSize({ width: w, height: h });
  await comp.setContent(`<body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${bg};font-family:${font}">${html}</body>`);
  await comp.screenshot({ path: path.join(out, file) });
};

for (const [file, rawName, title, sub] of scenes) {
  const img = `data:image/png;base64,${b64(path.join(raw, `${rawName}.png`))}`;
  await render(
    `<div style="position:absolute;left:80px;top:34px;right:80px;display:flex;align-items:center;gap:18px;color:#fafafa">
       <div style="flex:1"><div style="font-size:32px;font-weight:700;letter-spacing:-.02em">${title}</div>
       <div style="margin-top:6px;font-size:17px;color:#c4b5fd">${sub}</div></div>
       <img src="${icon}" style="width:56px;height:56px;margin-right:-8px">
     </div>
     <div style="position:absolute;left:80px;top:136px;width:1120px;height:700px;border-radius:14px 14px 0 0;overflow:hidden;
       box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08)">
       <img src="${img}" style="display:block;width:1120px">
     </div>`,
    1280, 800, `screenshot-${file}.png`,
  );
}

// Promo tiles: the icon, the name, and a few hint labels as decoration.
const pill = (t, x, y, s = 1) =>
  `<span style="position:absolute;left:${x}px;top:${y}px;transform:scale(${s});padding:4px 7px 3px;border-radius:6px;
     font:700 14px ui-monospace,'Cascadia Code',Consolas,monospace;background:#fafafa;color:#18181b;
     box-shadow:0 2px 8px rgba(0,0,0,.4)">${t}</span>`;
await render(
  `<img src="${icon}" style="position:absolute;left:34px;top:56px;width:92px">
   <div style="position:absolute;left:140px;top:62px;color:#fafafa">
     <div style="font-size:40px;font-weight:750;letter-spacing:-.03em">browsevim</div>
     <div style="font-size:16px;color:#c4b5fd;margin-top:2px">vim motions for the web</div>
   </div>
   <div style="position:absolute;left:40px;bottom:36px;display:flex;gap:10px;font:600 13px ui-monospace,Consolas,monospace;color:#a1a1aa">
     <span>f hints</span><span>·</span><span>/ search</span><span>·</span><span>v visual</span><span>·</span><span>o palette</span>
   </div>
   ${pill('sa', 360, 26, 0.9)}${pill('j', 392, 182, 0.8)}`,
  440, 280, 'promo-small-440x280.png',
);
await render(
  `<img src="${icon}" style="position:absolute;left:110px;top:150px;width:140px">
   <div style="position:absolute;left:280px;top:158px;color:#fafafa">
     <div style="font-size:64px;font-weight:750;letter-spacing:-.03em">browsevim</div>
     <div style="font-size:24px;color:#c4b5fd;margin-top:4px">Modern, lightweight vim motions for the browser</div>
   </div>
   <div style="position:absolute;left:116px;bottom:118px;display:flex;gap:14px;font:600 18px ui-monospace,Consolas,monospace;color:#a1a1aa">
     <span>f hints</span><span>·</span><span>/ search</span><span>·</span><span>v visual</span><span>·</span><span>o palette</span><span>·</span><span>m marks</span>
   </div>
   <div style="position:absolute;right:-60px;top:70px;width:520px;height:420px;border-radius:14px;overflow:hidden;transform:rotate(-4deg);
     box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08)">
     <img src="data:image/png;base64,${b64(path.join(raw, 'hints.png'))}" style="display:block;width:900px;margin:-10px 0 0 -10px">
   </div>`,
  1400, 560, 'promo-marquee-1400x560.png',
);
// GitHub social preview (Settings → Social preview): what links to the repo unfurl into.
await render(
  `<img src="${icon}" style="position:absolute;left:96px;top:120px;width:120px">
   <div style="position:absolute;left:244px;top:122px;color:#fafafa">
     <div style="font-size:64px;font-weight:750;letter-spacing:-.03em">browsevim</div>
     <div style="font-size:26px;color:#c4b5fd;margin-top:4px">Modern, lightweight vim motions for the browser</div>
   </div>
   <div style="position:absolute;left:100px;top:330px;width:1080px;height:360px;border-radius:14px;overflow:hidden;
     box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08)">
     <img src="data:image/png;base64,${b64(path.join(raw, 'hints.png'))}" style="display:block;width:1080px">
   </div>`,
  1280, 640, 'social-preview-1280x640.png',
);
await browser.close();
fs.rmSync(raw, { recursive: true });
console.log('store images written to', out);
