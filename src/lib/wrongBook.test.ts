import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

function installStorage() {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      clear: () => data.clear(),
      key: (i: number) => [...data.keys()][i] ?? null,
      get length() { return data.size; },
    },
  });
  return data;
}

const W = await import('./wrongBook');
const { PAPERS } = await import('../data/papers');
const { gradeAnswers } = await import('./scoring');

const base = { questionId: 'q1', paperId: 'p1', category: '时间' as const, source: 'practice' as const };
const D1 = '2026-12-04';
const D2 = '2026-12-05';
const ans = (correct: boolean, day: string, source: 'practice' | 'test' | 'review' = 'practice', at = Date.parse(`${day}T10:00:00`)) =>
  ({ ...base, source, correct, day, at });

describe('applyAnswer (the rule function)', () => {
  it('wrong answer adds a new question with 0/2', () => {
    const r = W.applyAnswer(undefined, ans(false, D1, 'test'));
    assert.equal(r.event, 'added');
    assert.deepEqual(r.item, { questionId: 'q1', paperId: 'p1', category: '时间', source: 'test', streak: 0, lastCorrectDay: null, lastWrongAt: Date.parse(`${D1}T10:00:00`) });
  });
  it('correct answer on a question not in the book is ignored', () => {
    assert.deepEqual(W.applyAnswer(undefined, ans(true, D1)), { item: null, event: 'ignored' });
  });
  it('same-day double correct counts once', () => {
    const added = W.applyAnswer(undefined, ans(false, D1)).item!;
    const first = W.applyAnswer(added, ans(true, D1, 'review'));
    assert.equal(first.event, 'counted');
    assert.equal(first.item!.streak, 1);
    const second = W.applyAnswer(first.item!, ans(true, D1, 'test'));
    assert.equal(second.event, 'duplicate-today');
    assert.equal(second.item!.streak, 1);
    assert.deepEqual(second.item, first.item);
  });
  it('a correct on the next day is the second one and removes the question', () => {
    const added = W.applyAnswer(undefined, ans(false, D1)).item!;
    const c1 = W.applyAnswer(added, ans(true, D1)).item!;
    const c2 = W.applyAnswer(c1, ans(true, D2));
    assert.equal(c2.event, 'mastered');
    assert.equal(c2.item, null);
  });
  it('a wrong answer resets to 0 (count is consecutive, not cumulative)', () => {
    const added = W.applyAnswer(undefined, ans(false, D1)).item!;
    const c1 = W.applyAnswer(added, ans(true, D1)).item!;
    const w = W.applyAnswer(c1, ans(false, D2));
    assert.equal(w.event, 'reset');
    assert.equal(w.item!.streak, 0);
    const c = W.applyAnswer(w.item!, ans(true, D2));
    assert.equal(c.event, 'counted');
    assert.equal(c.item!.streak, 1, 'one more correct is only 1/2 again');
  });
  it('a wrong answer resets even on a day that was already counted', () => {
    const added = W.applyAnswer(undefined, ans(false, D1)).item!;
    const c1 = W.applyAnswer(added, ans(true, D2)).item!;
    assert.equal(W.countedToday(c1, D2), true);
    const w = W.applyAnswer(c1, ans(false, D2));
    assert.equal(w.event, 'reset');
    assert.equal(w.item!.streak, 0);
    assert.equal(w.item!.lastCorrectDay, null);
  });
  it('wrong → 1 correct → wrong → next-day correct is still 1/2, not mastered', () => {
    let it_ = W.applyAnswer(undefined, ans(false, D1)).item!;
    it_ = W.applyAnswer(it_, ans(true, D1)).item!;
    it_ = W.applyAnswer(it_, ans(false, D1)).item!;
    const r = W.applyAnswer(it_, ans(true, D2));
    assert.equal(r.event, 'counted');
    assert.equal(r.item!.streak, 1);
  });
  it('a mastered question re-enters at 0/2 when answered wrong later', () => {
    const added = W.applyAnswer(undefined, ans(false, D1)).item!;
    const c1 = W.applyAnswer(added, ans(true, D1)).item!;
    assert.equal(W.applyAnswer(c1, ans(true, D2)).item, null);
    const back = W.applyAnswer(undefined, ans(false, '2026-12-10', 'test'));
    assert.equal(back.event, 'added');
    assert.equal(back.item!.streak, 0);
    assert.equal(back.item!.lastCorrectDay, null);
  });
  it('wrong answer in review keeps the original source; new entries take the source given', () => {
    const added = W.applyAnswer(undefined, ans(false, D1, 'test')).item!;
    assert.equal(W.applyAnswer(added, ans(false, D2, 'review')).item!.source, 'test');
    assert.equal(W.applyAnswer(added, ans(false, D2, 'practice')).item!.source, 'practice');
  });
  it('mastery needs MASTER_STREAK = 2', () => assert.equal(W.MASTER_STREAK, 2));
});

