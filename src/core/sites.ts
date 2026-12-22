// Per-site behaviour, so apps with their own keyboard shortcuts keep them.
// `pass`: keys handed to the page when no sequence is pending. `disabled`: stay out entirely.

export interface SiteRule {
  match: RegExp;
  pass?: string[];
  disabled?: boolean;
  /** Only the mappings starting with these keys work; every other key goes to the page. */
  only?: string[];
  /** Shown on the options page for built-in rules. */
  note?: string;
}

export const BUILTIN_SITE_RULES: SiteRule[] = [
  {
    match: /^https:\/\/mail\.google\.com\//,
    pass: ['j', 'k', 'o', 'u', 'e', 'r', 'a', 'c', 'x', 's', 'g', '#', '/', '!', 'n', 'p', 'l', 'v', 'z', '*', 'I', 'U', '[', ']', '<CR>'],
    note: 'Gmail — its own j/k/o/u/e/r/a/c/x/s/#, g-sequences, / search',
  },
  {
    match: /^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation|drawings)\//,
    disabled: true,
    note: 'Google Docs, Sheets, Slides — canvas editors, off entirely',
  },
  {
    match: /^https:\/\/github\.com\//,
    pass: ['t', 's', '/', '.', 'w'],
    note: 'GitHub — t file finder, s and / search, . github.dev, w branches',
  },
  {
    match: /^https:\/\/(open\.spotify\.com|music\.youtube\.com|soundcloud\.com|music\.apple\.com)\//,
    pass: ['<Space>'],
    note: 'Spotify, YouTube Music, SoundCloud, Apple Music — Space plays and pauses',
  },
  {
    match: /^https:\/\/(www\.)?(figma\.com\/(file|design|board)|excalidraw\.com|www\.tldraw\.com)\//,
    disabled: true,
    note: 'Figma, Excalidraw, tldraw — single-key tools, off entirely',
  },
];

export function ruleFor(url: string, rules: SiteRule[]): SiteRule | undefined {
  return rules.find((r) => r.match.test(url));
}
