import { browser } from 'wxt/browser';
import { AVAILABLE_COMMANDS, DEFAULT_MAPPINGS } from '../../core/commandList';
import { displaySeq } from '../../core/keys';
import type { Group } from '../../core/keymap';
import { makeLabels } from '../../core/labels';
import {
  applyMappings, DEFAULT_SETTINGS, effectiveMappings, INSERT_ESCAPES, loadSettings, normalize, onSettingsChanged, parseMappings, parseSiteRules, prefixConflicts, saveSettings,
  SEARCH_ENGINES, siteRulesFor, validateAlphabet, validateSearchEngine, type InsertEscape, type Problem, type Settings, type Theme,
} from '../../core/settings';
import { BUILTIN_SITE_RULES, ruleFor } from '../../core/sites';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const ui = {
  status: $('status'),
  engine: $<HTMLSelectElement>('engine'),
  engineUrl: $<HTMLInputElement>('engineUrl'),
  engineError: $('engineError'),
  step: $<HTMLInputElement>('step'),
  stepOut: $<HTMLOutputElement>('stepOut'),
  smooth: $<HTMLInputElement>('smooth'),
  insertEscape: $<HTMLSelectElement>('insertEscape'),
  newTab: $<HTMLInputElement>('newTab'),
  newTabFocus: $<HTMLInputElement>('newTabFocus'),
  alphabet: $<HTMLInputElement>('alphabet'),
  alphabetError: $('alphabetError'),
  alphabetPreview: $('alphabetPreview'),
  theme: $('theme'),
  mappings: $<HTMLTextAreaElement>('mappings'),
  mappingProblems: $('mappingProblems'),
  cmdFilter: $<HTMLInputElement>('cmdFilter'),
  cmdTable: $<HTMLTableElement>('cmdTable'),
  siteRules: $<HTMLTextAreaElement>('siteRules'),
  siteProblems: $('siteProblems'),
  builtin: $<HTMLInputElement>('builtin'),
  builtinList: $('builtinList'),
  testUrl: $<HTMLInputElement>('testUrl'),
  testResult: $('testResult'),
  globalTable: $<HTMLTableElement>('globalTable'),
};

let settings: Settings = { ...DEFAULT_SETTINGS };
let saveTimer = 0;
const CUSTOM = '__custom';

// ---------- save ----------

function setStatus(state: 'idle' | 'saving' | 'warn', text: string): void {
  ui.status.dataset.state = state;
  ui.status.textContent = text;
}

function problemCount(): number {
  return parseMappings(settings.mappings).problems.length + parseSiteRules(settings.siteRules).problems.length;
}

function scheduleSave(): void {
  setStatus('saving', 'Saving…');
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    saveTimer = 0;
    await saveSettings(settings);
    const n = problemCount();
    setStatus(n ? 'warn' : 'idle', n ? `Saved · ${n} line${n > 1 ? 's' : ''} ignored` : 'Saved');
  }, 350);
}

function update(patch: Partial<Settings>): void {
  settings = { ...settings, ...patch };
  scheduleSave();
}

// ---------- general ----------

function renderEngine(): void {
  const preset = SEARCH_ENGINES.find((e) => e.url === settings.searchEngine);
  ui.engine.value = preset ? preset.url : CUSTOM;
  ui.engineUrl.hidden = !!preset;
  ui.engineUrl.value = settings.searchEngine;
  ui.engineError.textContent = '';
  ui.engineUrl.removeAttribute('aria-invalid');
}

function renderAlphabetPreview(alpha: string): void {
  ui.alphabetPreview.replaceChildren(...makeLabels(24, alpha).map((l) => h('span', undefined, l)));
}

function renderTheme(): void {
  for (const b of ui.theme.querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.value === settings.theme));
}

