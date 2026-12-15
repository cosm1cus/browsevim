// Turns KeyboardEvents into vim-style key notation: "j", "G", "<C-d>", "<Space>", "<Esc>".
//
// Layout independence: with a non-Latin layout active (e.g. Ukrainian), letters arrive as
// "о" instead of "j". Non-ASCII characters fall back to the physical key (event.code), so
// motions keep working without switching layouts. ASCII punctuation is taken as typed
// ("?" is "?" whichever key produced it); in addition `toAltKey` offers the US-layout
// character of the same physical key, so the "/" key — which types "." on the Ukrainian
// layout — still starts a search.

const NAMED: Record<string, string> = {
  ' ': 'Space',
  Escape: 'Esc',
  Enter: 'CR',
  Tab: 'Tab',
  Backspace: 'BS',
  Delete: 'Del',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Home: 'Home',
  End: 'End',
};

const IGNORED = new Set([
  'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'OS', 'Dead', 'Unidentified', 'Process', 'Compose',
]);

// US-layout characters by physical key: [unshifted, shifted].
const US_PUNCT: Record<string, [string, string]> = {
  Slash: ['/', '?'],
  Period: ['.', '>'],
  Comma: [',', '<'],
  Semicolon: [';', ':'],
  Quote: ["'", '"'],
  BracketLeft: ['[', '{'],
  BracketRight: [']', '}'],
  Backquote: ['`', '~'],
  Minus: ['-', '_'],
  Equal: ['=', '+'],
  Backslash: ['\\', '|'],
  Digit1: ['1', '!'],
  Digit2: ['2', '@'],
  Digit3: ['3', '#'],
  Digit4: ['4', '$'],
  Digit5: ['5', '%'],
  Digit6: ['6', '^'],
  Digit7: ['7', '&'],
  Digit8: ['8', '*'],
  Digit9: ['9', '('],
  Digit0: ['0', ')'],
};

let nonLatinLayout = false;

function isAscii(ch: string): boolean {
  return /^[\x20-\x7e]$/.test(ch);
}

/** Ask the browser (Chromium) whether the current layout is non-Latin, before the first letter. */
export function detectLayout(): void {
  const kb = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard;
  kb?.getLayoutMap?.()
    .then((m) => {
      const j = m.get('KeyJ');
      if (j) nonLatinLayout = !isAscii(j);
    })
    .catch(() => {});
}

function usChar(e: KeyboardEvent): string | null {
  const letter = /^Key([A-Z])$/.exec(e.code);
  if (letter) return e.shiftKey ? letter[1]! : letter[1]!.toLowerCase();
  const p = US_PUNCT[e.code];
  return p ? (e.shiftKey ? p[1] : p[0]) : null;
}

function baseChar(e: KeyboardEvent): string | null {
  const k = e.key;
  if (IGNORED.has(k)) return null;
  if (k.length !== 1) return NAMED[k] ?? k; // F1, Insert, ...
  if (k === ' ') return 'Space';
  if (/^Key[A-Z]$/.test(e.code)) nonLatinLayout = !isAscii(k);
  if (isAscii(k)) return k;
  return usChar(e) ?? k;
}

function format(e: KeyboardEvent, c: string): string {
  // AltGr on Windows reports Ctrl+Alt; treat it as a plain character.
  const altGr = e.getModifierState?.('AltGraph');
  const ctrl = e.ctrlKey && !altGr;
  const alt = e.altKey && !altGr;
  const mods = (ctrl ? 'C-' : '') + (alt ? 'A-' : '') + (e.metaKey ? 'M-' : '');
  const named = c.length > 1;
  if (!mods && !named) return c;
  return `<${mods}${named && e.shiftKey ? 'S-' : ''}${c}>`;
}

/** Vim notation for a keydown event, or null for bare modifiers / IME composition. */
export function toKey(e: KeyboardEvent): string | null {
  if (e.isComposing) return null;
  const c = baseChar(e);
  return c == null ? null : format(e, c);
}

/**
 * On a non-Latin layout: the key the same physical key would be on a US layout, when it
 * differs from `toKey` (Ukrainian "." on the "/" key → "/"). Used as a fallback only when
 * the typed key means nothing.
 */
export function toAltKey(e: KeyboardEvent): string | null {
  if (!nonLatinLayout || e.isComposing || e.key.length !== 1 || !isAscii(e.key)) return null;
  const c = usChar(e);
  if (!c || c === e.key) return null;
  return format(e, c);
}

/** Splits "gg" / "<Space>t" / "<C-d>" into single key tokens. */
export function parseKeys(seq: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < seq.length; i++) {
    if (seq[i] === '<') {
      const end = seq.indexOf('>', i);
      if (end > i + 1) {
        out.push(seq.slice(i, end + 1));
        i = end;
        continue;
      }
    }
    out.push(seq[i]!);
  }
  return out;
}

/** Pretty label for showing keys in the UI. */
export function displayKey(key: string): string {
  const map: Record<string, string> = {
    '<Space>': 'Spc',
    '<Esc>': 'Esc',
    '<CR>': '↵',
    '<Tab>': 'Tab',
    '<S-Tab>': '⇧Tab',
    '<BS>': '⌫',
  };
  return map[key] ?? key;
}

/** "<Space>h" → "Spc h", "gg" → "gg". */
export function displaySeq(seq: string | string[]): string {
  const keys = typeof seq === 'string' ? parseKeys(seq) : seq;
  return keys.map(displayKey).reduce((acc, k, i) => (i && (k.length > 1 || keys[i - 1]!.length > 1) ? `${acc} ${k}` : acc + k), '');
}
