import { describe, expect, it } from 'vitest';
import { DEFAULT_MAPPINGS } from '../../src/core/commandList';
import {
  applyMappings, compileSitePattern, DEFAULT_SETTINGS, normalize, parseMappings, parseSiteRules, prefixConflicts,
  validateAlphabet, validateSearchEngine,
} from '../../src/core/settings';

describe('parseMappings', () => {
  it('reads map / unmap / unmapAll and skips comments', () => {
    const { ops, problems } = parseMappings(`" my keys\n# also a comment\n\nmap <Space>f hints.newtab\nunmap x\nunmapAll`);
    expect(problems).toEqual([]);
    expect(ops).toEqual([
      { op: 'map', keys: '<Space>f', id: 'hints.newtab' },
      { op: 'unmap', keys: 'x' },
      { op: 'unmapAll' },
    ]);
  });

  it('reports problems with line numbers', () => {
    const { ops, problems } = parseMappings(`map j\nmap j nope.cmd\nfoo bar\nunmap\nmap <bad key> help`);
    expect(ops).toEqual([]);
    expect(problems.map((p) => p.line)).toEqual([1, 2, 3, 4, 5]);
    expect(problems[1]!.message).toContain('Unknown command');
  });
});

describe('applyMappings', () => {
  it('remaps, unmaps and lets later lines win', () => {
    const { ops } = parseMappings('unmap x\nmap x tab.restore\nmap e scroll.down');
    const list = applyMappings(DEFAULT_MAPPINGS, ops);
    expect(list.find(([k]) => k === 'x')?.[1]).toBe('tab.restore');
    expect(list.find(([k]) => k === 'e')?.[1]).toBe('scroll.down');
    expect(list.find(([k]) => k === 'j')?.[1]).toBe('scroll.down');
  });

  it('unmapAll clears the defaults', () => {
    const { ops } = parseMappings('unmapAll\nmap j scroll.down');
    expect(applyMappings(DEFAULT_MAPPINGS, ops)).toEqual([['j', 'scroll.down']]);
  });

  it('defaults have no prefix conflicts; new ones are detected', () => {
    expect(prefixConflicts(DEFAULT_MAPPINGS)).toEqual([]);
    const { ops } = parseMappings('map g help');
    expect(prefixConflicts(applyMappings(DEFAULT_MAPPINGS, ops)).length).toBeGreaterThan(0);
  });
});

describe('site rules', () => {
  it.each([
    ['example.com', 'https://example.com/', true],
    ['example.com', 'https://www.example.com/a?b', true],
    ['example.com', 'https://notexample.com/', false],
    ['example.com', 'https://example.com.evil.io/', false],
    ['example.com/docs', 'https://example.com/docs/x', true],
    ['example.com/docs', 'https://example.com/blog', false],
    ['*.slack.com', 'https://app.slack.com/client', true],
    ['127.0.0.1', 'http://127.0.0.1:5173/x', true],
    ['https://app.example.com/*', 'https://app.example.com/p', true],
    ['https://app.example.com/*', 'http://app.example.com/p', false],
  ])('%s vs %s → %s', (pattern, url, expected) => {
    expect(compileSitePattern(pattern).test(url)).toBe(expected);
  });

  it('a line with keys passes them; a bare site disables', () => {
    const { rules, problems } = parseSiteRules('# comment\nnotion.so\nlinear.app j k <Space>');
    expect(problems).toEqual([]);
    expect(rules[0]!.disabled).toBe(true);
    expect(rules[1]!.pass).toEqual(['j', 'k', '<Space>']);
  });
});

describe('normalize', () => {
  it('fills defaults and drops invalid values', () => {
    expect(normalize(undefined)).toEqual(DEFAULT_SETTINGS);
    const s = normalize({ hintAlphabet: 'AB1', scrollStep: 5000, searchEngine: 'ftp://x', theme: 'dark', smoothScroll: false });
    expect(s.hintAlphabet).toBe(DEFAULT_SETTINGS.hintAlphabet);
    expect(s.scrollStep).toBe(DEFAULT_SETTINGS.scrollStep);
    expect(s.searchEngine).toBe(DEFAULT_SETTINGS.searchEngine);
    expect(s.theme).toBe('dark');
    expect(s.smoothScroll).toBe(false);
  });

  it('validators explain themselves', () => {
    expect(validateAlphabet('asdf')).toBeNull();
    expect(validateAlphabet('aa')).toMatch(/once/);
    expect(validateSearchEngine('https://x.com/?q=%s')).toBeNull();
    expect(validateSearchEngine('https://x.com/')).toMatch(/%s/);
  });
});
