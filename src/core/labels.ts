export const DEFAULT_HINT_ALPHABET = 'sadfjklewcmpgh';

/** Prefix-free hint labels over `alphabet`; the first ones are the shortest. */
export function makeLabels(n: number, alphabet = DEFAULT_HINT_ALPHABET): string[] {
  if (n <= 0) return [];
  const labels = [''];
  let offset = 0;
  while (labels.length - offset < n || labels.length === 1) {
    const p = labels[offset++]!;
    for (const ch of alphabet) labels.push(p + ch);
  }
  return labels.slice(offset, offset + n);
}