function initGeneral(): void {
  for (const e of SEARCH_ENGINES) ui.engine.append(new Option(e.name, e.url));
  ui.engine.append(new Option('Custom…', CUSTOM));
  ui.engine.addEventListener('change', () => {
    if (ui.engine.value === CUSTOM) {
      ui.engineUrl.hidden = false;
      ui.engineUrl.focus();
      ui.engineUrl.select();
    } else {
      update({ searchEngine: ui.engine.value });
      renderEngine();
    }
  });
  ui.engineUrl.addEventListener('input', () => {
    const err = validateSearchEngine(ui.engineUrl.value.trim());
    ui.engineError.textContent = err ?? '';
    ui.engineUrl.toggleAttribute('aria-invalid', !!err);
    if (!err) update({ searchEngine: ui.engineUrl.value.trim() });
  });

  ui.step.addEventListener('input', () => {
    ui.stepOut.value = `${ui.step.value} px`;
    update({ scrollStep: Number(ui.step.value) });
  });
  ui.smooth.addEventListener('change', () => update({ smoothScroll: ui.smooth.checked }));
  for (const e of INSERT_ESCAPES) ui.insertEscape.append(new Option(e.name, e.value));
  ui.insertEscape.addEventListener('change', () => update({ insertEscape: ui.insertEscape.value as InsertEscape }));
  ui.newTab.addEventListener('change', () => {
    update({ newTab: ui.newTab.checked });
    ui.newTabFocus.disabled = !ui.newTab.checked;
  });
  ui.newTabFocus.addEventListener('change', () => update({ newTabFocus: ui.newTabFocus.checked }));

  ui.alphabet.addEventListener('input', () => {
    const a = ui.alphabet.value.trim().toLowerCase();
    const err = validateAlphabet(a);
    ui.alphabetError.textContent = err ?? '';
    ui.alphabet.toggleAttribute('aria-invalid', !!err);
    if (!err) {
      renderAlphabetPreview(a);
      update({ hintAlphabet: a });
    }
  });

  ui.theme.addEventListener('click', (e) => {
    const v = (e.target as HTMLElement).closest('button')?.dataset.value as Theme | undefined;
    if (!v) return;
    update({ theme: v });
    renderTheme();
  });
}

// ---------- keys ----------

function renderProblems(list: HTMLElement, problems: Problem[], warnings: string[] = []): void {
  list.replaceChildren(
    ...problems.map((p) => {
      const li = h('li');
      li.append(h('b', undefined, `line ${p.line}`), p.message);
      return li;
    }),
    ...warnings.map((w) => {
      const li = h('li', 'warn');
      li.append(h('b', undefined, 'note'), w);
      return li;
    }),
  );
}

function renderMappingProblems(): void {
  const { ops, problems } = parseMappings(settings.mappings);
  renderProblems(ui.mappingProblems, problems, prefixConflicts(applyMappings(DEFAULT_MAPPINGS, ops)));
}

const GROUPS: Group[] = ['Scroll', 'Page', 'Hints', 'Find', 'Visual', 'Tabs', 'Split', 'Open', 'Clipboard', 'Modes'];

function renderCommands(): void {
  const q = ui.cmdFilter.value.trim().toLowerCase();
  const keysById = new Map<string, string[]>();
  for (const [k, id] of effectiveMappings(DEFAULT_MAPPINGS, settings.mappings)) keysById.set(id, [...(keysById.get(id) ?? []), k]);
  const body = h('tbody');
  for (const group of GROUPS) {
    const cmds = AVAILABLE_COMMANDS.filter((c) => c.group === group && (!q || `${c.id} ${c.desc}`.toLowerCase().includes(q)));
    if (!cmds.length) continue;
    const gr = h('tr', 'group');
    const gtd = h('td', undefined, group);
    gtd.colSpan = 3;
    gr.append(gtd);
    body.append(gr);
    for (const c of cmds) {
      const tr = h('tr', 'cmd');
      tr.title = `Add "map … ${c.id}"`;
      tr.dataset.id = c.id;
      const keys = h('td', 'keys');
      const ks = keysById.get(c.id) ?? [];
      if (ks.length) keys.append(...ks.map((k) => h('kbd', undefined, displaySeq(k))));
      else keys.append(h('kbd', 'none', 'not mapped'));
      tr.append(h('td', undefined, c.desc), h('td', 'id', c.id), keys);
      body.append(tr);
    }
  }
  ui.cmdTable.replaceChildren(body);
}

function addMapLine(id: string): void {
  const ta = ui.mappings;
  const prefix = ta.value && !ta.value.endsWith('\n') ? '\n' : '';
  const line = `map KEYS ${id}`;
  ta.value += prefix + line;
  const start = ta.value.length - line.length + 4;
  ta.focus();
  ta.setSelectionRange(start, start + 4);
  ta.dispatchEvent(new Event('input'));
}

function initKeys(): void {
  ui.mappings.addEventListener('input', () => {
    update({ mappings: ui.mappings.value });
    renderMappingProblems();
    renderCommands();
  });
  ui.cmdFilter.addEventListener('input', renderCommands);
  ui.cmdTable.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('tr.cmd')?.dataset.id;
    if (id) addMapLine(id);
  });
}

// ---------- sites ----------

function renderSites(): void {
  renderProblems(ui.siteProblems, parseSiteRules(settings.siteRules).problems);
  ui.builtinList.classList.toggle('off', !settings.builtinSiteRules);
  ui.builtinList.replaceChildren(...BUILTIN_SITE_RULES.map((r) => h('li', undefined, r.note ?? r.match.source)));
  renderTest();
}

