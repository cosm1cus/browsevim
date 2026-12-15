import { describe, expect, it } from 'vitest';
import { displaySeq, parseKeys, toAltKey, toKey } from '../../src/core/keys';

type Init = Partial<Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey' | 'isComposing'>> & { altGr?: boolean };

function ev(init: Init): KeyboardEvent {
  return {
    key: '', code: '', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    ...init,
    getModifierState: (m: string) => m === 'AltGraph' && !!init.altGr,
  } as unknown as KeyboardEvent;
}

const latin = () => toKey(ev({ key: 'j', code: 'KeyJ' })); // resets the layout guess to Latin
const cyrillic = () => toKey(ev({ key: 'о', code: 'KeyJ' })); // marks the layout as non-Latin

describe('toKey', () => {
  it('plain characters stay as typed', () => {
    latin();
    expect(toKey(ev({ key: 'j', code: 'KeyJ' }))).toBe('j');
    expect(toKey(ev({ key: 'G', code: 'KeyG', shiftKey: true }))).toBe('G');
    expect(toKey(ev({ key: '?', code: 'Slash', shiftKey: true }))).toBe('?');
  });

  it('named keys and modifiers use vim notation', () => {
    expect(toKey(ev({ key: 'Escape', code: 'Escape' }))).toBe('<Esc>');
    expect(toKey(ev({ key: ' ', code: 'Space' }))).toBe('<Space>');
    expect(toKey(ev({ key: 'Tab', code: 'Tab', shiftKey: true }))).toBe('<S-Tab>');
    expect(toKey(ev({ key: 'd', code: 'KeyD', ctrlKey: true }))).toBe('<C-d>');
    expect(toKey(ev({ key: 'Enter', code: 'Enter', shiftKey: true }))).toBe('<S-CR>');
  });

  it('ignores bare modifiers and IME composition', () => {
    expect(toKey(ev({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }))).toBeNull();
    expect(toKey(ev({ key: 'a', code: 'KeyA', isComposing: true }))).toBeNull();
  });

  it('treats AltGr (Ctrl+Alt on Windows) as a plain character', () => {
    expect(toKey(ev({ key: '@', code: 'KeyQ', ctrlKey: true, altKey: true, altGr: true }))).toBe('@');
  });

  it('maps Cyrillic letters to the physical key', () => {
    expect(cyrillic()).toBe('j');
    expect(toKey(ev({ key: 'П', code: 'KeyG', shiftKey: true }))).toBe('G');
    expect(toKey(ev({ key: 'х', code: 'BracketLeft' }))).toBe('[');
  });

  it('keeps ASCII punctuation as typed on a Cyrillic layout, with the US key as fallback', () => {
    cyrillic();
    const slashKey = ev({ key: '.', code: 'Slash' }); // the "/" key types "." in Ukrainian
    expect(toKey(slashKey)).toBe('.');
    expect(toAltKey(slashKey)).toBe('/');
    const shift7 = ev({ key: '?', code: 'Digit7', shiftKey: true }); // "?" is Shift+7 in Ukrainian
    expect(toKey(shift7)).toBe('?');
    expect(toAltKey(shift7)).toBe('&');
  });

  it('offers no fallback on a Latin layout', () => {
    latin();
    expect(toAltKey(ev({ key: '.', code: 'Slash' }))).toBeNull();
  });
});

describe('parseKeys / displaySeq', () => {
  it('splits sequences into key tokens', () => {
    expect(parseKeys('gg')).toEqual(['g', 'g']);
    expect(parseKeys('<Space>t')).toEqual(['<Space>', 't']);
    expect(parseKeys('<C-d>x')).toEqual(['<C-d>', 'x']);
    expect(parseKeys('<')).toEqual(['<']);
  });

  it('renders readable labels', () => {
    expect(displaySeq('gg')).toBe('gg');
    expect(displaySeq('<Space>h')).toBe('Spc h');
    expect(displaySeq(['<Esc>'])).toBe('Esc');
  });
});
