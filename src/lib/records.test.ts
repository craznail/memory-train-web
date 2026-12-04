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

const R = await import('./records');
const D = (day: string, h = 10) => new Date(`${day}T${String(h).padStart(2, '0')}:00:00`);
const day = (o: Partial<import('./records').DayRecord> = {}): import('./records').DayRecord => ({ ...R.emptyDay(), ...o });
const state = (days: Record<string, import('./records').DayRecord>, since = '2026-11-01') => ({ v: 1 as const, since, days });
const score = (overall: number, date: string) => ({ overall, auditory: 0, antiInterference: 0, weakPoints: [], date, paperId: 'A', interferencePassed: true });

describe('isCheckedIn (the check-in rule)', () => {
  it('nothing → not checked in', () => {
    assert.equal(R.isCheckedIn(undefined), false);
    assert.equal(R.isCheckedIn(day()), false);
  });
  it('1 finished 练听力 set counts', () => assert.equal(R.isCheckedIn(day({ sets: 1 })), true));
  it('finishing 今日训练 counts', () => assert.equal(R.isCheckedIn(day({ dailyDone: true })), true));
  it('1 completed 测听力 counts', () => assert.equal(R.isCheckedIn(day({ tests: 1 })), true));
  it('错题本 replay: 2 questions do not count, 3 do', () => {
    assert.equal(R.isCheckedIn(day({ review: ['a', 'b'] })), false);
    assert.equal(R.isCheckedIn(day({ review: ['a', 'b', 'c'] })), true);
  });
  it('answers inside an unfinished set are not a check-in (nothing is stored until the set ends)', () => {
    assert.equal(R.isCheckedIn(day({ sets: 0, answered: 0, correct: 0 })), false);
  });
  it('reviewProgress is only the 1..2 band shown as n/3', () => {
    assert.equal(R.reviewProgress(day()), 0);
    assert.equal(R.reviewProgress(day({ review: ['a'] })), 1);
    assert.equal(R.reviewProgress(day({ review: ['a', 'b'] })), 2);
    assert.equal(R.reviewProgress(day({ review: ['a', 'b', 'c'] })), 0);
  });
});

describe('reducers', () => {
  it('withPracticeSet accumulates sets / answered / correct and clamps correct to answered', () => {
    let s = state({});
    s = R.withPracticeSet(s, '2026-12-04', { answered: 5, correct: 4 });
    s = R.withPracticeSet(s, '2026-12-04', { answered: 3, correct: 9 });
    assert.deepEqual(s.days['2026-12-04'], day({ sets: 2, answered: 8, correct: 7 }));
  });
  it('withReviewAnswer counts distinct questions only', () => {
    let s = state({});
    for (const q of ['a', 'a', 'b', 'a']) s = R.withReviewAnswer(s, '2026-12-04', q);
    assert.deepEqual(s.days['2026-12-04'].review, ['a', 'b']);
  });
  it('withTest and dailyDone', () => {
    let s = R.withTest(state({}), '2026-12-04');
    s = R.withPracticeSet(s, '2026-12-04', { answered: 5, correct: 5, dailyDone: true });
    assert.equal(s.days['2026-12-04'].tests, 1);
    assert.equal(s.days['2026-12-04'].dailyDone, true);
    assert.equal(s.days['2026-12-04'].sets, 1);
  });
  it('reducers do not mutate their input', () => {
    const s = state({ '2026-12-04': day({ sets: 1 }) });
    const frozen = JSON.stringify(s);
    R.withPracticeSet(s, '2026-12-04', { answered: 5, correct: 5 });
    R.withReviewAnswer(s, '2026-12-04', 'x');
    R.withTest(s, '2026-12-04');
    assert.equal(JSON.stringify(s), frozen);
  });
});

