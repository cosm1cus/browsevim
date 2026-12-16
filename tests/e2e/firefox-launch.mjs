// Starts Playwright's Firefox with the Firefox build installed as a temporary add-on.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { firefox } from 'playwright-core';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../..');
const dir = path.join(root, '.output/firefox-mv2');

/** A tiny client for Firefox's remote debugging protocol (what web-ext and about:debugging use). */
class Rdp {
  static async connect(port) {
    const net = await import('node:net');
    for (let attempt = 0; attempt < 40; attempt++) {
      try {
        const sock = await new Promise((resolve, reject) => {
          const s = net.connect(port, '127.0.0.1', () => resolve(s));
          s.on('error', reject);
        });
        const rdp = new Rdp(sock);
        await rdp.next((m) => m.applicationType);
        return rdp;
      } catch (e) {
        if (!String(e).includes('ECONNREFUSED')) throw e;
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    throw new Error('Firefox debugger server did not start');
  }

  constructor(sock) {
    this.sock = sock;
    this.buf = Buffer.alloc(0);
    this.waiters = [];
    sock.on('data', (d) => {
      this.buf = Buffer.concat([this.buf, d]);
      for (;;) {
        const colon = this.buf.indexOf(':');
        if (colon < 0) return;
        const len = Number(this.buf.subarray(0, colon).toString());
        if (this.buf.length < colon + 1 + len) return;
        const msg = JSON.parse(this.buf.subarray(colon + 1, colon + 1 + len).toString());
        this.buf = this.buf.subarray(colon + 1 + len);
        const w = this.waiters.findIndex((x) => x.match(msg));
        if (w >= 0) this.waiters.splice(w, 1)[0].resolve(msg);
      }
    });
  }

  next(match) {
    return new Promise((resolve) => this.waiters.push({ match, resolve }));
  }

  /** Sends a request and resolves with the first reply from that actor. */
  request(to, type, extra = {}) {
    const reply = this.next((m) => m.from === to && !m.type);
    const s = JSON.stringify({ to, type, ...extra });
    this.sock.write(`${Buffer.byteLength(s)}:${s}`);
    return reply.then((m) => {
      if (m.error) throw new Error(`${m.error}: ${m.message}`);
      return m;
    });
  }

  close() {
    this.sock.end();
  }
}

/** Installs an unpacked add-on (as web-ext does) and returns a way to run code in its background page. */
async function installTemporaryAddon(port, addonPath) {
  const rdp = await Rdp.connect(port);
  const root = await rdp.request('root', 'getRoot');
  await rdp.request(root.addonsActor, 'installTemporaryAddon', { addonPath, openDevTools: false });
  const { addons } = await rdp.request('root', 'listAddons');
  const id = JSON.parse(fs.readFileSync(path.join(addonPath, 'manifest.json'), 'utf8')).browser_specific_settings.gecko.id;
  const addon = addons.find((a) => a.id === id);
  let console_ = null;
  /** Evaluates an expression in the background page; a promise is awaited. Returns JSON values. */
  const evalBackground = async (expr) => {
    if (!console_) {
      // Current Firefox: descriptor → watcher → frame targets; the background page is one of them.
      const w = await rdp.request(addon.actor, 'getWatcher', { isServerTargetSwitchingEnabled: true });
      const watcher = w.actor ?? w.from;
      const forms = [];
      const collect = (m) => {
        if (m.type === 'target-available-form' && m.target) forms.push(m.target);
        return false;
      };
      rdp.waiters.push({ match: collect, resolve() {} });
      await rdp.request(watcher, 'watchTargets', { targetType: 'frame' });
      await new Promise((r) => setTimeout(r, 300));
      const bg = forms.find((f) => /background/.test(f.url ?? '')) ?? forms[0];
      if (!bg) throw new Error('no background target');
      console_ = bg.consoleActor;
    }
    const key = `__bv${Math.random().toString(36).slice(2)}`;
    const run = (text) => {
      const done = rdp.next((m) => m.from === console_ && m.type === 'evaluationResult');
      return rdp.request(console_, 'evaluateJSAsync', { text }).then(() => done);
    };
    await run(`window.${key} = undefined; Promise.resolve((${expr})).then((v) => (window.${key} = JSON.stringify({ v: v ?? null })), (e) => (window.${key} = JSON.stringify({ e: String(e) }))); 0`);
    for (let i = 0; i < 50; i++) {
      const r = await run(`window.${key} ?? ''`);
      const out = typeof r.result === 'string' ? r.result : r.result?.initial ?? '';
      if (out) {
        const parsed = JSON.parse(out);
        if (parsed.e) throw new Error(parsed.e);
        return parsed.v;
      }
      await new Promise((res) => setTimeout(res, 100));
    }
    throw new Error('background evaluation timed out');
  };
  return { addon, evalBackground, rdp };
}

export async function launchFirefox({ headless = true, dir: addonDir = dir } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bvff-'));
  const rdp = 6000 + Math.floor(Math.random() * 2000);
  const ctx = await firefox.launchPersistentContext(profile, {
    headless,
    args: ['-start-debugger-server', String(rdp)],
    viewport: { width: 1200, height: 800 },
    firefoxUserPrefs: {
      'devtools.debugger.remote-enabled': true,
      'devtools.chrome.enabled': true,
      'devtools.debugger.prompt-connection': false,
    },
  });
  const { addon, evalBackground, rdp: client } = await installTemporaryAddon(rdp, addonDir);
  return { ctx, base: addon.manifestURL.replace(/manifest\.json$/, ''), addon, evalBackground, close: () => client.close() };
}