function renderTest(): void {
  const url = ui.testUrl.value.trim();
  ui.testResult.textContent = '';
  if (!url) return;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    ui.testResult.dataset.kind = '';
    ui.testResult.textContent = 'enter a full URL';
    return;
  }
  const rule = ruleFor(url, siteRulesFor(settings));
  if (!rule || !(rule.disabled || rule.pass || rule.only)) {
    ui.testResult.dataset.kind = 'on';
    ui.testResult.textContent = 'all keys active';
  } else if (rule.disabled) {
    ui.testResult.dataset.kind = 'off';
    ui.testResult.textContent = 'browsevim off';
  } else if (rule.only) {
    ui.testResult.dataset.kind = 'pass';
    ui.testResult.textContent = `only: ${rule.only.map(displaySeq).join(' ')}`;
  } else {
    ui.testResult.dataset.kind = 'pass';
    ui.testResult.textContent = `site keeps: ${rule.pass!.map(displaySeq).join(' ')}`;
  }
}

function initSites(): void {
  ui.siteRules.addEventListener('input', () => {
    update({ siteRules: ui.siteRules.value });
    renderSites();
  });
  ui.builtin.addEventListener('change', () => {
    update({ builtinSiteRules: ui.builtin.checked });
    renderSites();
  });
  ui.testUrl.addEventListener('input', renderTest);
}

// ---------- global shortcuts ----------

const isFirefox = navigator.userAgent.includes('Firefox/');

async function renderGlobal(): Promise<void> {
  const cmds = (await browser.commands?.getAll().catch(() => [])) ?? [];
  const body = h('tbody');
  for (const c of cmds) {
    const tr = h('tr');
    const keys = h('td', 'keys');
    keys.append(c.shortcut ? h('kbd', undefined, c.shortcut) : h('kbd', 'none', 'not set'));
    const desc = c.description || (c.name?.startsWith('_execute') ? 'Open the palette (popup) on any page' : c.name ?? '');
    tr.append(h('td', undefined, desc), keys);
    body.append(tr);
  }
  ui.globalTable.replaceChildren(body);
  $('openShortcuts').addEventListener('click', () => {
    void browser.tabs.create({ url: isFirefox ? 'about:addons' : 'chrome://extensions/shortcuts' });
  });
}

// ---------- backup ----------

function initBackup(): void {
  const msg = $('backupMsg');
  $('export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ browsevim: 1, settings }, null, 2)], { type: 'application/json' });
    const a = h('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'browsevim-settings.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $<HTMLInputElement>('import').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      settings = normalize(data?.settings ?? data);
      render();
      scheduleSave();
      msg.textContent = `Imported ${file.name}.`;
    } catch {
      msg.textContent = `${file.name} is not a browsevim settings file.`;
    }
    (e.target as HTMLInputElement).value = '';
  });
  $('reset').addEventListener('click', () => {
    if (!confirm('Reset all browsevim settings to the defaults? Your key mappings and site rules will be removed.')) return;
    settings = { ...DEFAULT_SETTINGS };
    render();
    scheduleSave();
    msg.textContent = 'Settings reset.';
  });
}

// ---------- nav ----------

function initToc(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.toc a')];
  const obs = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        links.forEach((l) => l.classList.toggle('active', l.hash === `#${en.target.id}`));
      }
    },
    { rootMargin: '-20% 0px -70% 0px' },
  );
  document.querySelectorAll('main section').forEach((s) => obs.observe(s));
}

// ---------- main ----------

function render(): void {
  renderEngine();
  ui.step.value = String(settings.scrollStep);
  ui.stepOut.value = `${settings.scrollStep} px`;
  ui.smooth.checked = settings.smoothScroll;
  ui.insertEscape.value = settings.insertEscape;
  ui.newTab.checked = settings.newTab;
  ui.newTabFocus.checked = settings.newTabFocus;
  ui.newTabFocus.disabled = !settings.newTab;
  ui.alphabet.value = settings.hintAlphabet;
  ui.alphabetError.textContent = '';
  renderAlphabetPreview(settings.hintAlphabet);
  renderTheme();
  ui.mappings.value = settings.mappings;
  renderMappingProblems();
  renderCommands();
  ui.siteRules.value = settings.siteRules;
  ui.builtin.checked = settings.builtinSiteRules;
  renderSites();
}

async function main(): Promise<void> {
  initGeneral();
  initKeys();
  initSites();
  initBackup();
  initToc();
  settings = await loadSettings();
  render();
  // The site switch (<Space>i) changes the rules from another tab; don't save over it later.
  onSettingsChanged((s) => {
    if (saveTimer || JSON.stringify(s) === JSON.stringify(normalize(settings))) return;
    settings = s;
    render();
  });
  const n = problemCount();
  setStatus(n ? 'warn' : 'idle', n ? `Saved · ${n} line${n > 1 ? 's' : ''} ignored` : 'Saved');
  void renderGlobal();
}

void main();
