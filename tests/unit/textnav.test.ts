// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  afterChar, blockBack, blockEnd, blockForward, blockStart, charBack, charForward, TextCursor, TextIndex, wordBack,
  wordBounds, wordEnd, wordForward,
} from '../../src/core/textnav';

let index: TextIndex;

function setup(html: string): void {
  // happy-dom has no UA stylesheet for these; browsers do.
  document.body.innerHTML = `<style>b, i, span { display: inline }</style>${html}`;
  index = new TextIndex(document.body);
}

/** The visible text with "|" at the cursor; block edges shown as "¶". */
function show(c: TextCursor): string {
  let out = '';
  let n = index.first();
  let prev: Text | null = null;
  while (n) {
    if (prev && index.blockOf(prev) !== index.blockOf(n)) out += '¶';
    for (let i = 0; i <= n.length; i++) {
      if (n === c.node && i === c.offset) out += '|';
      if (i < n.length) out += n.data[i];
    }
    prev = n;
    n = index.next(n);
  }
  return out;
}

/** Cursor at the "|" in `marked` (searched in the concatenated text). */
function at(marked: string): TextCursor {
  const target = marked.indexOf('|');
  let seen = 0;
  for (let n = index.first(); n; n = index.next(n)) {
    if (target <= seen + n.length) return new TextCursor(index, n, target - seen);
    seen += n.length;
  }
  throw new Error('bad mark');
}

describe('word motions', () => {
  beforeEach(() => setup('<p>Hello, world foo_bar</p><p>Привіт <b>світе</b>!</p>'));

  it('w goes to the next word start, treating punctuation as its own word', () => {
    const c = at('|Hello');
    wordForward(c);
    expect(show(c)).toBe('Hello|, world foo_bar¶Привіт світе!');
    wordForward(c);
    expect(show(c)).toBe('Hello, |world foo_bar¶Привіт світе!');
    wordForward(c);
    wordForward(c);
    expect(show(c)).toBe('Hello, world foo_bar¶|Привіт світе!');
  });

  it('W skips punctuation', () => {
    const c = at('|Hello');
    wordForward(c, true);
    expect(show(c)).toBe('Hello, |world foo_bar¶Привіт світе!');
  });

  it('e lands on the last letter, crossing inline tags and Cyrillic', () => {
    const c = at('|Hello');
    wordEnd(c);
    expect(show(c)).toBe('Hell|o, world foo_bar¶Привіт світе!');
    wordEnd(c);
    expect(show(c)).toBe('Hello|, world foo_bar¶Привіт світе!');
    for (let i = 0; i < 3; i++) wordEnd(c);
    expect(show(c)).toBe('Hello, world foo_bar¶Приві|т світе!');
    wordEnd(c);
    expect(show(c)).toBe('Hello, world foo_bar¶Привіт світ|е!');
  });

  it('b goes back to word starts', () => {
    setup('<p>one two</p>');
    const c = at('one tw|o');
    wordBack(c);
    expect(show(c)).toBe('one |two');
    wordBack(c);
    expect(show(c)).toBe('|one two');
    wordBack(c);
    expect(show(c)).toBe('|one two');
  });

  it('iw bounds stay inside the block', () => {
    setup('<p>alpha beta</p><p>gamma</p>');
    const [s, e] = wordBounds(at('alpha be|ta'));
    expect(show(s)).toBe('alpha |beta¶gamma');
    expect(show(e)).toBe('alpha beta|¶gamma');
  });
});

describe('characters and blocks', () => {
  it('l and h treat a run of blanks as one and stop before the end', () => {
    setup('<p>ab   cd</p>');
    const c = at('a|b   cd');
    charForward(c);
    expect(show(c)).toBe('ab|   cd');
    charForward(c);
    expect(show(c)).toBe('ab   |cd');
    charForward(c);
    charForward(c);
    expect(show(c)).toBe('ab   c|d');
    charBack(c);
    charBack(c);
    expect(show(c)).toBe('ab|   cd');
  });

  it('} and { move between blocks', () => {
    setup('<h1>Title</h1><p>First para</p><ul><li>item</li></ul>');
    const c = at('Ti|tle');
    blockForward(c);
    expect(show(c)).toBe('Title¶|First para¶item');
    blockForward(c);
    expect(show(c)).toBe('Title¶First para¶|item');
    blockBack(c);
    expect(show(c)).toBe('Title¶|First para¶item');
    blockBack(c);
    expect(show(c)).toBe('|Title¶First para¶item');
  });

  it('block start / end (ip)', () => {
    setup('<p>x</p><p>some <i>long</i> text</p><p>y</p>');
    const s = at('xsome lo|ng texty');
    blockStart(s);
    expect(show(s)).toBe('x¶|some long text¶y');
    const e = at('xsome lo|ng texty');
    blockEnd(e);
    expect(show(e)).toBe('x¶some long tex|t¶y');
  });

  it('afterChar does not step over a block edge', () => {
    setup('<p>ab</p><p>cd</p>');
    const end = at('ab|cd');
    expect(afterChar(index, end.pos)).toEqual(end.pos);
    const mid = at('a|bcd');
    expect(afterChar(index, mid.pos).offset).toBe(2);
  });
});

describe('shadow DOM', () => {
  it('walks text in rendering order: shadow content, with slotted text where its slot is', () => {
    setup('<p>before</p><x-card>slotted</x-card><p>after</p>');
    const host = document.querySelector('x-card')!;
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<p>one <slot></slot> two</p>';
    index = new TextIndex(document.body);
    const texts = index.list().map((t) => t.data.trim());
    expect(texts).toEqual(['before', 'one', 'slotted', 'two', 'after']);
    // The slotted text is in the shadow paragraph's block, not a block of its own.
    const [, one, slotted] = index.list();
    expect(index.blockOf(slotted!)).toBe(index.blockOf(one!));
  });

  it('w moves from light DOM into a shadow root', () => {
    setup('<p>alpha</p><x-card></x-card>');
    document.querySelector('x-card')!.attachShadow({ mode: 'open' }).innerHTML = '<p>beta gamma</p>';
    index = new TextIndex(document.body);
    const c = new TextCursor(index, index.first()!, 0);
    wordForward(c, false);
    expect(c.node.data).toBe('beta gamma');
    expect(c.offset).toBe(0);
  });
});
