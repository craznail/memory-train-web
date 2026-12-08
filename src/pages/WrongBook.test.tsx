import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

(globalThis as unknown as { React: typeof React }).React = React;

function installStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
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
}

const { PAPERS } = await import('../data/papers');
const W = await import('../lib/wrongBook');
const { feedbackCopy, replayCardPlayedOnce } = W;
const { WrongBook } = await import('./WrongBook');
const { Home } = await import('./Home');
const { ScoreReport } = await import('./ScoreReport');
const { WrongBookEntry } = await import('../components/v2/WrongBookEntry');

const render = (el: React.ReactElement, path = '/') =>
  renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, el));

const paper = PAPERS[0];
const wrong = (qi: number, day = new Date(2026, 11, 4, 9, qi)) => W.recordQuestionResult(paper, paper.questions[qi], false, 'practice', day);

describe('错题本 page', () => {
  beforeEach(() => installStorage());

  it('empty state uses the existing elephant illustration and links to 练听力', () => {
    const html = render(createElement(WrongBook), '/wrongbook');
    assert.match(html, /data-testid="wrongbook-empty"/);
    assert.match(html, /还没有错题，继续保持/);
    assert.match(html, /elephant-empty@1x\.webp/);
    assert.match(html, /href="\/practice"/);
  });

  it('list shows total, five category chips, groups in fixed order with 答对 n/2', () => {
    paper.questions.forEach((_, i) => wrong(i));
    const html = render(createElement(WrongBook), '/wrongbook');
    assert.match(html, new RegExp(`<strong>${paper.questions.length}</strong>`));
    for (const c of ['时间', '人物', '地点', '任务', '数字']) assert.match(html, new RegExp(`id="wb-g-${c}"`));
    const pos = ['时间', '人物', '地点', '任务', '数字'].map((c) => html.indexOf(`id="wb-g-${c}"`));
    assert.deepEqual([...pos].sort((a, b) => a - b), pos, 'fixed category order');
    assert.match(html, /答对 0\/2/);
    assert.match(html, /复习本类/);
    assert.match(html, new RegExp(`${paper.title} · 练听力`));
  });

  it('after a counted correct today the list card still shows only 答对 1/2 (no extra hint)', () => {
    wrong(0);
    W.recordQuestionResult(paper, paper.questions[0], true, 'review');
    const html = render(createElement(WrongBook), '/wrongbook');
    assert.match(html, /答对 1\/2/);
    assert.doesNotMatch(html, /明天再来一次/);
  });

  it('single replay: PlayCard with 再听一遍 support, submit disabled until an option is picked, nothing revealed', () => {
    wrong(0);
    const q = paper.questions[0];
    const html = render(createElement(WrongBook), `/wrongbook?q=${q.id}`);
    assert.match(html, /data-testid="play-card"/);
    assert.match(html, /错题回放/);
    assert.match(html, new RegExp(q.prompt));
    assert.match(html, /disabled=""[^>]*>提交答案/);
    assert.doesNotMatch(html, /feedback|正确答案|你的选择/);
    assert.doesNotMatch(html, /v2-progress/, 'no 第 n/m 题 bar for single-question replay');
    assert.match(html, /完成|提交答案/);
  });

  it('category replay shows the 第 1/n 题 progress bar', () => {
    wrong(0);
    const q = paper.questions[0];
    const html = render(createElement(WrongBook), `/wrongbook?cat=${encodeURIComponent(q.category)}`);
    assert.match(html, /v2-progress/);
  });

  it('unknown question id shows a friendly fallback, not a crash', () => {
    const html = render(createElement(WrongBook), '/wrongbook?q=nope');
    assert.match(html, /wrongbook-replay-empty/);
  });
});

describe('entries', () => {
  beforeEach(() => installStorage());

  it('entry card: count, 99+, and the zero state', () => {
    assert.match(render(createElement(WrongBookEntry, { count: 7 })), /aria-label="错题本，7 题待复习"[\s\S]*<b>7<\/b> 题待复习/);
    assert.match(render(createElement(WrongBookEntry, { count: 123 })), /<b>99\+<\/b>/);
    const zero = render(createElement(WrongBookEntry, { count: 0 }));
    assert.match(zero, /还没有错题，继续保持/);
    assert.match(zero, /is-empty/);
    assert.match(zero, /href="\/wrongbook"/);
  });

  it('home shows the entry between 测听力 and 学方法, with the live count', () => {
    wrong(0);
    wrong(1);
    const html = render(createElement(Home));
    const t = html.indexOf('测出你的听觉记忆水平');
    const e = html.indexOf('data-testid="wrongbook-entry"');
    const m = html.indexOf('学方法');
    assert.ok(t > 0 && e > t && m > e);
    assert.match(html, /<b>2<\/b> 题待复习/);
  });

  it('能力报告 shows the entry even with no test records', () => {
    assert.match(render(createElement(ScoreReport)), /data-testid="wrongbook-entry"/);
  });

  it('能力报告 shows the entry between 弱项 and 去练习 when there are records', () => {
    const stat = (category: string, correct: number) => ({ category, correct, total: 1 });
    const latest = { overall: 72, auditory: 78, antiInterference: 60, weakPoints: ['人物'], date: '2026-12-04T09:00:00', paperId: 'p', categoryStats: [stat('时间', 1), stat('人物', 0), stat('地点', 1), stat('任务', 1), stat('数字', 1)], interferencePassed: true };
    installStorage({ 'memory-train-score-history': JSON.stringify({ latest, history: [latest] }) });
    const html = render(createElement(ScoreReport));
    const e = html.indexOf('data-testid="wrongbook-entry"');
    const go = html.indexOf('去练习');
    assert.ok(e > 0 && go > e);
  });
});

describe('replay feedback copy', () => {
  it('covers every outcome', () => {
    assert.deepEqual(feedbackCopy('counted', true, 'x'), { title: '答对了！', sub: '已答对 1 次，明天再来一次' });
    assert.deepEqual(feedbackCopy('mastered', true, 'x'), { title: '连续答对 2 次！', sub: '这道题掌握了' });
    assert.deepEqual(feedbackCopy('duplicate-today', true, 'x'), { title: '答对了！', sub: '已答对 1 次，明天再来一次' });
    const bad = feedbackCopy('reset', false, '下午两点');
    assert.equal(bad.title, '答错了，正确答案是「下午两点」');
    assert.equal(bad.sub, '需连续答对 2 次，明天从 0/2 再来');
  });
});

describe('replay play card after submit', () => {
  it('stays in the played state once an answer has been submitted, even if audio never started', () => {
    assert.equal(replayCardPlayedOnce(false, true), true);
    assert.equal(replayCardPlayedOnce(true, true), true);
    assert.equal(replayCardPlayedOnce(true, false), true);
    assert.equal(replayCardPlayedOnce(false, false), false);
  });
});
