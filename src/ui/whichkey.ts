// Discoverability: after a prefix key ("g", "y", "␣") a small panel lists what can follow,
// like which-key.nvim. "?" opens the full cheat sheet.

import { displayKey, displaySeq } from '../core/keys';
import type { Group, Keymap, KeyNode } from '../core/keymap';
import { bringToFront, el, refreshTheme, uiRoot } from './host';
import type { KeyResult, Overlay } from './overlay';

const DELAY = 280;
let panel: HTMLDivElement | null = null;
let timer = 0;

export function scheduleWhichKey(pending: string[], node: KeyNode | null): void {
  clearTimeout(timer);
  hideWhichKey();
  if (!node || !pending.length) return;
  timer = window.setTimeout(() => showWhichKey(pending, node), DELAY);
}

export function hideWhichKey(): void {
  clearTimeout(timer);
  panel?.remove();
  panel = null;
}

function showWhichKey(pending: string[], node: KeyNode): void {
  refreshTheme();
  const root = uiRoot();
  bringToFront();
  panel = el('div', 'whichkey panel');
  const title = el('div', 'wk-title');
  title.append(el('kbd', undefined, displaySeq(pending)), node.label ?? '');
  panel.append(title);
  const entries = [...node.children.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [key, child] of entries) {
    const item = el('div', 'wk-item');
    const text = child.cmd ? child.cmd.desc : `+${child.label ?? 'more'}`;
    item.append(el('kbd', undefined, displayKey(key)), el('span', child.cmd ? undefined : 'prefix', text));
    panel.append(item);
  }
  root.append(panel);
}

const GROUP_ORDER: Group[] = ['Motion', 'Visual', 'Scroll', 'Page', 'Hints', 'Find', 'Tabs', 'Split', 'Open', 'Clipboard', 'Modes'];

export class HelpOverlay implements Overlay {
  private nodes: HTMLElement[] = [];

  constructor(
    private readonly keymap: Keymap,
    private readonly onClose: () => void,
    private readonly title = 'browsevim',
    private readonly subtitle = 'Counts work too: 5j, 3x. Press Esc or ? to close.',
  ) {}

  open(): void {
    refreshTheme();
    const root = uiRoot();
    bringToFront();
    const backdrop = el('div', 'backdrop');
    backdrop.addEventListener('mousedown', () => this.close());
    const box = el('div', 'help panel');
    box.append(el('h1', undefined, this.title), el('p', 'sub muted', this.subtitle));
    const cols = el('div', 'cols');
    for (const group of GROUP_ORDER) {
      const items = this.keymap.bindings.filter((b) => b.cmd.group === group);
      if (!items.length) continue;
      const section = el('section');
      section.append(el('h2', undefined, group));
      for (const b of items) {
        const row = el('div', 'row');
        const keys = el('span', 'keys');
        keys.append(el('kbd', undefined, displaySeq(b.keys)));
        row.append(keys, el('span', undefined, b.cmd.desc));
        section.append(row);
      }
      cols.append(section);
    }
    box.append(cols);
    root.append(backdrop, box);
    this.nodes = [backdrop, box];
  }

  handleKey(_e: KeyboardEvent, key: string): KeyResult {
    if (key === '<Esc>' || key === '?' || key === 'q') this.close();
    else if (key === 'j' || key === '<Down>') this.nodes[1]?.scrollBy({ top: 60 });
    else if (key === 'k' || key === '<Up>') this.nodes[1]?.scrollBy({ top: -60 });
    return 'consume';
  }

  close(): void {
    if (!this.nodes.length) return;
    this.nodes.forEach((n) => n.remove());
    this.nodes = [];
    this.onClose();
  }
}
