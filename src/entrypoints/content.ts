import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { buildCommands, buildKeymap, type AppApi } from '../core/commands';
import { deepActiveElement, isEditable, isInCodeEditor } from '../core/dom';
import { detectLayout, displaySeq, toAltKey, toKey } from '../core/keys';
import { Dispatcher, type Binding, type Command, type Keymap } from '../core/keymap';
import { send, type OpenWhere } from '../core/messages';
import { setSmoothScroll, trackInteractions } from '../core/scroll';
import { DEFAULT_SETTINGS, loadSettings, onSettingsChanged, siteRulesFor, type Settings } from '../core/settings';
import { ruleFor, type SiteRule } from '../core/sites';
import { setTheme } from '../ui/host';
import { clearFind, FindOverlay, hasFindHighlights } from '../ui/find';
import { HintsOverlay, type HintAction } from '../ui/hints';
import type { Overlay } from '../ui/overlay';
import { PaletteOverlay, setSearchEngine, type Scope } from '../ui/palette';
import { setShowcmd, toast } from '../ui/status';
import { HelpOverlay, hideWhichKey, scheduleWhichKey } from '../ui/whichkey';

class App implements AppApi {
  private overlay: Overlay | null = null;
  private pass = false;
  private readonly consumed = new Set<string>();
  private settings: Settings = DEFAULT_SETTINGS;
  private commands: Command[];
  private keymap: Keymap;
  private siteRules: SiteRule[];
  private readonly dispatcher: Dispatcher;

  constructor() {
    this.commands = buildCommands(this, this.settings);
    this.keymap = buildKeymap(this.commands, this.settings);
    this.siteRules = siteRulesFor(this.settings);
    this.dispatcher = new Dispatcher(this.keymap, {
      onPending: (pending, count, node) => {
        setShowcmd(count + displaySeq(pending));
        scheduleWhichKey(pending, node);
      },
      onError: (err) => {
        console.warn('[browsevim]', err);
        toast('Something went wrong — see console');
      },
    });
  }

  /** Applies settings live: no page reload needed after changing them. */
  private applySettings(s: Settings): void {
    this.settings = s;
    this.commands = buildCommands(this, s);
    this.keymap = buildKeymap(this.commands, s);
    this.dispatcher.setKeymap(this.keymap);
    this.siteRules = siteRulesFor(s);
    setSmoothScroll(s.smoothScroll);
    setSearchEngine(s.searchEngine);
    setTheme(s.theme);
  }

  start(): void {
    void loadSettings().then((s) => this.applySettings(s));
    onSettingsChanged((s) => this.applySettings(s));
    // Registered at document_start, so we run before any page listener.
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.closeOverlay();
    });
    trackInteractions();
    detectLayout();
    window.addEventListener('focus', detectLayout);
    if (window === window.top) {
      browser.runtime.onMessage.addListener((msg: { type?: string; scope?: Scope; where?: OpenWhere }) => {
        if (msg?.type === 'palette:open') this.palette(msg.scope ?? 'all', msg.where ?? 'current');
      });
    }
  }

  private consume(e: KeyboardEvent): void {
    e.preventDefault();
    e.stopImmediatePropagation();
    this.consumed.add(e.code);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!e.isTrusted) return;
    const key = toKey(e);
    if (!key) return;

    if (this.overlay) {
      const res = this.overlay.handleKey(e, key);
      if (res === 'consume') e.preventDefault();
      e.stopImmediatePropagation();
      this.consumed.add(e.code);
      return;
    }

    const rule = ruleFor(location.href, this.siteRules);
    if (rule?.disabled) return;

    if (this.pass) {
      if (key === '<Esc>') {
        this.setPass(false);
        this.consume(e);
      }
      return;
    }

    const active = deepActiveElement();
    if (isEditable(active)) {
      // Esc leaves the field so motions work again; code editors keep their own Esc.
      if (key === '<Esc>' && !isInCodeEditor(active)) {
        (active as HTMLElement).blur?.();
        this.consume(e);
      }
      return;
    }

    if (key === '<Esc>' && !this.dispatcher.busy && hasFindHighlights()) {
      clearFind();
      this.consume(e);
      return;
    }
    if (!this.dispatcher.busy && rule?.pass?.includes(key)) return;
    if (this.dispatcher.feed(key, toAltKey(e))) this.consume(e);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (!e.isTrusted) return;
    if (this.consumed.delete(e.code) || this.overlay) e.stopImmediatePropagation();
  };

  private setOverlay(o: Overlay | null): void {
    this.dispatcher.reset();
    hideWhichKey();
    setShowcmd(this.pass ? 'PASS · Esc to exit' : '');
    this.overlay = o;
  }

  private closeOverlay(): void {
    this.overlay?.close();
  }

  private setPass(on: boolean): void {
    this.pass = on;
    setShowcmd(on ? 'PASS · Esc to exit' : '');
  }

  // ---- AppApi ----

  hints(action: HintAction): void {
    this.closeOverlay();
    const o: HintsOverlay = new HintsOverlay(action, this.settings.hintAlphabet, () => this.overlay === o && this.setOverlay(null));
    this.setOverlay(o);
    if (!o.open()) this.setOverlay(null);
  }

  palette(scope: Scope, where: OpenWhere): void {
    if (window !== window.top) {
      // Iframes are often tiny; show the palette in the top frame instead.
      void send({ type: 'palette:relay', scope, where });
      return;
    }
    this.closeOverlay();
    const o: PaletteOverlay = new PaletteOverlay(scope, where, this.paletteCommands(), () => this.overlay === o && this.setOverlay(null));
    this.setOverlay(o);
    o.open();
  }

  find(): void {
    this.closeOverlay();
    const o: FindOverlay = new FindOverlay(() => this.overlay === o && this.setOverlay(null));
    this.setOverlay(o);
    o.open();
  }

  /** Every command for the palette, with its key if it has one. */
  private paletteCommands(): Binding[] {
    return this.commands.map((cmd) => ({ cmd, keys: this.keymap.keysFor(cmd.id) ?? '' }));
  }

  help(): void {
    this.closeOverlay();
    const o: HelpOverlay = new HelpOverlay(this.keymap, () => this.overlay === o && this.setOverlay(null));
    this.setOverlay(o);
    o.open();
  }

  passMode(): void {
    this.setPass(true);
  }
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',
  allFrames: true,
  main() {
    new App().start();
  },
});
