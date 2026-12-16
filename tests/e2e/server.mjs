// The pages the e2e tests drive: the playground, and /frames (127.0.0.1) which embeds /inner
// from localhost (another origin), which embeds /leaf from 127.0.0.1 again.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function startServer() {
  const html = fs.readFileSync(path.join(here, 'playground.html'));
  // Pages with iframes: /frames (127.0.0.1) embeds /inner from localhost (another origin), which
  // embeds /leaf from 127.0.0.1 again.
  const framePages = {
    '/frames': (p) => `<!doctype html><meta charset="utf-8"><title>frames</title>
      <body style="font:15px system-ui;margin:30px"><h1>Frames</h1><p><a href="#top-clicked">Top link</a> · ocelot one</p>
      <iframe src="http://localhost:${p}/inner" style="width:640px;height:260px;border:1px solid #bbb"></iframe>
      <p>ocelot four</p></body>`,
    '/inner': (p) => `<!doctype html><meta charset="utf-8"><body style="font:15px system-ui;margin:12px">
      <p><a href="#inner-link">Inner link</a> <button onclick="out.textContent='inner-clicked'">Inner button</button>
      <input placeholder="Your name"> <span id="out">none</span></p><p>ocelot two</p>
      <iframe src="http://127.0.0.1:${p}/leaf" style="width:420px;height:110px;border:1px solid #ddd"></iframe></body>`,
    '/leaf': () => `<!doctype html><meta charset="utf-8"><body style="font:15px system-ui;margin:10px">
      <button onclick="out.textContent='leaf-clicked'">Leaf button</button> <span id="out">none</span><p>ocelot three</p></body>`,
  };
  const server = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    const page = framePages[new URL(req.url, 'http://x').pathname];
    res.end(page ? page(server.address().port) : html);
  }).listen(0);
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/`;
  return { server, url, port };
}
