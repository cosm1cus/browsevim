import { describe, expect, it, vi } from 'vitest';
import { fuzzy } from '../../src/core/fuzzy';
import { Dispatcher, Keymap, type Command } from '../../src/core/keymap';
import { makeLabels } from '../../src/core/labels';

describe('makeLabels', () => {
  it.each([1, 5, 14, 15, 40, 200, 1000])('gives %i unique prefix-free labels', (n) => {
    const labels = makeLabels(n);
    expect(labels).toHaveLength(n);
    expect(new Set(labels).size).toBe(n);
    for (const a of labels) for (const b of labels) if (a !== b) expect(b.startsWith(a)).toBe(false);
  });

  it('puts the shortest labels first', () => {
    const lens = makeLabels(40).map((l) => l.length);
    expect(lens).toEqual([...lens].sort((a, b) => a - b));
  });

  it('uses single letters while they suffice', () => {
    expect(makeLabels(3, 'abc')).toEqual(['a', 'b', 'c']);
  });
});

describe('fuzzy', () => {
  it('requires every token', () => {
    expect(fuzzy('git hub', 'GitHub — home')).not.toBeNull();
    expect(fuzzy('git lab', 'GitHub — home')).toBeNull();
  });

  it('prefers contiguous, word-start matches', () => {
    const word = fuzzy('doc', 'Google Docs')!.score;
    const scattered = fuzzy('doc', 'download center')!.score;
    expect(word).toBeGreaterThan(scattered);
  });

  it('returns highlight positions', () => {
    expect(fuzzy('hub', 'GitHub')!.positions).toEqual([3, 4, 5]);
  });
});

describe('Dispatcher', () => {
  function setup() {
    const ran: string[] = [];
    const cmd = (id: string): Command => ({ id, desc: id, group: 'Scroll', run: (n) => void ran.push(`${id}x${n}`) });
    const map = new Keymap().bind('j', cmd('down')).bind('gg', cmd('top')).bind('gi', cmd('input')).bind('/', cmd('find'));
    const onPending = vi.fn();
    return { ran, d: new Dispatcher(map, { onPending }), onPending };
  }

  it('runs single keys and sequences', () => {
    const { ran, d } = setup();
    expect(d.feed('j')).toBe(true);
    expect(d.feed('g')).toBe(true);
    expect(d.feed('g')).toBe(true);
    expect(ran).toEqual(['downx1', 'topx1']);
  });

  it('passes unknown keys through', () => {
    const { d } = setup();
    expect(d.feed('z')).toBe(false);
  });

  it('applies counts', () => {
    const { ran, d } = setup();
    d.feed('1');
    d.feed('2');
    d.feed('j');
    expect(ran).toEqual(['downx12']);
  });

  it('cancels a sequence on an unknown continuation and retries the key', () => {
    const { ran, d } = setup();
    d.feed('g');
    expect(d.feed('j')).toBe(true);
    expect(ran).toEqual(['downx1']);
  });

  it('Esc cancels a pending sequence', () => {
    const { ran, d } = setup();
    d.feed('g');
    expect(d.feed('<Esc>')).toBe(true);
    expect(d.busy).toBe(false);
    d.feed('g');
    expect(ran).toEqual([]);
  });

  it('uses the alternative key when the typed one means nothing', () => {
    const { ran, d } = setup();
    expect(d.feed('.', '/')).toBe(true);
    expect(ran).toEqual(['findx1']);
  });

  it('reports pending state for which-key', () => {
    const { d, onPending } = setup();
    d.feed('g');
    expect(onPending).toHaveBeenLastCalledWith(['g'], '', expect.objectContaining({ children: expect.any(Map) }));
  });
});
