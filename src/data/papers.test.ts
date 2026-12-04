import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAPERS, TEST_PAPERS, pickPaper, pickPaperByIndex, papersByLevel } from './papers';
import { METHODS } from './methods';

const CATS = ['人物', '时间', '地点', '任务', '数字'];
const METHOD_IDS = new Set(METHODS.map((m) => m.id));

test('bank has 18 papers: 6 easy, 6 medium, 6 hard', () => {
  assert.equal(PAPERS.length, 18);
  const count = (l: string) => PAPERS.filter((p) => p.level === l).length;
  assert.deepEqual([count('easy'), count('medium'), count('hard')], [6, 6, 6]);
  assert.equal(new Set(PAPERS.map((p) => p.id)).size, PAPERS.length);
  assert.equal(new Set(PAPERS.flatMap((p) => p.questions.map((q) => q.id))).size, 18 * 5);
});

for (const p of PAPERS) {
  test(`paper ${p.id} is well-formed`, () => {
    assert.ok(['easy', 'medium', 'hard'].includes(p.level));
    assert.ok(p.methods.length > 0 && p.methods.every((m) => METHOD_IDS.has(m)));
    assert.equal(p.questions.length, 5);
    assert.deepEqual([...p.questions.map((q) => q.category)].sort(), [...CATS].sort());
    for (const q of p.questions) {
      assert.equal(q.choices?.length, 4, q.id);
      assert.equal(new Set(q.choices).size, 4, q.id);
      assert.ok(q.choices!.includes(q.answer), `${q.id} answer in choices`);
    }
    if (p.level === 'easy') {
      assert.equal(p.withInterference, false, `${p.id} easy has no 抗干扰`);
      assert.equal(p.interference, undefined, `${p.id} easy has no math prompt`);
    } else {
      assert.ok(p.withInterference && p.interference, `${p.id} keeps 抗干扰`);
    }
    assert.ok(p.chunks.length >= 5);
    assert.equal(new Set(p.questions.map((q) => q.id)).size, 5);
  });
}

test('formal test uses only medium papers', () => {
  assert.ok(TEST_PAPERS.length >= 3);
  assert.ok(TEST_PAPERS.every((p) => p.level === 'medium'));
  for (let i = 0; i < 20; i++) assert.equal(pickPaperByIndex(i).level, 'medium');
});

test('practice can pick by level', () => {
  for (const l of ['easy', 'hard'] as const) {
    for (let i = 0; i < 10; i++) assert.equal(pickPaper(undefined, l).level, l);
  }
});

test('paper titles use 第 N 套 and medium numbering matches the /test chips', () => {
  for (const p of PAPERS) assert.match(p.title, /^第 \d 套 · /, p.id);
  TEST_PAPERS.forEach((p, i) => assert.ok(p.title.startsWith(`第 ${i + 1} 套 · `), p.id));
});

test('each level is numbered 第 1–6 套 in papersByLevel order', () => {
  for (const level of ['easy', 'medium', 'hard'] as const) {
    const list = papersByLevel(level);
    assert.equal(list.length, 6, level);
    list.forEach((p, i) => assert.ok(p.title.startsWith(`第 ${i + 1} 套 · `), `${p.id} ${p.title}`));
  }
});

/** Difficulty bands: see docs/listening-levels.md. Easy is short and arithmetic-free; medium stays on the #17/#22 band (shared with 测听力, not lengthened in #23). */
test('papers fit the three-level difficulty standard', () => {
  const chars = (p: (typeof PAPERS)[number]) => p.passage.replace(/\s/g, '').length;
  const easy = papersByLevel('easy').map(chars);
  const medium = papersByLevel('medium').map(chars);
  const hard = papersByLevel('hard').map(chars);
  const avg = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length;
  for (const n of easy) assert.ok(n >= 16 && n <= 32, `easy length ${n}`);
  for (const n of medium) assert.ok(n >= 50 && n <= 85, `medium length ${n}`);
  for (const n of hard) assert.ok(n >= 140 && n <= 180, `hard length ${n}`);
  assert.ok(avg(medium) > avg(easy) * 3, `medium ${avg(medium)} should be > 3× easy ${avg(easy)}`);
  assert.ok(avg(hard) > avg(easy) * 5, `hard ${avg(hard)} should be > 5× easy ${avg(easy)}`);
  assert.ok(avg(hard) > avg(medium) * 1.4, `hard ${avg(hard)} should be clearly longer than medium ${avg(medium)}`);
  for (const p of papersByLevel('easy')) {
    assert.ok((p.passage.match(/[。！？]/g) || []).length <= 1, `${p.id} easy should be one short sentence`);
  }
  for (const p of ['paper-e4', 'paper-e5', 'paper-e6', 'paper-h4', 'paper-h5', 'paper-h6']) {
    assert.ok(PAPERS.some((x) => x.id === p));
  }
});
