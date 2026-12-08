import type { ScoreBreakdown } from '../types';
import { localDayKey } from './wrongBook';

/**
 * 学习记录 (#18): per-device-local-day counters for 连续打卡 / 每日练习量 / 正确率走势.
 *
 * The one place that decides whether a day is a check-in is `isCheckedIn` (pure).
 * Storage and pages only feed counters in and read views out. localStorage only.
 */

/** 错题本 replay: distinct questions answered in one day needed for a check-in. */
export const REVIEW_CHECKIN_MIN = 3;

export interface DayRecord {
  /** Fully finished 练听力 sets, plus 1 when a 今日训练 is finished in full (all 3 rounds). Abandoned sets and 1–2 daily rounds are never recorded. */
  sets: number;
  /** Answered (non-missed) questions / correct ones inside those sets. */
  answered: number;
  correct: number;
  /** 今日训练 plan fully finished that day. */
  dailyDone: boolean;
  /** Completed 测听力 (scores themselves stay in the existing score history). */
  tests: number;
  /** Distinct 错题本 questions answered in replay that day (cumulative within the day). */
  review: string[];
  /** REQ-11: Completed studio sessions (成像/编码/联想/宫殿练习台). Optional for V1 backward compatibility. */
  studios?: number;
}

export interface RecordsState {
  v: 1;
  /** First local day the app recorded (the update day for old users). Days before it have no data. */
  since: string;
  days: Record<string, DayRecord>;
}

export const emptyDay = (): DayRecord => ({ sets: 0, answered: 0, correct: 0, dailyDone: false, tests: 0, review: [] });

/** THE check-in rule: any of the five. */
export function isCheckedIn(d: DayRecord | undefined): boolean {
  if (!d) return false;
  return d.sets > 0 || d.dailyDone || d.tests > 0 || d.review.length >= REVIEW_CHECKIN_MIN || (d.studios ?? 0) > 0;
}

/** Anything at all happened that day (check-in or a partial 错题本复听). */
export function hasActivity(d: DayRecord | undefined): boolean {
  return !!d && (isCheckedIn(d) || d.review.length > 0);
}

/** 错题本 progress toward today's check-in, 1..REVIEW_CHECKIN_MIN-1 only; otherwise 0. */
export function reviewProgress(d: DayRecord | undefined): number {
  const n = d?.review.length ?? 0;
  return n > 0 && n < REVIEW_CHECKIN_MIN ? n : 0;
}

// ---------- day arithmetic (calendar days, DST-safe) ----------

function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function fmtDay(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setUTCDate(d.getUTCDate() + n);
  return fmtDay(d);
}
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
/** 周日 → '日' */
export function weekdayLabel(day: string): string {
  return WEEK[parseDay(day).getUTCDay()];
}
/** 2026-12-04 → 12/04 */
export function shortDay(day: string): string {
  return `${day.slice(5, 7)}/${day.slice(8, 10)}`;
}

// ---------- pure reducers ----------

function put(state: RecordsState, day: string, rec: DayRecord): RecordsState {
  return { ...state, days: { ...state.days, [day]: rec } };
}

export function withPracticeSet(
  state: RecordsState,
  day: string,
  s: { answered: number; correct: number; dailyDone?: boolean },
): RecordsState {
  const cur = state.days[day] ?? emptyDay();
  return put(state, day, {
    ...cur,
    sets: cur.sets + 1,
    answered: cur.answered + Math.max(0, s.answered),
    correct: cur.correct + Math.max(0, Math.min(s.correct, s.answered)),
    dailyDone: cur.dailyDone || !!s.dailyDone,
  });
}

export function withTest(state: RecordsState, day: string): RecordsState {
  const cur = state.days[day] ?? emptyDay();
  return put(state, day, { ...cur, tests: cur.tests + 1 });
}

/** Distinct questions only: answering the same question again does not move you toward the check-in. */
export function withReviewAnswer(state: RecordsState, day: string, questionId: string): RecordsState {
  const cur = state.days[day] ?? emptyDay();
  if (cur.review.includes(questionId)) return state;
  return put(state, day, { ...cur, review: [...cur.review, questionId] });
}

export function withStudio(state: RecordsState, day: string): RecordsState {
  const cur = state.days[day] ?? emptyDay();
  return put(state, day, { ...cur, studios: (cur.studios ?? 0) + 1 });
}

// ---------- streak ----------

export interface StreakInfo {
  /** Consecutive checked-in days ending today, or ending yesterday while today is still open. */
  current: number;
  todayDone: boolean;
  longest: number;
  /** Total checked-in days. */
  total: number;
}

export function computeStreak(state: RecordsState, today: string): StreakInfo {
  const checked = Object.keys(state.days).filter((d) => isCheckedIn(state.days[d])).sort();
  const set = new Set(checked);
  const todayDone = set.has(today);
  let current = 0;
  for (let d = todayDone ? today : addDays(today, -1); set.has(d); d = addDays(d, -1)) current += 1;
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of checked) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  return { current, todayDone, longest, total: checked.length };
}

