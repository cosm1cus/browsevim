import { describe, expect, it } from 'vitest';
import { DEFAULT_MAPPINGS } from '../../src/core/commandList';
import { ruleFor } from '../../src/core/sites';
import {
  applyMappings, compileSitePattern, DEFAULT_SETTINGS, effectiveMappings, normalize, parseMappings, parseSiteRules, prefixConflicts, siteRulesFor, toggleSite,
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

describe('effectiveMappings', () => {
  const keys = (text: string) => effectiveMappings(DEFAULT_MAPPINGS, text).map(([k]) => k);

  it('your mapping wins over defaults that start with it, or that it starts with', () => {
    const a = keys('map <Space>x tab.close');
    expect(a).toContain('<Space>x');
    expect(a).not.toContain('<Space>xo');
    const b = keys('map xx tab.close');
    expect(b).toContain('xx');
    expect(b).not.toContain('x');
  });

  it('changes nothing without overlaps', () => {
    expect(effectiveMappings(DEFAULT_MAPPINGS, '')).toEqual(DEFAULT_MAPPINGS);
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

  it('"only" keeps just those keys, "on" overrides', () => {
    const { rules, problems } = parseSiteRules('a.com only j gg\nb.com on\nc.com only\nd.com on j');
    expect(rules).toHaveLength(2);
    expect(rules[0]).toMatchObject({ only: ['j', 'gg'] });
    expect(rules[1]).toEqual({ match: rules[1]!.match });
    expect(problems.map((p) => p.line)).toEqual([3, 4]);
  });
});

describe('toggleSite', () => {
  const at = (siteRules: string) => ({ ...DEFAULT_SETTINGS, siteRules });
  const off = (rules: string, url: string) => !!ruleFor(url, siteRulesFor(at(rules)))?.disabled;
  const url = 'https://www.example.com/a?b';

  it('turns exactly this site off, and back on without leaving a trace', () => {
    const a = toggleSite(at('# mine\nfoo.com j'), url)!;
    expect(a).toEqual({ on: false, siteRules: '# mine\nfoo.com j\nhttps://www.example.com/*' });
    expect(off(a.siteRules, url)).toBe(true);
    expect(off(a.siteRules, 'https://mail.example.com/')).toBe(false);
    expect(toggleSite(at(a.siteRules), url)).toEqual({ on: true, siteRules: '# mine\nfoo.com j' });
  });

  it('goes above a rule with keys and gives it back', () => {
    const a = toggleSite(at('example.com j k'), url)!;
    expect(off(a.siteRules, url)).toBe(true);
    expect(toggleSite(at(a.siteRules), url)!.siteRules).toBe('example.com j k');
  });

  it('overrides a wider rule and a built-in one', () => {
    const a = toggleSite(at('example.com'), url)!;
    expect(a.on).toBe(true);
    expect(off(a.siteRules, url)).toBe(false);
    expect(off(a.siteRules, 'https://example.com/')).toBe(true);
    expect(toggleSite(at(a.siteRules), url)!.siteRules).toBe('example.com');
    const docs = 'https://docs.google.com/document/d/1';
    const b = toggleSite(at(''), docs)!;
    expect(b).toEqual({ on: true, siteRules: 'https://docs.google.com/* on' });
    expect(off(b.siteRules, docs)).toBe(false);
  });

  it('works with ports and local files, not on browser pages', () => {
    expect(toggleSite(at(''), 'http://localhost:5173/x')!.siteRules).toBe('http://localhost:5173/*');
    expect(off(toggleSite(at(''), 'file:///C:/a.html')!.siteRules, 'file:///C:/a.html')).toBe(true);
    expect(toggleSite(at(''), 'chrome://settings')).toBeNull();
  });
});

describe('normalize', () => {
  it('fills defaults and drops invalid values', () => {
    expect(normalize(undefined)).toEqual(DEFAULT_SETTINGS);
    const s = normalize({ hintAlphabet: 'AB1', scrollStep: 5000, searchEngine: 'ftp://x', theme: 'dark', smoothScroll: false, insertEscape: 'xx' });
    expect(s.insertEscape).toBe('off');
    expect(normalize({ insertEscape: 'jk kj' }).insertEscape).toBe('jk kj');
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