describe('wrong-book storage', () => {
  beforeEach(() => { installStorage(); });
  const paper = PAPERS[0];
  const q = paper.questions[0];

  it('starts empty; wrong answers persist in localStorage only', () => {
    assert.deepEqual(W.loadWrongItems(), []);
    const out = W.recordQuestionResult(paper, q, false, 'practice', new Date(2026, 11, 4, 9));
    assert.equal(out.event, 'added');
    const items = W.loadWrongItems();
    assert.equal(items.length, 1);
    assert.equal(items[0].questionId, q.id);
    assert.equal(items[0].category, q.category);
    assert.equal(W.wrongBookCount(), 1);
  });
  it('same question wrong twice stays one entry (keyed by question id)', () => {
    W.recordQuestionResult(paper, q, false, 'practice', new Date(2026, 11, 4, 9));
    W.recordQuestionResult(paper, q, false, 'test', new Date(2026, 11, 4, 10));
    const items = W.loadWrongItems();
    assert.equal(items.length, 1);
    assert.equal(items[0].source, 'test');
  });
  it('full flow: wrong, correct today (1/2), correct again today ignored, next day removes', () => {
    W.recordQuestionResult(paper, q, false, 'test', new Date(2026, 11, 4, 9));
    assert.equal(W.recordQuestionResult(paper, q, true, 'review', new Date(2026, 11, 4, 11)).event, 'counted');
    assert.equal(W.recordQuestionResult(paper, q, true, 'practice', new Date(2026, 11, 4, 20)).event, 'duplicate-today');
    assert.equal(W.loadWrongItems()[0].streak, 1);
    assert.equal(W.recordQuestionResult(paper, q, true, 'practice', new Date(2026, 11, 5, 8)).event, 'mastered');
    assert.equal(W.wrongBookCount(), 0);
  });
  it('correct answers on questions not in the book write nothing', () => {
    const data = installStorage();
    assert.equal(W.recordQuestionResult(paper, q, true, 'practice').event, 'ignored');
    assert.equal(data.size, 0);
  });
  it('recordPaperRecords records wrong answers from a graded paper and skips unanswered', () => {
    const answers: Record<string, string> = {};
    paper.questions.forEach((x, i) => { if (i === 0) answers[x.id] = x.answer; else if (i === 1) answers[x.id] = '__wrong__'; });
    const records = gradeAnswers(paper, answers);
    W.recordPaperRecords(paper, records, 'test', new Date(2026, 11, 4, 9));
    const ids = W.loadWrongItems().map((i) => i.questionId);
    assert.deepEqual(ids, [paper.questions[1].id]);
  });
  it('ignores corrupt storage', () => {
    localStorage.setItem('memory-train-wrong-book', '{not json');
    assert.deepEqual(W.loadWrongItems(), []);
    localStorage.setItem('memory-train-wrong-book', JSON.stringify({ v: 1, items: [{ questionId: 1 }, null] }));
    assert.deepEqual(W.loadWrongItems(), []);
  });
  it('groups by the five categories in fixed order, newest wrong first, omitting empty groups', () => {
    const qs = paper.questions;
    const pick = (cat: string) => qs.filter((x) => x.category === cat);
    let t = 0;
    for (const cat of ['数字', '时间']) for (const x of pick(cat)) W.recordQuestionResult(paper, x, false, 'practice', new Date(2026, 11, 4, 9, ++t));
    const groups = W.groupByCategory(W.loadResolvedWrongBook());
    assert.deepEqual(groups.map((g) => g.category), ['时间', '数字']);
    assert.deepEqual(W.WRONG_BOOK_CATEGORIES, ['时间', '人物', '地点', '任务', '数字']);
  });
  it('question ids are unique across the whole bank (needed because the book is keyed by id)', () => {
    const ids = PAPERS.flatMap((p) => p.questions.map((x) => x.id));
    assert.equal(new Set(ids).size, ids.length);
  });
  it('formatCount caps at 99+', () => {
    assert.equal(W.formatCount(7), '7');
    assert.equal(W.formatCount(100), '99+');
  });
  it('daily training source persists cleanly and supports mastery across days', () => {
    const out = W.recordQuestionResult(paper, q, false, 'daily', new Date(2026, 11, 4, 9));
    assert.equal(out.event, 'added');
    assert.equal(W.loadWrongItems()[0].source, 'daily');
    assert.equal(W.recordQuestionResult(paper, q, true, 'daily', new Date(2026, 11, 4, 10)).event, 'counted');
    assert.equal(W.recordQuestionResult(paper, q, true, 'daily', new Date(2026, 11, 5, 9)).event, 'mastered');
    assert.equal(W.wrongBookCount(), 0);
  });
  it('wrongBookHintForEvent covers all outcomes', () => {
    assert.equal(W.wrongBookHintForEvent('added'), '已自动收入错题本');
    assert.equal(W.wrongBookHintForEvent('reset'), '已自动收入错题本');
    assert.match(W.wrongBookHintForEvent('counted') ?? '', /1\/2/);
    assert.match(W.wrongBookHintForEvent('mastered') ?? '', /移出/);
    assert.equal(W.wrongBookHintForEvent('ignored'), null);
    assert.equal(W.wrongBookHintForEvent('duplicate-today'), null);
  });
});
