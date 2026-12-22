import { parseKeys } from './keys';

export type Group = 'Scroll' | 'Page' | 'Tabs' | 'Split' | 'Hints' | 'Find' | 'Visual' | 'Motion' | 'Open' | 'Clipboard' | 'Modes';

export interface Command {
  id: string;
  desc: string;
  group: Group;
  run(count: number): unknown;
}

export interface KeyNode {
  cmd?: Command;
  /** Name shown for a prefix in the which-key panel, e.g. "g" → "go to". */
  label?: string;
  children: Map<string, KeyNode>;
}

export interface Binding {
  keys: string;
  cmd: Command;
}

export class Keymap {
  readonly root: KeyNode = { children: new Map() };
  readonly bindings: Binding[] = [];

  bind(keys: string, cmd: Command): this {
    let node = this.root;
    for (const k of parseKeys(keys)) {
      let next = node.children.get(k);
      if (!next) node.children.set(k, (next = { children: new Map() }));
      node = next;
    }
    node.cmd = cmd;
    this.bindings.push({ keys, cmd });
    return this;
  }

  label(prefix: string, label: string): this {
    const node = this.lookup(parseKeys(prefix));
    if (node) node.label = label;
    return this;
  }

  lookup(seq: string[]): KeyNode | undefined {
    let node: KeyNode | undefined = this.root;
    for (const k of seq) {
      node = node.children.get(k);
      if (!node) return undefined;
    }
    return node;
  }

  keysFor(id: string): string | undefined {
    return this.bindings.find((b) => b.cmd.id === id)?.keys;
  }
}

export interface DispatchHooks {
  /** Called whenever the pending sequence or count changes (empty arrays/strings = idle). */
  onPending(pending: string[], count: string, node: KeyNode | null): void;
  onError?(err: unknown): void;
}

/** Feeds keys through the keymap trie, handling counts ("5j") and multi-key sequences ("gg"). */
export class Dispatcher {
  private pending: string[] = [];
  private count = '';

  constructor(
    private map: Keymap,
    private readonly hooks: DispatchHooks,
  ) {}

  setKeymap(map: Keymap): void {
    this.reset();
    this.map = map;
  }

  get busy(): boolean {
    return this.pending.length > 0 || this.count !== '';
  }

  /** Returns true when the key was consumed. `alt` is tried when `key` means nothing here. */
  feed(key: string, alt?: string | null): boolean {
    if (key === '<Esc>' && this.busy) {
      this.reset();
      return true;
    }
    if (!this.pending.length && (/^[1-9]$/.test(key) || (this.count && key === '0'))) {
      this.count += key;
      this.hooks.onPending(this.pending, this.count, null);
      return true;
    }

    let seq = [...this.pending, key];
    let node = this.map.lookup(seq);
    if (!node && alt) {
      const altSeq = [...this.pending, alt];
      const altNode = this.map.lookup(altSeq);
      if (altNode) {
        seq = altSeq;
        node = altNode;
      }
    }
    if (!node) {
      const hadPending = this.busy;
      this.reset();
      // An unknown continuation cancels the sequence; retry the key on its own (like "gx" → "x").
      return hadPending ? this.feed(key) || true : false;
    }
    if (node.children.size > 0) {
      this.pending = seq;
      this.hooks.onPending(this.pending, this.count, node);
      return true;
    }
    if (node.cmd) {
      const n = Math.max(1, Math.min(999, parseInt(this.count, 10) || 1));
      this.reset();
      try {
        const res = node.cmd.run(n);
        if (res instanceof Promise) res.catch((err) => this.hooks.onError?.(err));
      } catch (err) {
        this.hooks.onError?.(err);
      }
      return true;
    }
    this.reset();
    return false;
  }

  reset(): void {
    const was = this.busy;
    this.pending = [];
    this.count = '';
    if (was) this.hooks.onPending([], '', null);
  }
}