// ---------- views ----------

export interface DayView {
  day: string;
  isToday: boolean;
  /** Before the records started: no data, drawn as a dashed placeholder. */
  none: boolean;
  sets: number;
  answered: number;
  correct: number;
  checkedIn: boolean;
  review: number;
  tests: number;
  studios: number;
}

export function dayView(state: RecordsState, day: string, today: string): DayView {
  const d = state.days[day];
  return {
    day,
    isToday: day === today,
    none: day < state.since,
    sets: d?.sets ?? 0,
    answered: d?.answered ?? 0,
    correct: d?.correct ?? 0,
    checkedIn: isCheckedIn(d),
    review: d?.review.length ?? 0,
    tests: d?.tests ?? 0,
    studios: d?.studios ?? 0,
  };
}

/** Oldest → newest, ending today. */
export function recentDays(state: RecordsState, today: string, n = 7): DayView[] {
  return Array.from({ length: n }, (_, i) => dayView(state, addDays(today, i - (n - 1)), today));
}

/** Subtitle under 每日练习量. The "还没开始记" line is only for the first recorded day (no calendar day after `since` yet). */
export const VOLUME_PLACEHOLDER = '这几天没有记录，不是你没练，是还没开始记。';

export function volumeHint(days: readonly DayView[], since: string, today: string): {
  cap: string;
  placeholder: boolean;
  total: number;
  counted: number;
  avg: string;
} {
  const hasNone = days.some((d) => d.none);
  const total = days.reduce((a, d) => a + d.sets, 0);
  const counted = days.filter((d) => !d.none).length;
  return {
    cap: hasNone ? (since === today ? '今天起' : `${shortDay(since)} 起`) : '近 7 天',
    placeholder: hasNone && today <= since,
    total,
    counted,
    avg: (total / Math.max(1, counted)).toFixed(1),
  };
}

/** Rounded percent, null when nothing was answered (never NaN). */
export function pct(correct: number, answered: number): number | null {
  return answered > 0 ? Math.round((correct / answered) * 100) : null;
}

export interface TrendPoint { x: string; v: number }

/** 测听力: latest 8 formal scores, oldest → newest (same as 能力报告). `history` is newest first. */
export function testTrend(history: readonly ScoreBreakdown[]): TrendPoint[] {
  return history
    .slice(0, 8)
    .reverse()
    .map((s) => ({ x: shortDay(localDayKey(new Date(s.date))), v: Math.round(s.overall) }));
}

/** 练听力: one point per practice day = day's correct ÷ answered; days without practice are skipped. */
export function practiceTrend(state: RecordsState, max = 8): TrendPoint[] {
  return Object.keys(state.days)
    .sort()
    .map((day) => ({ day, v: pct(state.days[day].correct, state.days[day].answered) }))
    .filter((p): p is { day: string; v: number } => p.v !== null)
    .slice(-max)
    .map((p) => ({ x: shortDay(p.day), v: p.v }));
}

export interface DayRow extends DayView {
  /** Local-day formal test scores from the score history, newest first. */
  scores: number[];
  /** Previous day was a check-in (for the 「连续打卡在这天中断」 line). */
  prevChecked: boolean;
}

/**
 * 按天记录, newest first: every day from the first recorded day to today, plus older days that only
 * have a formal test score (history from before 学习记录 started).
 */
export function buildDayRows(state: RecordsState, history: readonly ScoreBreakdown[], today: string): DayRow[] {
  const scoresByDay = new Map<string, number[]>();
  for (const s of history) {
    const d = localDayKey(new Date(s.date));
    scoresByDay.set(d, [...(scoresByDay.get(d) ?? []), Math.round(s.overall)]);
  }
  const days = new Set<string>();
  const first = Object.keys(state.days).sort()[0];
  const start = first && first < state.since ? first : state.since;
  for (let d = today; d >= start; d = addDays(d, -1)) days.add(d);
  for (const d of scoresByDay.keys()) if (d <= today) days.add(d);
  return [...days]
    .sort()
    .reverse()
    .map((day) => ({
      ...dayView(state, day, today),
      scores: scoresByDay.get(day) ?? [],
      prevChecked: isCheckedIn(state.days[addDays(day, -1)]),
    }));
}

/** Nothing recorded and no formal test ever → the empty state (no charts). */
export function isEmptyRecords(state: RecordsState, history: readonly ScoreBreakdown[]): boolean {
  return history.length === 0 && !Object.values(state.days).some((d) => hasActivity(d));
}

