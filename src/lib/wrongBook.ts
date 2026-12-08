import type { AnswerRecord, Paper, Question, QuestionCategory } from '../types';
import { ALL_PAPERS } from '../data/papers';
import { findVariantQuestion } from './variantPaper';

/**
 * 错题本 (#16): wrong answers in 今日训练 / 练听力 / 测听力 are collected per question id.
 * A question leaves the book after MASTER_STREAK *consecutive* correct answers,
 * with at most one counted correct per question per local calendar day.
 *
 * Everything that decides what an answer does lives in `applyAnswer` (pure).
 * Change the rules there; storage and pages only call it.
 */

export const MASTER_STREAK = 2;

/** Fixed display order (same as the design / report). */
export const WRONG_BOOK_CATEGORIES: readonly QuestionCategory[] = ['时间', '人物', '地点', '任务', '数字'];

/** Where the question was last answered wrong. 'review' = answered inside 错题本 itself. */
export type WrongSource = 'practice' | 'test' | 'daily';
export type AnswerSource = WrongSource | 'review';

export interface WrongItem {
  questionId: string;
  paperId: string;
  category: QuestionCategory;
  source: WrongSource;
  /** Consecutive counted correct answers (0..MASTER_STREAK-1 while in the book). */
  streak: number;
  /** Local day (YYYY-MM-DD) of the last counted correct answer; null right after entering / a wrong answer. */
  lastCorrectDay: string | null;
  /** ms epoch of the last wrong answer; list is sorted by this, newest first. */
  lastWrongAt: number;
}

export interface AnswerInput {
  questionId: string;
  paperId: string;
  category: QuestionCategory;
  source: AnswerSource;
  correct: boolean;
  /** REQ-12: true when user replayed the passage before answering (correct answers won't advance mastery). */
  replayed?: boolean;
  /** Device-local day, YYYY-MM-DD (see localDayKey). */
  day: string;
  /** ms epoch */
  at: number;
}

export type AnswerEvent =
  /** wrong, question was not in the book → entered with 0/MASTER_STREAK */
  | 'added'
  /** wrong, question already in the book → streak reset to 0 (even if today already counted) */
  | 'reset'
  /** correct, counted (streak +1) but not yet mastered */
  | 'counted'
  /** correct, counted, reached MASTER_STREAK → removed from the book */
  | 'mastered'
  /** correct, but a correct was already counted today → nothing changes */
  | 'duplicate-today'
  /** correct after replaying audio → does not advance or reset streak */
  | 'replayed-correct'
  /** correct and not in the book → nothing to do */
  | 'ignored';

export interface AnswerOutcome {
  /** New state of the item; null = not in the book afterwards. */
  item: WrongItem | null;
  event: AnswerEvent;
}

export function applyAnswer(prev: WrongItem | undefined, a: AnswerInput): AnswerOutcome {
  if (!a.correct) {
    const source: WrongSource = a.source === 'review' ? (prev?.source ?? 'practice') : a.source;
    return {
      item: {
        questionId: a.questionId,
        paperId: a.paperId,
        category: a.category,
        source,
        streak: 0,
        lastCorrectDay: null,
        lastWrongAt: a.at,
      },
      event: prev ? 'reset' : 'added',
    };
  }
  if (!prev) return { item: null, event: 'ignored' };
  if (a.replayed) return { item: prev, event: 'replayed-correct' };
  if (prev.lastCorrectDay === a.day) return { item: prev, event: 'duplicate-today' };
  const streak = prev.streak + 1;
  if (streak >= MASTER_STREAK) return { item: null, event: 'mastered' };
  return { item: { ...prev, streak, lastCorrectDay: a.day }, event: 'counted' };
}

/** Device-local calendar day, e.g. 2026-12-04. */
export function localDayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** True when the question already has a counted correct today (answering again today will not count). */
export function countedToday(item: WrongItem, day: string = localDayKey()): boolean {
  return item.lastCorrectDay === day;
}

// ---------- storage (localStorage only, never uploaded) ----------

const KEY = 'memory-train-wrong-book';

function isItem(x: unknown): x is WrongItem {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.questionId === 'string' &&
    typeof o.paperId === 'string' &&
    WRONG_BOOK_CATEGORIES.includes(o.category as QuestionCategory) &&
    (o.source === 'practice' || o.source === 'test' || o.source === 'daily') &&
    typeof o.streak === 'number' &&
    (o.lastCorrectDay === null || typeof o.lastCorrectDay === 'string') &&
    typeof o.lastWrongAt === 'number'
  );
}

export function loadWrongItems(): WrongItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { items?: unknown };
    if (!Array.isArray(parsed.items)) return [];
    const seen = new Set<string>();
    return parsed.items.filter(isItem).filter((i) => (seen.has(i.questionId) ? false : (seen.add(i.questionId), true)));
  } catch {
    return [];
  }
}

function saveWrongItems(items: WrongItem[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, items }));
  } catch {
    /* storage full / blocked: the wrong-book is best-effort */
  }
}

