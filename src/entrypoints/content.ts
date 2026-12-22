import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { buildCommands, buildKeymap, type AppApi } from '../core/commands';
import { deepActiveElement, isEditable, isInCodeEditor, mediaInView } from '../core/dom';
import { detectLayout, displaySeq, toAltKey, toKey } from '../core/keys';
import { InsertEscape } from '../core/insertEscape';
import { Dispatcher, type Binding, type Command, type Keymap } from '../core/keymap';
import { send, type FrameMsg, type MarkData, type OpenWhere } from '../core/messages';
import { setSmoothScroll, trackInteractions } from '../core/scroll';
import { DEFAULT_SETTINGS, loadSettings, onSettingsChanged, siteRulesFor, type Settings } from '../core/settings';
import { ruleFor, type SiteRule } from '../core/sites';
import { removeUi, setTheme } from '../ui/host';
import { clearFind, clearTree, findNext, FindOverlay, focusForParent, hasFindHighlights, searchForParent, showForParent } from '../ui/find';
import { focusTop, inTop, isTop, listenForProbes, onHello } from '../ui/frames';
import { activateForParent, collectForParent, HintsOverlay, unhover, type HintAction } from '../ui/hints';
import type { Overlay } from '../ui/overlay';
import { goToSpot, MarkPrompt, rememberSpot } from '../ui/marks';
import { PaletteOverlay, setSearchEngine, type Scope } from '../ui/palette';
import { setShowcmd, toast } from '../ui/status';
import { startFromPage, VisualMode, type VisualKind, type VisualStart } from '../ui/visual';
import { HelpOverlay, hideWhichKey, scheduleWhichKey } from '../ui/whichkey';

type Incoming =
  | FrameMsg
  | { type: 'palette:open'; scope?: Scope; where?: OpenWhere }
  | { type: 'mark:scroll'; mark: MarkData }
  | { type: 'toast'; text: string };

class App implements AppApi {
  private overlay: Overlay | null = null;
  private pass = false;
  private readonly consumed = new Set<string>();
  private settings: Settings = DEFAULT_SETTINGS;
  private commands: Command[];
  /** The keymap in use: all of it, or what the page's `only` rule leaves. */
  private keymap: Keymap;
  private fullKeymap: Keymap;
  private readonly limited = new Map<SiteRule, Keymap>();
  private readonly insertEscape = new InsertEscape();
  private readonly stopped = new AbortController();
  private siteRules: SiteRule[];
  private readonly dispatcher: Dispatcher;

  constructor() {
    this.commands = buildCommands(this, this.settings);
    this.keymap = this.fullKeymap = buildKeymap(this.commands, this.settings);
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
    this.keymap = this.fullKeymap = buildKeymap(this.commands, s);
    this.limited.clear();
    this.dispatcher.setKeymap(this.keymap);
    this.insertEscape.set(s.insertEscape);
    this.siteRules = siteRulesFor(s);
    setSmoothScroll(s.smoothScroll);
    setSearchEngine(s.searchEngine);
    setTheme(s.theme);
  }

  /** Switches to the keymap the rule for this URL allows (URLs change without a page load). */
  private useKeymapFor(rule: SiteRule | undefined): void {
    let map = this.fullKeymap;
    if (rule?.only) {
      map = this.limited.get(rule) ?? buildKeymap(this.commands, this.settings, rule.only);
      this.limited.set(rule, map);
    }
    if (map === this.keymap) return;
    this.keymap = map;
    this.dispatcher.setKeymap(map);
  }

  /**
   * The extension was updated or removed, or a newer copy of this script took over: let go of the
   * page, so keys don't end up in a script that can no longer reach the extension.
   */
  stop(): void {
    this.closeOverlay();
    this.stopped.abort();
    removeUi();
  }

  private orphaned(): boolean {
    if (browser.runtime?.id) return false;
    this.stop();
    return true;
  }

  start(): void {
    void loadSettings().then((s) => this.applySettings(s));
    onSettingsChanged((s) => this.applySettings(s));
    const { signal } = this.stopped;
    // Registered at document_start, so we run before any page listener.
    window.addEventListener('keydown', this.onKeyDown, { capture: true, signal });
    window.addEventListener('keyup', this.onKeyUp, { capture: true, signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.closeOverlay();
    }, { signal });
    trackInteractions();
    detectLayout();
    window.addEventListener('focus', detectLayout, { signal });
    listenForProbes(signal, () => this.orphaned());
    // sendResponse + `return true` works in every Chromium version and in Firefox.
    browser.runtime.onMessage.addListener((msg: Incoming, _sender, sendResponse) => {
      if (signal.aborted) return;
      let res: unknown;
      try {
        res = this.onMessage(msg);
      } catch (err) {
        console.warn('[browsevim]', err);
      }
      Promise.resolve(res).then(
        (v) => sendResponse(v ?? null),
        () => sendResponse(null),
      );
      return true;
    });
  }