export type EntryKind = 'done' | 'todo' | 'progress' | 'zero' | 'zero-progress' | 'empty';
export interface EntryState {
  kind: EntryKind;
  streak: number;
  /** Replay questions answered today when still below the threshold (1..2), else 0. */
  review: number;
}

/** Entry card / banner state. `todo` = yesterday's streak is still alive; `zero` = broken or never started. */
export function entryState(state: RecordsState, history: readonly ScoreBreakdown[], today: string): EntryState {
  const s = computeStreak(state, today);
  const review = reviewProgress(state.days[today]);
  if (isEmptyRecords(state, history)) return { kind: 'empty', streak: 0, review: 0 };
  if (s.todayDone) return { kind: 'done', streak: s.current, review: 0 };
  if (review > 0) return { kind: s.current > 0 ? 'progress' : 'zero-progress', streak: s.current, review };
  return { kind: s.current > 0 ? 'todo' : 'zero', streak: s.current, review: 0 };
}

// ---------- storage (localStorage only, never uploaded) ----------

const KEY = 'memory-train-records';
const KEEP_DAYS = 400;

function isDayRecord(x: unknown): x is DayRecord {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.sets === 'number' && typeof o.answered === 'number' && typeof o.correct === 'number' &&
    typeof o.dailyDone === 'boolean' && typeof o.tests === 'number' &&
    Array.isArray(o.review) && o.review.every((q) => typeof q === 'string') &&
    (o.studios === undefined || typeof o.studios === 'number')
  );
}
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Stored state, or an empty one that starts today (not persisted until something is recorded). */
export function loadRecords(today: string = localDayKey()): RecordsState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as { since?: unknown; days?: unknown };
      if (typeof p.since === 'string' && DAY_RE.test(p.since) && p.days && typeof p.days === 'object') {
        const days: Record<string, DayRecord> = {};
        for (const [k, v] of Object.entries(p.days as Record<string, unknown>)) if (DAY_RE.test(k) && isDayRecord(v)) days[k] = v;
        return { v: 1, since: p.since, days };
      }
    }
  } catch {
    /* fall through */
  }
  return { v: 1, since: today, days: {} };
}

function saveRecords(state: RecordsState): void {
  const keep = Object.keys(state.days).sort().slice(-KEEP_DAYS);
  const days: Record<string, DayRecord> = {};
  for (const k of keep) days[k] = state.days[k];
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, days }));
  } catch {
    /* storage full / blocked: records are best-effort */
  }
}

/** Called once when the app opens: the first run (the update for old users) fixes the start day. */
export function startRecordsIfNeeded(now: Date = new Date()): void {
  try {
    if (localStorage.getItem(KEY)) return;
  } catch {
    return;
  }
  saveRecords(loadRecords(localDayKey(now)));
}

export function clearRecords(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** A finished 练听力 set. `records` = graded answers of the set; missed ones are not answered. 今日训练 goes through `recordDailyFinish`. */
export function recordPracticeSet(
  records: readonly { correct: boolean; missed: boolean }[],
  opts: { dailyDone?: boolean } = {},
  now: Date = new Date(),
): void {
  const answered = records.filter((r) => !r.missed);
  saveRecords(
    withPracticeSet(loadRecords(localDayKey(now)), localDayKey(now), {
      answered: answered.length,
      correct: answered.filter((r) => r.correct).length,
      dailyDone: opts.dailyDone,
    }),
  );
}

/**
 * 今日训练: record nothing for 1–2 finished rounds (same as an abandoned set).
 * When all 3 rounds are done, count as exactly 1 set + a check-in (`dailyDone`).
 * A same-day retry that also finishes all 3 counts as another set.
 */
export function recordDailyFinish(
  rounds: readonly { done: boolean; answered?: number; correct?: number }[],
  now: Date = new Date(),
): boolean {
  if (rounds.length < 3 || rounds.some((r) => !r.done)) return false;
  const answered = rounds.reduce((a, r) => a + Math.max(0, r.answered ?? 0), 0);
  const correct = rounds.reduce((a, r) => a + Math.max(0, r.correct ?? 0), 0);
  saveRecords(
    withPracticeSet(loadRecords(localDayKey(now)), localDayKey(now), {
      answered,
      correct,
      dailyDone: true,
    }),
  );
  return true;
}

export function recordTestDone(now: Date = new Date()): void {
  saveRecords(withTest(loadRecords(localDayKey(now)), localDayKey(now)));
}

export function recordReviewAnswer(questionId: string, now: Date = new Date()): void {
  const day = localDayKey(now);
  const cur = loadRecords(day);
  const next = withReviewAnswer(cur, day, questionId);
  if (next !== cur) saveRecords(next);
}

/** Record 1 completed studio session (成像/编码/联想/宫殿练习台) — counts as a daily check-in. */
export function recordStudioDone(now: Date = new Date()): void {
  const day = localDayKey(now);
  saveRecords(withStudio(loadRecords(day), day));
}
