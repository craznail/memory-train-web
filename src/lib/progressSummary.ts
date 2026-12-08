import type { ScoreBreakdown, WeakCategory } from '../types';
import { categoryPct } from './scoring';

export interface ProgressSummary {
  headline: string;
  detail: string;
  delta: number;
  firstScore: number;
  latestScore: number;
  bestScore: number;
  testCount: number;
  topImproved?: {
    category: WeakCategory;
    gain: number;
  };
}

/**
 * Summarize formal test progress in natural Chinese.
 * `history` is stored newest-first (`history[0]` = latest, `history[length - 1]` = earliest).
 * Returns null when fewer than 2 formal tests exist.
 */
export function buildProgressSummary(history: readonly ScoreBreakdown[]): ProgressSummary | null {
  if (history.length < 2) return null;

  const latest = history[0];
  const first = history[history.length - 1];
  const latestScore = Math.round(latest.overall);
  const firstScore = Math.round(first.overall);
  const delta = latestScore - firstScore;
  const bestScore = Math.max(...history.map((s) => Math.round(s.overall)));
  const testCount = history.length;

  let topImproved: { category: WeakCategory; gain: number } | undefined;
  if (first.categoryStats?.length && latest.categoryStats?.length) {
    const firstMap = new Map(first.categoryStats.map((c) => [c.category, categoryPct(c)]));
    for (const stat of latest.categoryStats) {
      const prev = firstMap.get(stat.category);
      if (prev === undefined) continue;
      const gain = categoryPct(stat) - prev;
      if (gain > 0 && (!topImproved || gain > topImproved.gain)) {
        topImproved = { category: stat.category, gain };
      }
    }
  }

  let headline: string;
  if (delta > 0) {
    headline = `相比首次测评提升 +${delta} 分（${firstScore} → ${latestScore} 分）`;
  } else if (delta === 0) {
    headline = `与首次测评持平（${latestScore} 分）`;
  } else {
    headline = `本次较首次低 ${Math.abs(delta)} 分（历史最高 ${bestScore} 分）`;
  }

  const parts: string[] = [`已完成 ${testCount} 次正式测试，历史最高 ${bestScore} 分`];
  if (topImproved) {
    parts.push(`「${topImproved.category}」提升最明显（+${topImproved.gain}%）`);
  }
  const tail =
    delta > 0
      ? '，继续按弱项针对练习就能稳步巩固。'
      : '，阶段性波动很正常，先练下方弱项很快会回升。';

  return {
    headline,
    detail: `${parts.join('，')}${tail}`,
    delta,
    firstScore,
    latestScore,
    bestScore,
    testCount,
    topImproved,
  };
}
