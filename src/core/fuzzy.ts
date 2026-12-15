// Small fuzzy matcher: every query token must match as a subsequence; contiguous runs,
// word starts and early matches score higher.

export interface FuzzyResult {
  score: number;
  positions: number[];
}

function matchToken(token: string, text: string, lower: string): FuzzyResult | null {
  // Fast path: substring.
  const idx = lower.indexOf(token);
  if (idx !== -1) {
    const wordStart = idx === 0 || /[\s/._\-:?=&#]/.test(text[idx - 1] ?? '');
    return {
      score: 100 + token.length * 4 + (wordStart ? 30 : 0) - Math.min(idx, 60) * 0.5,
      positions: Array.from({ length: token.length }, (_, i) => idx + i),
    };
  }
  const positions: number[] = [];
  let score = 0;
  let from = 0;
  let prev = -2;
  for (const ch of token) {
    const i = lower.indexOf(ch, from);
    if (i === -1) return null;
    const wordStart = i === 0 || /[\s/._\-:?=&#]/.test(text[i - 1] ?? '');
    score += i === prev + 1 ? 6 : wordStart ? 4 : 1;
    positions.push(i);
    prev = i;
    from = i + 1;
  }
  // Penalise matches spread over a long distance.
  score -= (positions[positions.length - 1]! - positions[0]!) * 0.15;
  return { score, positions };
}

export function fuzzy(query: string, text: string): FuzzyResult | null {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return { score: 0, positions: [] };
  const lower = text.toLowerCase();
  let score = 0;
  const positions: number[] = [];
  for (const t of tokens) {
    const r = matchToken(t, text, lower);
    if (!r) return null;
    score += r.score;
    positions.push(...r.positions);
  }
  return { score, positions };
}
