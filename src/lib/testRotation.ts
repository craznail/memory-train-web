import type { Paper, ScoreBreakdown } from '../types';

/**
 * Pick the next formal test paper index so repeated tests rotate instead of repeating paper 0:
 * 1. Prefer the first paper never recorded in score history (excluding `excludePaperId` if possible).
 * 2. Otherwise pick the least recently tested paper (oldest timestamp).
 */
export function pickNextTestPaperIndex(
  testPapers: readonly Paper[],
  history: readonly ScoreBreakdown[],
  excludePaperId?: string,
): number {
  if (testPapers.length <= 1) return 0;

  const latestByPaper = new Map<string, number>();
  for (const item of history) {
    const ts = Date.parse(item.date);
    const val = Number.isFinite(ts) ? ts : 0;
    const prev = latestByPaper.get(item.paperId);
    if (prev === undefined || val > prev) {
      latestByPaper.set(item.paperId, val);
    }
  }

  const candidateIndices = testPapers
    .map((p, idx) => ({ paper: p, idx }))
    .filter(({ paper }) => !excludePaperId || paper.id !== excludePaperId);

  const pool = candidateIndices.length > 0 ? candidateIndices : testPapers.map((paper, idx) => ({ paper, idx }));

  // 1. First never-tested paper
  const untested = pool.find(({ paper }) => !latestByPaper.has(paper.id));
  if (untested) return untested.idx;

  // 2. Least recently tested paper
  let best = pool[0];
  let bestTs = latestByPaper.get(best.paper.id) ?? 0;
  for (let i = 1; i < pool.length; i++) {
    const ts = latestByPaper.get(pool[i].paper.id) ?? 0;
    if (ts < bestTs) {
      best = pool[i];
      bestTs = ts;
    }
  }
  return best.idx;
}

/** Return the paperId of the most recent formal test (matching current pool), or null. */
export function lastTestedPaperId(
  testPapers: readonly Paper[],
  history: readonly ScoreBreakdown[],
): string | null {
  if (!history.length || !testPapers.length) return null;
  const ids = new Set(testPapers.map((p) => p.id));
  for (const item of history) {
    if (ids.has(item.paperId)) return item.paperId;
  }
  return null;
}
