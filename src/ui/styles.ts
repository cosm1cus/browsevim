export const CSS = /* css */ `
:host { all: initial; }
* { box-sizing: border-box; }

.root {
  --font: ui-sans-serif, system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", Roboto, sans-serif;
  --mono: ui-monospace, "SF Mono", "Cascadia Code", "JetBrains Mono", Menlo, Consolas, monospace;
  position: fixed; inset: 0; pointer-events: none;
  font-family: var(--font); -webkit-font-smoothing: antialiased;
}
/* Hint pills contrast with the page; panels blend with it. */
.root[data-page="light"] {
  --pill-bg: #141416; --pill-fg: #fafafa; --pill-dim: rgba(250,250,250,.38);
  --ring: #7c3aed; --ring-fg: #fff;
  --panel-bg: rgba(255,255,255,.94); --panel-fg: #18181b; --panel-muted: #71717a;
  --panel-border: rgba(0,0,0,.08); --panel-sel: rgba(124,58,237,.09); --kbd-bg: rgba(0,0,0,.055);
  --hl: #6d28d9; --shadow: 0 1px 2px rgba(0,0,0,.06), 0 12px 40px rgba(0,0,0,.16);
}
.root[data-page="dark"] {
  --pill-bg: #f4f4f5; --pill-fg: #111113; --pill-dim: rgba(17,17,19,.36);
  --ring: #a78bfa; --ring-fg: #111113;
  --panel-bg: rgba(24,24,27,.94); --panel-fg: #f4f4f5; --panel-muted: #a1a1aa;
  --panel-border: rgba(255,255,255,.09); --panel-sel: rgba(167,139,250,.15); --kbd-bg: rgba(255,255,255,.08);
  --hl: #c4b5fd; --shadow: 0 1px 2px rgba(0,0,0,.3), 0 16px 48px rgba(0,0,0,.5);
}

.panel {
  background: var(--panel-bg); color: var(--panel-fg);
  border: 1px solid var(--panel-border); box-shadow: var(--shadow);
  -webkit-backdrop-filter: blur(18px) saturate(1.5); backdrop-filter: blur(18px) saturate(1.5);
}

kbd {
  display: inline-block; min-width: 20px; padding: 2px 6px; border-radius: 5px;
  font: 600 11.5px/1.35 var(--mono); text-align: center;
  background: var(--kbd-bg); color: var(--hl);
}
mark { background: none; color: var(--hl); font-weight: 650; }
.muted { color: var(--panel-muted); }

/* ---------- hints ---------- */
.hint {
  position: fixed; z-index: 2; white-space: nowrap;
  padding: 3px 5px 2px; border-radius: 5px;
  font: 650 11.5px/1 var(--mono); letter-spacing: .04em;
  background: var(--pill-bg); color: var(--pill-fg);
  box-shadow: 0 1px 3px rgba(0,0,0,.28), 0 0 0 1px rgba(127,127,127,.18);
  animation: pop .11s ease-out both;
}
.hint .typed { color: var(--pill-dim); }
.hint.done { background: color-mix(in srgb, var(--pill-bg) 35%, transparent); color: var(--pill-dim); text-decoration: line-through; box-shadow: none; }
.hint.sel { background: var(--ring); color: var(--ring-fg); }
.hint[hidden] { display: none; }
@keyframes pop { from { opacity: 0; transform: scale(.8); } to { opacity: 1; transform: none; } }

.ring {
  position: fixed; z-index: 1; border-radius: 6px;
  box-shadow: 0 0 0 2px var(--ring), 0 0 0 6px color-mix(in srgb, var(--ring) 22%, transparent);
  transition: left .1s ease, top .1s ease, width .1s ease, height .1s ease;
}
.vcursor {
  position: fixed; pointer-events: none; border-radius: 2px;
  background: color-mix(in srgb, var(--ring) 55%, transparent);
  box-shadow: 0 0 0 1px var(--ring);
  animation: vblink 1.06s steps(1) infinite;
}
.vcursor.visual, .vcursor.line { background: color-mix(in srgb, var(--ring) 35%, transparent); animation: none; }
.vcursor.bar { background: var(--ring); box-shadow: none; }
@keyframes vblink { 50% { opacity: .25; } }
.ring.flash { animation: flash .38s ease-out forwards; }
@keyframes flash { 0% { opacity: 1; } 100% { opacity: 0; transform: scale(1.03); } }

/* ---------- bottom status / toast / showcmd ---------- */
.status {
  position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);
  display: flex; align-items: center; gap: 10px; max-width: 92vw;
  padding: 7px 14px; border-radius: 999px;
  font: 500 12.5px/1.3 var(--font); white-space: nowrap;
  animation: rise .14s ease-out both;
}
.status .mode { font: 700 10.5px/1 var(--mono); letter-spacing: .08em; color: var(--hl); }
.status .query { font-family: var(--mono); color: var(--panel-fg); }
.status .sep { width: 1px; align-self: stretch; background: var(--panel-border); }
@keyframes rise { from { opacity: 0; transform: translate(-50%, 6px); } to { opacity: 1; transform: translate(-50%, 0); } }

.showcmd {
  position: fixed; right: 16px; bottom: 16px; padding: 5px 10px; border-radius: 8px;
  font: 600 12px/1.2 var(--mono); color: var(--hl);
}

/* ---------- which-key ---------- */
.whichkey {
  position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);
  width: max-content; max-width: min(880px, 94vw);
  padding: 12px 16px 14px; border-radius: 14px;
  display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 5px 22px;
  min-width: min(460px, 94vw);
  animation: rise .14s ease-out both;
}
.wk-title { grid-column: 1 / -1; display: flex; gap: 8px; align-items: center; margin-bottom: 4px;
  font: 600 11px/1 var(--mono); letter-spacing: .06em; text-transform: uppercase; color: var(--panel-muted); }
.wk-item { display: flex; gap: 10px; align-items: center; font-size: 12.5px; min-width: 0; }
.wk-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wk-item .prefix { color: var(--hl); font-weight: 600; }

/* ---------- help ---------- */
.backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.18); pointer-events: auto; animation: fade .12s ease-out both; }
@keyframes fade { from { opacity: 0; } }
.help {
  position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: min(980px, 94vw); max-height: 86vh; overflow: auto; pointer-events: auto;
  padding: 22px 26px; border-radius: 18px;
  animation: zoom .14s ease-out both;
}
@keyframes zoom { from { opacity: 0; transform: translate(-50%, -48%) scale(.98); } }
.help h1 { margin: 0 0 4px; font: 650 17px/1.3 var(--font); }
.help .sub { margin: 0 0 18px; font-size: 12.5px; }
.help .cols { columns: 3 250px; column-gap: 30px; }
.help section { break-inside: avoid; margin-bottom: 18px; }
.help h2 { margin: 0 0 8px; font: 700 10.5px/1 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--panel-muted); }
.help .row { display: flex; align-items: center; gap: 10px; padding: 3px 0; font-size: 12.5px; }
.help .row .keys { min-width: 64px; display: flex; gap: 3px; }

/* ---------- palette ---------- */
.palette {
  position: fixed; left: 50%; top: 13vh; transform: translateX(-50%);
  width: min(680px, 92vw); border-radius: 16px; overflow: hidden; pointer-events: auto;
  animation: drop .14s ease-out both;
}
@keyframes drop { from { opacity: 0; transform: translate(-50%, -6px) scale(.99); } }
.p-head { display: flex; align-items: center; gap: 10px; padding: 0 14px; border-bottom: 1px solid var(--panel-border); }
.p-scope { font: 700 10.5px/1 var(--mono); letter-spacing: .06em; text-transform: uppercase;
  color: var(--hl); background: var(--panel-sel); padding: 5px 7px; border-radius: 6px; }
.p-input { all: unset; flex: 1; min-width: 0; padding: 15px 2px; font: 400 16px/1.3 var(--font); color: var(--panel-fg); caret-color: var(--hl); }
.p-input::placeholder { color: var(--panel-muted); }
.p-list { max-height: min(430px, 58vh); overflow-y: auto; padding: 6px; scrollbar-width: thin; }
.p-item { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: 10px; }
.p-item.sel { background: var(--panel-sel); }
.p-main { flex: 1; min-width: 0; }
.p-title, .p-url { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.p-title { font-size: 13.5px; line-height: 1.35; }
.p-url { font-size: 11.5px; line-height: 1.35; color: var(--panel-muted); }
.p-kind { flex: none; font: 600 9.5px/1 var(--mono); letter-spacing: .07em; text-transform: uppercase;
  color: var(--panel-muted); padding: 4px 6px; border-radius: 5px; background: var(--kbd-bg); }
.p-item.sel .p-kind { color: var(--hl); }
.p-empty { padding: 22px; text-align: center; font-size: 13px; color: var(--panel-muted); }
.p-foot { display: flex; flex-wrap: wrap; gap: 6px 16px; padding: 8px 14px; border-top: 1px solid var(--panel-border);
  font-size: 11.5px; color: var(--panel-muted); }
.p-foot kbd { font-size: 10.5px; padding: 1px 5px; margin-right: 3px; }

/* popup variant (toolbar button / global shortcut): fills the popup window */
.palette.popup {
  inset: 0; top: 0; left: 0; transform: none; width: auto; border: 0; border-radius: 0;
  box-shadow: none; display: flex; flex-direction: column; animation: none;
  -webkit-backdrop-filter: none; backdrop-filter: none;
}
.palette.popup .p-list { flex: 1; max-height: none; }

/* new tab page: always open, roomier */
.palette.newtab { top: 22vh; width: min(720px, 92vw); animation: none; }
.palette.newtab .p-list { max-height: min(520px, 56vh); }

/* ---------- find bar ---------- */
.findbar {
  position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);
  width: min(560px, 92vw); display: flex; align-items: center; gap: 10px;
  padding: 5px 10px 5px 14px; border-radius: 12px; pointer-events: auto;
  animation: rise .14s ease-out both;
}
.f-slash { font: 700 15px/1 var(--mono); color: var(--hl); }
.f-input { all: unset; flex: 1; min-width: 0; padding: 7px 0; font: 400 14.5px/1.3 var(--font); color: var(--panel-fg); caret-color: var(--hl); }
.f-input::placeholder { color: var(--panel-muted); }
.f-count { font: 600 11.5px/1 var(--mono); white-space: nowrap; }
.f-hints { display: flex; align-items: center; gap: 4px; font-size: 11px; white-space: nowrap; }
.f-hints kbd { font-size: 10.5px; padding: 1px 5px; }

@media (prefers-reduced-motion: reduce) {
  * { animation: none !important; transition: none !important; }
}
`;
