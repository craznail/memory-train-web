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
      get length() {
        return data.size;
      },
    },
  });
  return data;
}

const { PAPERS } = await import('../data/papers');
const { localDateKey } = await import('../lib/dailyTraining');
const W = await import('../lib/wrongBook');
const { DailyTraining } = await import('./DailyTraining');
const { WrongBook } = await import('./WrongBook');
const { QuestionCard } = await import('../components/QuestionCard');

const render = (el: React.ReactElement, path = '/daily') =>
  renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, el));

describe('今日训练 v2 + 错题本联动', () => {
  beforeEach(() => installStorage());

  it('active round renders v2 PlayCard, 3-round progress strip, and skips 抗干扰 when disabled', () => {
    const today = localDateKey();
    const easy = PAPERS.find((p) => p.level === 'easy')!;
    const med = PAPERS.find((p) => p.level === 'medium')!;
    const hard = PAPERS.find((p) => p.level === 'hard')!;
    installStorage({
      [`memory-train-daily-${today}`]: JSON.stringify({
        date: today,
        currentIndex: 1,
        completed: false,
        rounds: [
          { paperId: med.id, withInterference: true, done: true, answered: 5, correct: 4 },
          { paperId: easy.id, withInterference: false, done: false },
          { paperId: hard.id, withInterference: true, done: false },
        ],
      }),
    });

    const html = render(createElement(DailyTraining));
    assert.match(html, /data-testid="daily-progress"/);
    assert.match(html, /今日进度 <strong>1<\/strong>\/3/);
    assert.match(html, /4\/5/, 'shows completed round score in 3-round strip');
    assert.match(html, /data-testid="daily-round-card"/);
    assert.match(html, /第 2\/3 轮/);
    assert.match(html, /data-testid="play-card"/, 'uses v2 PlayCard instead of old PlayOnceBar');
    assert.doesNotMatch(html, /仅播放一次/, 'practice-mode daily PlayCard allows 再听一遍');
    assert.match(html, /session-step skipped[\s\S]*抗干扰/, 'skips 抗干扰 when round.withInterference is false');
  });

  it('completed state renders v2 report banner, 3-round total, and live WrongBookEntry', () => {
    const today = localDateKey();
    const [p1, p2, p3] = PAPERS;
    installStorage({
      [`memory-train-daily-${today}`]: JSON.stringify({
        date: today,
        currentIndex: 3,
        completed: true,
        rounds: [
          { paperId: p1.id, withInterference: true, done: true, answered: 5, correct: 4 },
          { paperId: p2.id, withInterference: true, done: true, answered: 5, correct: 3 },
          { paperId: p3.id, withInterference: false, done: true, answered: 5, correct: 5 },
        ],
      }),
    });
    W.recordQuestionResult(p1, p1.questions[0], false, 'daily');

    const html = render(createElement(DailyTraining));
    assert.match(html, /data-testid="daily-done-banner"/);
    assert.match(html, /今日训练已完成/);
    assert.match(html, /三轮共答对 <strong>12<\/strong>\/15 题/);
    assert.match(html, /data-testid="wrongbook-entry"/);
    assert.match(html, /<b>1<\/b> 题待复习/);
    assert.match(html, /再练一组/);
    assert.match(html, /返回首页/);
  });

  it('WrongBook list labels questions missed in 今日训练 as 「今日训练」', () => {
    const paper = PAPERS[0];
    W.recordQuestionResult(paper, paper.questions[0], false, 'daily');
    const html = render(createElement(WrongBook), '/wrongbook');
    assert.match(html, new RegExp(`${paper.title} · 今日训练`));
  });

  it('QuestionCard renders feedbackSub notice when provided', () => {
    const q = PAPERS[0].questions[0];
    const html = renderToStaticMarkup(
      createElement(QuestionCard, {
        question: q,
        index: 0,
        total: 5,
        value: '错误选项',
        onChange() {},
        onNext() {},
        showFeedback: true,
        isCorrect: false,
        feedbackSub: '已自动收入错题本',
      }),
    );
    assert.match(html, /class="feedback-sub">已自动收入错题本<\/span>/);
  });
});