describe('day arithmetic', () => {
  it('addDays crosses month / year / leap boundaries', () => {
    assert.equal(R.addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(R.addDays('2026-03-01', -1), '2026-02-28');
    assert.equal(R.addDays('2028-03-01', -1), '2028-02-29');
    assert.equal(R.addDays('2026-12-04', -6), '2026-11-28');
  });
  it('weekday labels', () => {
    assert.equal(R.weekdayLabel('2026-12-04'), '五');
    assert.equal(R.weekdayLabel('2026-11-29'), '日');
  });
});

describe('computeStreak', () => {
  const cs = (...d: string[]) => state(Object.fromEntries(d.map((x) => [x, day({ sets: 1 })])));
  it('no days → 0', () => assert.deepEqual(R.computeStreak(state({}), '2026-12-04'), { current: 0, todayDone: false, longest: 0, total: 0 }));
  it('consecutive days ending today', () => {
    const r = R.computeStreak(cs('2026-12-02', '2026-12-03', '2026-12-04'), '2026-12-04');
    assert.deepEqual(r, { current: 3, todayDone: true, longest: 3, total: 3 });
  });
  it('today still open: yesterday\'s streak stays until midnight', () => {
    const r = R.computeStreak(cs('2026-12-02', '2026-12-03'), '2026-12-04');
    assert.equal(r.current, 2);
    assert.equal(r.todayDone, false);
  });
  it('a missed day clears it (no make-up check-ins)', () => {
    const r = R.computeStreak(cs('2026-12-01', '2026-12-02'), '2026-12-04');
    assert.equal(r.current, 0);
    assert.equal(r.longest, 2);
  });
  it('longest and total count older runs', () => {
    const r = R.computeStreak(cs('2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-12-03', '2026-12-04'), '2026-12-04');
    assert.deepEqual(r, { current: 2, todayDone: true, longest: 4, total: 6 });
  });
  it('days with only 2 replayed questions are not check-ins', () => {
    const s = state({ '2026-12-03': day({ sets: 1 }), '2026-12-04': day({ review: ['a', 'b'] }) });
    assert.equal(R.computeStreak(s, '2026-12-04').todayDone, false);
    assert.equal(R.computeStreak(s, '2026-12-04').current, 1);
  });
  it('works across a month boundary', () => {
    const r = R.computeStreak(cs('2026-11-30', '2026-12-01'), '2026-12-01');
    assert.equal(r.current, 2);
  });
});

describe('views', () => {
  it('pct never returns NaN', () => {
    assert.equal(R.pct(0, 0), null);
    assert.equal(R.pct(2, 3), 67);
    assert.equal(R.pct(1, 8), 13);
  });
  it('recentDays: 7 days ending today, days before `since` are placeholders', () => {
    const s = state({ '2026-12-04': day({ sets: 2, answered: 10, correct: 9 }) }, '2026-12-04');
    const w = R.recentDays(s, '2026-12-04');
    assert.equal(w.length, 7);
    assert.equal(w[0].day, '2026-11-28');
    assert.deepEqual(w.map((d) => d.none), [true, true, true, true, true, true, false]);
    assert.equal(w[6].isToday, true);
    assert.equal(w[6].sets, 2);
    assert.equal(w[6].checkedIn, true);
  });
  it('days since `since` without records are 0, not placeholders', () => {
    const w = R.recentDays(state({}, '2026-11-01'), '2026-12-04');
    assert.ok(w.every((d) => !d.none && d.sets === 0 && !d.checkedIn));
  });
  it('volumeHint: "还没开始记" only when no calendar day after `since` yet', () => {
    const first = R.recentDays(state({ '2026-12-04': day({ sets: 1, answered: 5, correct: 4 }) }, '2026-12-04'), '2026-12-04');
    const ph = R.volumeHint(first, '2026-12-04', '2026-12-04');
    assert.equal(ph.placeholder, true);
    assert.equal(ph.cap, '今天起');

    // A6/A9-like: placeholders remain before `since`, but days after `since` already exist (including 0-set days)
    const later = R.recentDays(state({
      '2026-12-01': day({ sets: 1, answered: 5, correct: 2 }),
      '2026-12-02': day({ tests: 1 }),
    }, '2026-12-01'), '2026-12-05');
    const st = R.volumeHint(later, '2026-12-01', '2026-12-05');
    assert.equal(st.placeholder, false);
    assert.equal(st.cap, '12/01 起');
    assert.equal(st.total, 1);
    assert.equal(st.counted, 5);
    assert.equal(st.avg, '0.2');

    const full = R.recentDays(state({
      '2026-11-28': day({ sets: 2 }), '2026-11-30': day({ sets: 3 }), '2026-12-01': day({ sets: 2 }),
      '2026-12-02': day({ sets: 1 }), '2026-12-03': day({ sets: 3 }), '2026-12-04': day({ sets: 2 }),
    }, '2026-11-01'), '2026-12-04');
    const f = R.volumeHint(full, '2026-11-01', '2026-12-04');
    assert.equal(f.placeholder, false);
    assert.equal(f.cap, '近 7 天');
    assert.equal(f.total, 13);
    assert.equal(f.avg, '1.9');
  });
  it('practiceTrend: one point per practice day = correct ÷ answered, skips days without practice', () => {
    const s = state({
      '2026-12-01': day({ sets: 2, answered: 10, correct: 7 }),
      '2026-12-02': day({ tests: 1 }),
      '2026-12-03': day({ sets: 1, answered: 0, correct: 0 }),
      '2026-12-04': day({ sets: 1, answered: 5, correct: 4 }),
    });
    assert.deepEqual(R.practiceTrend(s), [{ x: '12/01', v: 70 }, { x: '12/04', v: 80 }]);
  });
  it('practiceTrend keeps the latest 8 practice days', () => {
    const days: Record<string, import('./records').DayRecord> = {};
    for (let i = 1; i <= 12; i++) days[`2026-11-${String(i).padStart(2, '0')}`] = day({ sets: 1, answered: 5, correct: i % 6 });
    const t = R.practiceTrend(state(days));
    assert.equal(t.length, 8);
    assert.equal(t[0].x, '11/05');
    assert.equal(t[7].x, '11/12');
  });
  it('testTrend: latest 8 formal scores, oldest → newest, local-day labels', () => {
    const history = Array.from({ length: 10 }, (_, i) => score(60 + i, D(`2026-11-${String(20 - i).padStart(2, '0')}`).toISOString()));
    const t = R.testTrend(history);
    assert.equal(t.length, 8);
    assert.equal(t[7].v, 60);
    assert.equal(t[0].v, 67);
    assert.equal(t[7].x, '11/20');
  });
  it('buildDayRows: every day since start up to today (newest first) + old test-only days', () => {
    const s = state({ '2026-12-03': day({ sets: 1, answered: 5, correct: 4 }), '2026-12-04': day({ tests: 1 }) }, '2026-12-02');
    const rows = R.buildDayRows(s, [score(64, D('2026-11-28').toISOString()), score(72, D('2026-12-04').toISOString())], '2026-12-04');
    assert.deepEqual(rows.map((r) => r.day), ['2026-12-04', '2026-12-03', '2026-12-02', '2026-11-28']);
    assert.deepEqual(rows[0].scores, [72]);
    assert.equal(rows[1].prevChecked, false);
    assert.equal(rows[0].prevChecked, true);
    assert.equal(rows[3].none, true);
    assert.deepEqual(rows[3].scores, [64]);
  });
});

describe('entryState / empty', () => {
  it('nothing at all → empty (no charts)', () => {
    assert.equal(R.isEmptyRecords(state({}), []), true);
    assert.equal(R.entryState(state({}), [], '2026-12-04').kind, 'empty');
  });
  it('an old test score alone is not empty', () => {
    const h = [score(64, D('2026-11-28').toISOString())];
    assert.equal(R.isEmptyRecords(state({}, '2026-12-04'), h), false);
    assert.equal(R.entryState(state({}, '2026-12-04'), h, '2026-12-04').kind, 'zero');
  });
  const h = [score(64, D('2026-11-28').toISOString())];
  it('done / todo / zero / progress / zero-progress', () => {
    const yest = day({ sets: 1 });
    assert.deepEqual(R.entryState(state({ '2026-12-03': yest, '2026-12-04': day({ sets: 1 }) }), h, '2026-12-04'), { kind: 'done', streak: 2, review: 0 });
    assert.deepEqual(R.entryState(state({ '2026-12-03': yest }), h, '2026-12-04'), { kind: 'todo', streak: 1, review: 0 });
    assert.deepEqual(R.entryState(state({ '2026-12-01': yest }), h, '2026-12-04'), { kind: 'zero', streak: 0, review: 0 });
    assert.deepEqual(R.entryState(state({ '2026-12-03': yest, '2026-12-04': day({ review: ['a'] }) }), h, '2026-12-04'), { kind: 'progress', streak: 1, review: 1 });
    assert.deepEqual(R.entryState(state({ '2026-12-04': day({ review: ['a', 'b'] }) }), h, '2026-12-04'), { kind: 'zero-progress', streak: 0, review: 2 });
  });
  it('3 replayed questions flips progress to done', () => {
    const s = state({ '2026-12-04': day({ review: ['a', 'b', 'c'] }) });
    assert.equal(R.entryState(s, h, '2026-12-04').kind, 'done');
  });
});

describe('storage', () => {
  let data: Map<string, string>;
  beforeEach(() => { data = installStorage(); });

  it('first run fixes the start day; second run keeps it', () => {
    R.startRecordsIfNeeded(D('2026-12-04'));
    assert.equal(R.loadRecords('2026-12-09').since, '2026-12-04');
    R.startRecordsIfNeeded(D('2026-12-09'));
    assert.equal(R.loadRecords('2026-12-09').since, '2026-12-04');
  });
  it('recordPracticeSet counts only answered questions; missed ones are skipped', () => {
    R.startRecordsIfNeeded(D('2026-12-04'));
    R.recordPracticeSet([
      { correct: true, missed: false }, { correct: false, missed: false }, { correct: false, missed: true },
      { correct: true, missed: false }, { correct: true, missed: false },
    ], {}, D('2026-12-04'));
    assert.deepEqual(R.loadRecords('2026-12-04').days['2026-12-04'], day({ sets: 1, answered: 4, correct: 3 }));
  });
  it('local day is used for the key (late evening stays on that day)', () => {
    R.startRecordsIfNeeded(D('2026-12-04', 23));
    R.recordTestDone(D('2026-12-04', 23));
    R.recordTestDone(D('2026-12-05', 0));
    const s = R.loadRecords();
    assert.equal(s.days['2026-12-04'].tests, 1);
    assert.equal(s.days['2026-12-05'].tests, 1);
  });
  it('recordReviewAnswer is cumulative within the day and day-scoped', () => {
    R.startRecordsIfNeeded(D('2026-12-04'));
    for (const q of ['a', 'b']) R.recordReviewAnswer(q, D('2026-12-04'));
    assert.equal(R.isCheckedIn(R.loadRecords().days['2026-12-04']), false);
    R.recordReviewAnswer('c', D('2026-12-04', 22));
    assert.equal(R.isCheckedIn(R.loadRecords().days['2026-12-04']), true);
    R.recordReviewAnswer('d', D('2026-12-05'));
    assert.equal(R.isCheckedIn(R.loadRecords().days['2026-12-05']), false);
  });
  it('corrupt storage falls back to an empty state instead of throwing', () => {
    data.set('memory-train-records', '{not json');
    assert.deepEqual(R.loadRecords('2026-12-04'), { v: 1, since: '2026-12-04', days: {} });
    data.set('memory-train-records', JSON.stringify({ since: 5, days: [] }));
    assert.equal(R.loadRecords('2026-12-04').since, '2026-12-04');
    data.set('memory-train-records', JSON.stringify({ since: '2026-12-01', days: { '2026-12-02': { sets: 'x' }, bad: day({ sets: 1 }), '2026-12-03': day({ sets: 1 }) } }));
    assert.deepEqual(Object.keys(R.loadRecords('2026-12-04').days), ['2026-12-03']);
  });
  it('今日训练: 1 or 2 finished rounds are not recorded (same as an abandoned set)', () => {
    R.startRecordsIfNeeded(D('2026-12-05'));
    const one = [{ done: true, answered: 5, correct: 4 }, { done: false }, { done: false }];
    assert.equal(R.recordDailyFinish(one, D('2026-12-05')), false);
    assert.equal(R.loadRecords().days['2026-12-05'], undefined);
    const two = [{ done: true, answered: 5, correct: 4 }, { done: true, answered: 4, correct: 3 }, { done: false }];
    assert.equal(R.recordDailyFinish(two, D('2026-12-05')), false);
    assert.equal(R.loadRecords().days['2026-12-05'], undefined);
    assert.equal(R.isCheckedIn(R.loadRecords().days['2026-12-05']), false);
  });
  it('今日训练: all 3 rounds finished → 1 set + check-in, answers summed; a second full finish is another set', () => {
    R.startRecordsIfNeeded(D('2026-12-05'));
    const all = [
      { done: true, answered: 5, correct: 4 },
      { done: true, answered: 4, correct: 3 },
      { done: true, answered: 5, correct: 5 },
    ];
    assert.equal(R.recordDailyFinish(all, D('2026-12-05')), true);
    const rec = R.loadRecords().days['2026-12-05'];
    assert.deepEqual([rec.sets, rec.answered, rec.correct, rec.dailyDone], [1, 14, 12, true]);
    assert.equal(R.isCheckedIn(rec), true);
    assert.equal(R.recordDailyFinish(all, D('2026-12-05')), true);
    assert.equal(R.loadRecords().days['2026-12-05'].sets, 2);
  });
  it('multi-day scenario: streak grows, a skipped day breaks it', () => {
    R.startRecordsIfNeeded(D('2026-12-01'));
    const one = [{ correct: true, missed: false }];
    R.recordPracticeSet(one, {}, D('2026-12-01'));
    R.recordTestDone(D('2026-12-02'));
    for (const q of ['a', 'b', 'c']) R.recordReviewAnswer(q, D('2026-12-03'));
    assert.equal(R.computeStreak(R.loadRecords(), '2026-12-03').current, 3);
    assert.equal(R.computeStreak(R.loadRecords(), '2026-12-04').current, 3, 'still alive on the next morning');
    assert.equal(R.computeStreak(R.loadRecords(), '2026-12-05').current, 0, 'a whole day without anything breaks it');
    R.recordPracticeSet(one, {}, D('2026-12-05'));
    const s = R.computeStreak(R.loadRecords(), '2026-12-05');
    assert.deepEqual([s.current, s.longest, s.total], [1, 3, 4]);
  });
});
