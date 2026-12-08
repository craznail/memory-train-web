import { papersForAudience } from '../data/papers';
import type { Paper, PaperLevel } from '../types';
import { loadAudiencePack, type AudiencePack } from './audiencePrefs';
import { loadScoreHistory } from './storage';
import { createVariantSeed, generateVariantPaper } from './variantPaper';

export type DailyDifficultyTier = 'foundation' | 'starter' | 'standard' | 'challenge';

export interface DailyTierInfo {
  tier: DailyDifficultyTier;
  label: string;
  note: string;
  levels: [PaperLevel, PaperLevel, PaperLevel];
  interferenceSlots: number;
}

export interface DailyRound {
  paperId: string;
  withInterference: boolean;
  done: boolean;
  /** Answered (non-missed) / correct in this round; kept so a later 3/3 finish can be recorded as one set. */
  answered?: number;
  correct?: number;
}

export interface DailyPlan {
  date: string;
  rounds: DailyRound[];
  /** Index of the next round to play (0..rounds.length) */
  currentIndex: number;
  completed: boolean;
  /** Adaptive difficulty tier chosen when building the plan (optional for older saves). */
  tier?: DailyDifficultyTier;
  tierLabel?: string;
  tierNote?: string;
  /** Audience pack active when this plan was built. */
  audience?: AudiencePack;
  /** Number of extra retry groups started today (0 or undefined = first group). */
  retryCount?: number;
}

const PREFIX = 'memory-train-daily-';

export function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function storageKey(date: string): string {
  return `${PREFIX}${date}`;
}

/** Pick today's adaptive 3-round difficulty tier from the latest formal test score. */
export function resolveDailyTier(latestScore: number | null | undefined): DailyTierInfo {
  if (typeof latestScore !== 'number' || !Number.isFinite(latestScore)) {
    return {
      tier: 'starter',
      label: '均衡起步',
      note: '尚未正式测听力，先安排 1 初级 + 2 中级循序热身',
      levels: ['easy', 'medium', 'medium'],
      interferenceSlots: 1,
    };
  }
  const score = Math.round(latestScore);
  if (score < 60) {
    return {
      tier: 'foundation',
      label: '基础巩固',
      note: `结合上次测评（${score} 分），今日以 2 初级 + 1 中级打牢基础`,
      levels: ['easy', 'easy', 'medium'],
      interferenceSlots: 1,
    };
  }
  if (score >= 85) {
    return {
      tier: 'challenge',
      label: '进阶挑战',
      note: `上次测评 ${score} 分，今日提升至 1 中级 + 2 高级强化抗干扰`,
      levels: ['medium', 'hard', 'hard'],
      interferenceSlots: 2,
    };
  }
  return {
    tier: 'standard',
    label: '稳步进阶',
    note: `结合上次测评（${score} 分），今日由初级 → 中级 → 高级逐轮升级`,
    levels: ['easy', 'medium', 'hard'],
    interferenceSlots: 2,
  };
}

function tierConfigFor(tier: DailyDifficultyTier): Pick<DailyTierInfo, 'levels' | 'interferenceSlots'> {
  if (tier === 'foundation') return { levels: ['easy', 'easy', 'medium'], interferenceSlots: 1 };
  if (tier === 'challenge') return { levels: ['medium', 'hard', 'hard'], interferenceSlots: 2 };
  if (tier === 'standard') return { levels: ['easy', 'medium', 'hard'], interferenceSlots: 2 };
  return { levels: ['easy', 'medium', 'medium'], interferenceSlots: 1 };
}

function shuffle<T>(list: readonly T[]): T[] {
  return [...list].sort(() => Math.random() - 0.5);
}

/** Build a 3-round plan adapted to latestScore & audience; always ensures ≥1 with interference when available. */
export function buildDailyPlan(
  date: string,
  latestScore?: number | null,
  audience: AudiencePack = 'general',
): DailyPlan {
  const tierInfo = resolveDailyTier(latestScore);
  const bank = papersForAudience(audience);
  const pools: Record<PaperLevel, Paper[]> = {
    easy: shuffle(bank.filter((p) => p.level === 'easy')),
    medium: shuffle(bank.filter((p) => p.level === 'medium')),
    hard: shuffle(bank.filter((p) => p.level === 'hard')),
  };
  const used = new Set<string>();
  const picked: Paper[] = [];

  for (const level of tierInfo.levels) {
    const candidate = pools[level].find((p) => !used.has(p.id))
      ?? shuffle(bank).find((p) => !used.has(p.id))
      ?? bank[picked.length % bank.length];
    used.add(candidate.id);
    picked.push(candidate);
  }

  let remainingInterference = tierInfo.interferenceSlots;
  const rounds: DailyRound[] = picked.map((p) => {
    const canInterfere = Boolean(p.withInterference && p.interference);
    const enable = canInterfere && remainingInterference > 0;
    if (enable) remainingInterference -= 1;
    return {
      paperId: p.id,
      withInterference: enable,
      done: false,
    };
  });

  if (!rounds.some((r) => r.withInterference)) {
    const idx = picked.findIndex((p) => p.withInterference && p.interference);
    if (idx >= 0) rounds[idx].withInterference = true;
  }

  return {
    date,
    rounds,
    currentIndex: 0,
    completed: false,
    tier: tierInfo.tier,
    tierLabel: tierInfo.label,
    tierNote: tierInfo.note,
    audience,
  };
}

