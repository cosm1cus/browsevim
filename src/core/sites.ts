// Built-in per-site behaviour, so apps with their own keyboard shortcuts keep them.
// `pass`: keys handed to the page when no sequence is pending. `disabled`: stay out entirely.

export interface SiteRule {
  match: RegExp;
  pass?: string[];
  disabled?: boolean;
}

export const SITE_RULES: SiteRule[] = [
  // Gmail: j/k/o/u/e/r/a/c/x/s/#/… and the g-sequences ("g i") are Gmail's own.
  {
    match: /^https:\/\/mail\.google\.com\//,
    pass: ['j', 'k', 'o', 'u', 'e', 'r', 'a', 'c', 'x', 's', 'g', '#', '/', '!', 'n', 'p', 'l', 'v', 'z', '*', 'I', 'U', '[', ']', '<CR>'],
  },
  // Google Docs / Sheets / Slides render on canvas and handle every key themselves.
  { match: /^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation|drawings)\//, disabled: true },
  // GitHub: "t" file finder, "s"/"/" search, "." github.dev, "w" branch switcher.
  { match: /^https:\/\/github\.com\//, pass: ['t', 's', '/', '.', 'w'] },
  // Figma / Excalidraw / tldraw: canvas editors with single-key tools.
  { match: /^https:\/\/(www\.)?(figma\.com\/(file|design|board)|excalidraw\.com|www\.tldraw\.com)\//, disabled: true },
];

export function ruleFor(url: string): SiteRule | undefined {
  return SITE_RULES.find((r) => r.match.test(url));
}
