// Renders store/icon.svg to the PNG sizes browsers and stores want. Usage: node store/make-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const svg = fs.readFileSync(path.join(here, 'icon.svg'), 'utf8');
const out = path.join(here, '../public/icon');
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();
const render = async (size, file, pad = 0) => {
  await page.setViewportSize({ width: size, height: size });
  const inner = size - pad * 2;
  await page.setContent(`<body style="margin:0;background:transparent">
    <img style="display:block;margin:${pad}px;width:${inner}px;height:${inner}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`);
  await page.screenshot({ path: file, omitBackground: true });
};
for (const size of [16, 32, 48, 96]) await render(size, path.join(out, `${size}.png`));
// Chrome Web Store: 128×128 with the artwork in the middle 96×96.
await render(128, path.join(out, '128.png'), 16);
await browser.close();
console.log('icons written to', out);
