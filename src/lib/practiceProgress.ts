import type { Paper } from '../types';

export const PRACTICED_PAPERS_KEY = 'memory-train-practiced-papers';

export function loadPracticedPaperIds(): string[] {
  try {
    const raw = localStorage.getItem(PRACTICED_PAPERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((x): x is string => typeof x === 'string' && x.length > 0))];
  } catch {
    return [];
  }
}

export function markPaperPracticed(paperId: string): string[] {
  const existing = loadPracticedPaperIds();
  if (!paperId || existing.includes(paperId)) return existing;
  const next = [...existing, paperId];
  try {
    localStorage.setItem(PRACTICED_PAPERS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

/** Pick the first unpracticed paper in a level list, or fall back to the first paper. */
export function pickFirstUnpracticed(
  papers: readonly Paper[],
  practicedIds: readonly string[],
): Paper | undefined {
  if (papers.length === 0) return undefined;
  const set = new Set(practicedIds);
  return papers.find((p) => !set.has(p.id)) ?? papers[0];
}

/** Pick the next paper in the same level after finishing `currentPaperId`. */
export function pickNextPracticePaper(
  papers: readonly Paper[],
  currentPaperId: string,
  practicedIds: readonly string[],
): Paper | undefined {
  if (papers.length === 0) return undefined;
  const idx = papers.findIndex((p) => p.id === currentPaperId);
  const start = idx >= 0 ? idx + 1 : 0;
  const set = new Set(practicedIds);
  // First try an unpracticed paper starting after currentPaperId (wrapping around)
  for (let offset = 0; offset < papers.length; offset++) {
    const cand = papers[(start + offset) % papers.length];
    if (cand.id !== currentPaperId && !set.has(cand.id)) return cand;
  }
  // If all papers in this level have been practiced, advance sequentially
  return papers[start % papers.length];
}
