import { PAPERS } from '../data/papers';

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

/** Build a 3-round plan: shuffle papers, ensure ≥1 with interference */
export function buildDailyPlan(date: string): DailyPlan {
  const shuffled = [...PAPERS].sort(() => Math.random() - 0.5);
  const withI = shuffled.filter((p) => p.withInterference && p.interference);
  const rest = shuffled.filter((p) => !withI.includes(p));
  // Guarantee at least one paper that actually has a math prompt, then fill.
  const picked = [...withI.slice(0, 1), ...rest, ...withI.slice(1)].slice(0, 3);
  while (picked.length < 3) {
    picked.push(PAPERS[picked.length % PAPERS.length]);
  }
  const rounds: DailyRound[] = picked.map((p, i) => ({
    paperId: p.id,
    // Only enable 抗干扰 when the paper has a prompt; keep ≥1 such round when possible.
    withInterference: Boolean(p.withInterference && p.interference && (i === 0 || i === 1)),
    done: false,
  }));
  if (!rounds.some((r) => r.withInterference)) {
    const idx = picked.findIndex((p) => p.withInterference && p.interference);
    if (idx >= 0) rounds[idx].withInterference = true;
  }
  return {
    date,
    rounds,
    currentIndex: 0,
    completed: false,
  };
}

export function loadOrCreateDailyPlan(): DailyPlan {
  const date = localDateKey();
  try {
    const raw = localStorage.getItem(storageKey(date));
    if (raw) {
      const parsed = JSON.parse(raw) as DailyPlan;
      if (parsed.date === date && Array.isArray(parsed.rounds) && parsed.rounds.length === 3) {
        return parsed;
      }
    }
  } catch {
    /* ignore */
  }
  const plan = buildDailyPlan(date);
  saveDailyPlan(plan);
  return plan;
}

export function saveDailyPlan(plan: DailyPlan): void {
  localStorage.setItem(storageKey(plan.date), JSON.stringify(plan));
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

/** Same-day retry: reset done flags, keep paper assignment */
export function resetDailyPlanForRetry(plan: DailyPlan): DailyPlan {
  const next: DailyPlan = {
    ...plan,
    rounds: plan.rounds.map((r) => ({ paperId: r.paperId, withInterference: r.withInterference, done: false })),
    currentIndex: 0,
    completed: false,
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
