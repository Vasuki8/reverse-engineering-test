/** Turns "1-3, 5, 8-" into zero-based page groups, one group per comma. */
export const parseRanges = (input: string, pageCount: number): number[][] => {
  const parts = input
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) throw new Error('Enter at least one page or range, like 1-3, 5.');
  return parts.map((part) => {
    const match = /^(\d+)?\s*(?:(-|–)\s*(\d+)?)?$/.exec(part);
    if (!match || (!match[1] && !match[3])) throw new Error(`“${part}” isn’t a page or range.`);
    const from = match[1] ? Number(match[1]) : 1;
    const to = match[2] ? (match[3] ? Number(match[3]) : pageCount) : from;
    if (from < 1 || to > pageCount || from > pageCount) {
      throw new Error(`“${part}” is outside this document’s ${pageCount} pages.`);
    }
    if (from > to) throw new Error(`“${part}” runs backwards.`);
    return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  });
};

export const chunkPages = (pageCount: number, size: number): number[][] => {
  if (!Number.isInteger(size) || size < 1) throw new Error('Enter a whole number of 1 or more.');
  const out: number[][] = [];
  for (let i = 0; i < pageCount; i += size) {
    out.push(Array.from({ length: Math.min(size, pageCount - i) }, (_, k) => i + k));
  }
  return out;
};