export function loadOrCreateDailyPlan(): DailyPlan {
  const date = localDateKey();
  const audience = loadAudiencePack();
  try {
    const raw = localStorage.getItem(storageKey(date));
    if (raw) {
      const parsed = JSON.parse(raw) as DailyPlan;
      if (parsed.date === date && Array.isArray(parsed.rounds) && parsed.rounds.length === 3) {
        const started = parsed.rounds.some((r) => r.done);
        const storedAudience = parsed.audience ?? 'general';
        if (started || storedAudience === audience) {
          return parsed;
        }
      }
    }
  } catch {
    /* ignore */
  }
  const latestScore = loadScoreHistory().latest?.overall ?? null;
  const plan = buildDailyPlan(date, latestScore, audience);
  saveDailyPlan(plan);
  return plan;
}

export function saveDailyPlan(plan: DailyPlan): void {
  try {
    localStorage.setItem(storageKey(plan.date), JSON.stringify(plan));
  } catch {
    /* ignore quota errors */
  }
}

export function markRoundDone(
  plan: DailyPlan,
  index: number,
  summary?: { answered: number; correct: number },
): DailyPlan {
  const rounds = plan.rounds.map((r, i) =>
    i === index ? { ...r, done: true, ...(summary ?? {}) } : r,
  );
  const nextIndex = Math.min(index + 1, rounds.length);
  const completed = rounds.every((r) => r.done);
  const next: DailyPlan = {
    ...plan,
    rounds,
    currentIndex: completed ? rounds.length : nextIndex,
    completed,
  };
  saveDailyPlan(next);
  return next;
}

/**
 * Same-day retry ("再练一组"): draw 3 fresh papers for the same tier & audience,
 * avoiding the just-finished rounds (and preferring unpracticed papers).
 * When the static pool for a level is exhausted, fill with deterministic variant papers.
 */
export function resetDailyPlanForRetry(
  plan: DailyPlan,
  practicedIds: readonly string[] = [],
): DailyPlan {
  const audience = plan.audience ?? loadAudiencePack();
  const fallbackTier = resolveDailyTier(loadScoreHistory().latest?.overall ?? null);
  const tier = plan.tier ?? fallbackTier.tier;
  const { levels, interferenceSlots } = tierConfigFor(tier);
  const bank = papersForAudience(audience);

  const justFinished = new Set(plan.rounds.map((r) => r.paperId));
  const practicedSet = new Set(practicedIds);
  const used = new Set<string>();
  const picked: Paper[] = [];
  let prevSeed: number | undefined;

  for (const level of levels) {
    const levelPool = shuffle(bank.filter((p) => p.level === level));
    // Priority: 1) not just finished & not previously practiced -> 2) not just finished -> 3) fresh variant paper
    const candidate =
      levelPool.find((p) => !used.has(p.id) && !justFinished.has(p.id) && !practicedSet.has(p.id)) ??
      levelPool.find((p) => !used.has(p.id) && !justFinished.has(p.id));

    if (candidate) {
      used.add(candidate.id);
      picked.push(candidate);
    } else {
      const seed = createVariantSeed(prevSeed);
      prevSeed = seed;
      const variant = generateVariantPaper(level, seed, audience);
      used.add(variant.id);
      picked.push(variant);
    }
  }

  let remainingInterference = interferenceSlots;
  const rounds: DailyRound[] = picked.map((p) => {
    const canInterfere = Boolean(p.withInterference && p.interference);
    const enable = canInterfere && remainingInterference > 0;
    if (enable) remainingInterference -= 1;
    return {
      paperId: p.id,
      withInterference: enable,
      done: false,
    };
  });

  if (!rounds.some((r) => r.withInterference)) {
    const idx = picked.findIndex((p) => p.withInterference && p.interference);
    if (idx >= 0) rounds[idx].withInterference = true;
  }

  const next: DailyPlan = {
    ...plan,
    rounds,
    currentIndex: 0,
    completed: false,
    tier,
    tierLabel: plan.tierLabel ?? fallbackTier.label,
    tierNote: plan.tierNote ?? fallbackTier.note,
    audience,
    retryCount: (plan.retryCount ?? 0) + 1,
  };
  saveDailyPlan(next);
  return next;
}

export function dailyProgressLabel(plan: DailyPlan): string {
  const done = plan.rounds.filter((r) => r.done).length;
  if (plan.completed) return `今日已完成 ${done}/3 · 可重练`;
  return `今日进度 ${done}/3 · 约10～15分钟`;
}

export interface DailyProgress {
  /** Rounds marked done today (0..total) */
  done: number;
  total: number;
  completed: boolean;
  /** True when a plan for today already exists in storage */
  hasPlan: boolean;
}

type ReadableStorage = Pick<Storage, 'getItem'>;

/**
 * Read-only: today's stored plan, or null. Unlike `loadOrCreateDailyPlan`
 * this NEVER builds, repairs or saves a plan and never writes to storage.
 */
export function peekDailyPlan(
  now: Date = new Date(),
  storage: ReadableStorage | undefined = globalThis.localStorage,
): DailyPlan | null {
  if (!storage) return null;
  const date = localDateKey(now);
  try {
    const raw = storage.getItem(storageKey(date));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyPlan;
    if (parsed?.date !== date || !Array.isArray(parsed.rounds) || parsed.rounds.length !== 3) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Home page progress (0/3 when there is no plan yet). Read-only, see `peekDailyPlan`. */
export function peekDailyProgress(
  now: Date = new Date(),
  storage: ReadableStorage | undefined = globalThis.localStorage,
): DailyProgress {
  const plan = peekDailyPlan(now, storage);
  if (!plan) return { done: 0, total: 3, completed: false, hasPlan: false };
  const done = plan.rounds.filter((r) => r && r.done === true).length;
  return { done, total: 3, completed: Boolean(plan.completed) || done === 3, hasPlan: true };
}