export function clearWrongBook(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Record one answer; returns what happened (the page uses it for feedback copy). */
export function recordAnswer(a: AnswerInput): AnswerOutcome {
  const items = loadWrongItems();
  const prev = items.find((i) => i.questionId === a.questionId);
  const out = applyAnswer(prev, a);
  if (out.event === 'ignored' || out.event === 'duplicate-today' || out.event === 'replayed-correct') return out;
  const rest = items.filter((i) => i.questionId !== a.questionId);
  saveWrongItems(out.item ? [...rest, out.item] : rest);
  return out;
}

/** Record one question of a paper. Unanswered (missed) questions are not recorded. */
export function recordQuestionResult(
  paper: Paper,
  q: Question,
  correct: boolean,
  source: AnswerSource,
  now: Date = new Date(),
  opts?: { replayed?: boolean },
): AnswerOutcome {
  return recordAnswer({
    questionId: q.id,
    paperId: paper.id,
    category: q.category,
    source,
    correct,
    replayed: opts?.replayed,
    day: localDayKey(now),
    at: now.getTime(),
  });
}

/** Record every answered question of a finished paper (用于测听力: nothing is revealed to the user). */
export function recordPaperRecords(
  paper: Paper,
  records: AnswerRecord[],
  source: WrongSource,
  now: Date = new Date(),
): void {
  const byId = new Map(paper.questions.map((q) => [q.id, q]));
  for (const r of records) {
    const q = byId.get(r.questionId);
    if (!q || r.missed) continue;
    recordQuestionResult(paper, q, r.correct, source, now);
  }
}

// ---------- views ----------

export interface ResolvedWrongItem {
  item: WrongItem;
  paper: Paper;
  question: Question;
}

const QUESTION_INDEX: Map<string, { paper: Paper; question: Question }> = (() => {
  const m = new Map<string, { paper: Paper; question: Question }>();
  for (const paper of ALL_PAPERS) for (const question of paper.questions) if (!m.has(question.id)) m.set(question.id, { paper, question });
  return m;
})();

export function findQuestion(questionId: string): { paper: Paper; question: Question } | undefined {
  return QUESTION_INDEX.get(questionId) ?? findVariantQuestion(questionId);
}

/** Items whose question still exists in the bank, newest wrong answer first. */
export function loadResolvedWrongBook(): ResolvedWrongItem[] {
  const out: ResolvedWrongItem[] = [];
  for (const item of loadWrongItems()) {
    const hit = findQuestion(item.questionId);
    if (hit) out.push({ item, ...hit });
  }
  return out.sort((a, b) => b.item.lastWrongAt - a.item.lastWrongAt);
}

export function wrongBookCount(): number {
  return loadResolvedWrongBook().length;
}

export interface WrongGroup {
  category: QuestionCategory;
  entries: ResolvedWrongItem[];
}

/** True when an item already has 1 correct day and can be mastered by answering right today. */
export function isReadyToMasterToday(item: WrongItem, today: string = localDayKey()): boolean {
  return item.streak >= MASTER_STREAK - 1 && item.lastCorrectDay !== today;
}

export function readyToMasterCount(
  entries: readonly ResolvedWrongItem[],
  today: string = localDayKey(),
): number {
  return entries.filter((e) => isReadyToMasterToday(e.item, today)).length;
}

/** Put items ready to master today first, preserving newest-wrong-first within each tier. */
export function sortWrongEntriesForReview(
  entries: readonly ResolvedWrongItem[],
  today: string = localDayKey(),
): ResolvedWrongItem[] {
  return [...entries].sort((a, b) => {
    const ar = isReadyToMasterToday(a.item, today) ? 1 : 0;
    const br = isReadyToMasterToday(b.item, today) ? 1 : 0;
    if (ar !== br) return br - ar;
    return b.item.lastWrongAt - a.item.lastWrongAt;
  });
}

/** Five fixed categories in display order; empty categories are omitted. Ready-to-master items float first. */
export function groupByCategory(
  entries: readonly ResolvedWrongItem[],
  today: string = localDayKey(),
): WrongGroup[] {
  return WRONG_BOOK_CATEGORIES.map((category) => ({
    category,
    entries: sortWrongEntriesForReview(
      entries.filter((e) => e.item.category === category),
      today,
    ),
  })).filter((g) => g.entries.length > 0);
}

export function countByCategory(entries: readonly ResolvedWrongItem[]): Record<QuestionCategory, number> {
  const out = { 时间: 0, 人物: 0, 地点: 0, 任务: 0, 数字: 0 } as Record<QuestionCategory, number>;
  for (const e of entries) out[e.item.category] += 1;
  return out;
}

export function formatCount(n: number): string {
  return n > 99 ? '99+' : String(n);
}

/** Optional subline shown in practice/daily immediate feedback after recording into 错题本. */
export function wrongBookHintForEvent(event: AnswerEvent): string | null {
  if (event === 'added' || event === 'reset') return '已自动收入错题本';
  if (event === 'counted') return `错题本进度 1/${MASTER_STREAK}，明天再答对一次即移出`;
  if (event === 'mastered') return `连续答对 ${MASTER_STREAK} 次，已从错题本移出`;
  if (event === 'replayed-correct') return '重听后答对了！下次一次听懂就会计入掌握进度';
  return null;
}

/** After submit, keep the play card in the played / 再听一遍 state (even if audio was never started). */
export function replayCardPlayedOnce(playedOnce: boolean, submitted: boolean): boolean {
  return playedOnce || submitted;
}

/** Replay feedback copy for one outcome (kept pure so it can be tested). */
export function feedbackCopy(event: AnswerEvent, correct: boolean, answer: string): { title: string; sub: string } {
  if (!correct) return { title: `答错了，正确答案是「${answer}」`, sub: '需连续答对 2 次，明天从 0/2 再来' };
  switch (event) {
    case 'mastered':
      return { title: '连续答对 2 次！', sub: '这道题掌握了' };
    case 'counted':
    case 'duplicate-today':
      return { title: '答对了！', sub: '已答对 1 次，明天再来一次' };
    case 'replayed-correct':
      return { title: '重听后答对了！', sub: '下次一次听懂就会计入掌握进度' };
    default:
      return { title: '答对了！', sub: '' };
  }
}