  private onMessage(msg: Incoming): unknown {
    switch (msg?.type) {
      case 'frame:hello':
        onHello(msg.nonce, msg.frameId);
        return;
      case 'hints:collect':
        return collectForParent(msg.action as HintAction);
      case 'hints:activate':
        return activateForParent(msg.index, msg.action as HintAction);
      case 'find:search':
        return searchForParent(msg.query);
      case 'find:show':
        return showForParent(msg.index);
      case 'find:clear':
        clearTree();
        return;
      case 'find:focus':
        focusForParent();
        return;
    }
    if (!isTop) return;
    switch (msg?.type) {
      case 'palette:open':
        this.palette(msg.scope ?? 'all', msg.where ?? 'current');
        return;
      case 'toast':
        toast(msg.text, 2600);
        return;
      case 'mark:scroll':
        rememberSpot();
        goToSpot(msg.mark);
        return;
      case 'run':
        // A key pressed inside an iframe: this frame takes over, keyboard included.
        focusTop();
        if (msg.what === 'hints') this.hints(msg.action);
        else if (msg.what === 'find') this.find();
        else if (msg.what === 'help') this.help();
        else if (msg.what === 'findNext') void findNext(msg.delta);
        else if (msg.what === 'clearFind') clearTree();
        return;
    }
  }

  private consume(e: KeyboardEvent): void {
    e.preventDefault();
    e.stopImmediatePropagation();
    this.consumed.add(e.code);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!e.isTrusted || this.orphaned()) return;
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
    this.useKeymapFor(rule);
    // Under an `only` rule Esc is the page's too, unless it's listed.
    const escAllowed = !rule?.only || rule.only.includes('<Esc>');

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
      if (!escAllowed || isInCodeEditor(active)) return;
      if (key === '<Esc>' || this.insertEscape.feed(e, active!)) {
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
    if (key === '<Esc>' && !this.dispatcher.busy && unhover()) {
      this.consume(e);
      return;
    }
    if (!this.dispatcher.busy && rule?.pass?.includes(key)) return;
    // Digits are counts, which a page with an `only` rule didn't sign up for.
    if (!this.dispatcher.busy && rule?.only && /^\d$/.test(key)) return;
    // A video on screen (or playing audio) owns Space: it plays and pauses instead of starting the leader.
    if (key === '<Space>' && !this.dispatcher.busy && mediaInView()) return;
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
    if (!isTop && action !== 'caret') {
      // Hints cover the whole page, iframes included: the top frame shows them.
      inTop({ type: 'run', what: 'hints', action });
      return;
    }
    this.closeOverlay();
    const o: HintsOverlay = new HintsOverlay(action, this.settings.hintAlphabet, () => this.overlay === o && this.setOverlay(null));
    this.setOverlay(o);
    void o.open().then((ok) => !ok && this.overlay === o && this.setOverlay(null));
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

  marks(mode: 'set' | 'jump'): void {
    this.closeOverlay();
    const o: MarkPrompt = new MarkPrompt(mode, () => this.overlay === o && this.setOverlay(null));
    this.setOverlay(o);
    o.open();
  }

  find(): void {
    if (!isTop) {
      inTop({ type: 'run', what: 'find' });
      return;
    }
    this.closeOverlay();
    rememberSpot();
    const o: FindOverlay = new FindOverlay(() => this.overlay === o && this.setOverlay(null));
    this.setOverlay(o);
    o.open();
  }

  /**
   * v / V: start from the page's selection or the current search match if there is one;
   * otherwise hint the visible blocks of text and put a caret where you pick.
   */
  visual(line: boolean): void {
    this.closeOverlay();
    const start = startFromPage();
    if (start) {
      this.openVisual(start, line ? 'line' : 'visual');
      return;
    }
    const o: HintsOverlay = new HintsOverlay(
      'caret',
      this.settings.hintAlphabet,
      () => this.overlay === o && this.setOverlay(null),
      (pos) => this.openVisual({ anchor: pos, cursor: pos }, line ? 'line' : 'caret'),
    );
    this.setOverlay(o);
    void o.open().then((ok) => !ok && this.overlay === o && this.setOverlay(null));
  }

  private openVisual(start: VisualStart, kind: VisualKind): void {
    const o: VisualMode = new VisualMode(start, kind, this.settings.searchEngine, () => this.overlay === o && this.setOverlay(null));
    this.setOverlay(o);
    o.open();
  }

  /** Every command for the palette, with its key if it has one. */
  private paletteCommands(): Binding[] {
    return this.commands.map((cmd) => ({ cmd, keys: this.keymap.keysFor(cmd.id) ?? '' }));
  }

  help(): void {
    if (!isTop) {
      inTop({ type: 'run', what: 'help' });
      return;
    }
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
  // It would tell every page that browsevim is here; stop() does the same job.
  noScriptStartedPostMessage: true,
  main() {
    // The background also runs this script in tabs that were open before an install or update.
    // They may have a copy already: the last one takes over.
    const scope = globalThis as { __browsevim?: App };
    scope.__browsevim?.stop();
    scope.__browsevim = new App();
    scope.__browsevim.start();
  },
});
