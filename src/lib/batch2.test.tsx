import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { PAPERS } from '../data/papers';
import { buildDailyPlan, resolveDailyTier } from './dailyTraining';
import { isInterferenceCorrect, interferenceMeta } from './interference';
import { ONBOARDING_DISMISSED_KEY } from './onboarding';
import { buildProgressSummary } from './progressSummary';
import type { ScoreBreakdown, WeakCategory } from '../types';

(globalThis as unknown as { React: typeof React }).React = React;
const { InterferenceCard } = await import('../components/InterferenceCard');
const { Home } = await import('../pages/Home');
const { DailyTraining } = await import('../pages/DailyTraining');
const { ScoreReport } = await import('../pages/ScoreReport');

function installStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const writes: string[] = [];
  const storage = {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => {
      writes.push(k);
      data.set(k, v);
    },
    removeItem: (k: string) => {
      writes.push(k);
      data.delete(k);
    },
    clear: () => {
      writes.push('*');
      data.clear();
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  return { data, writes };
}

function makeScore(
  overall: number,
  date: string,
  cats: [WeakCategory, number][] = [
    ['人物', 1],
    ['时间', 1],
    ['地点', 1],
    ['任务', 1],
    ['数字', 0],
  ],
): ScoreBreakdown {
  return {
    overall,
    auditory: overall,
    antiInterference: 100,
    weakPoints: [],
    date,
    paperId: 'paper-a',
    categoryStats: cats.map(([category, correct]) => ({ category, correct, total: 1 })),
    interferencePassed: true,
  };
}

describe('Batch 2 — 1. New-user 3-step onboarding card on Home', () => {
  it('shows 3-step onboarding card for brand-new users without writing storage', () => {
    const { writes } = installStorage();
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Home)));
    assert.deepEqual(writes, []);
    assert.match(html, /data-testid="onboarding-card"/);
    assert.match(html, /新手 3 步上手/);
    assert.match(html, /href="\/test"/);
    assert.match(html, /href="\/teach\/chunking"/);
    assert.match(html, /href="\/daily"/);
  });

  it('hides onboarding card when dismissed or when user already has a score', () => {
    installStorage({ [ONBOARDING_DISMISSED_KEY]: '1' });
    const dismissedHtml = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Home)));
    assert.doesNotMatch(dismissedHtml, /data-testid="onboarding-card"/);

    const latest = makeScore(75, '2026-10-10T02:00:00Z');
    installStorage({ 'memory-train-score-history': JSON.stringify({ latest, history: [latest] }) });
    const returnedHtml = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Home)));
    assert.doesNotMatch(returnedHtml, /data-testid="onboarding-card"/);
  });
});

describe('Batch 2 — 2. Adaptive difficulty scheduling in DailyTraining', () => {
  const byId = new Map(PAPERS.map((p) => [p.id, p]));

  it('maps latest formal score into foundation, starter, standard, and challenge tiers', () => {
    assert.equal(resolveDailyTier(null).tier, 'starter');
    assert.equal(resolveDailyTier(52).tier, 'foundation');
    assert.equal(resolveDailyTier(72).tier, 'standard');
    assert.equal(resolveDailyTier(90).tier, 'challenge');

    const lowPlan = buildDailyPlan('2099-01-01', 48);
    assert.deepEqual(
      lowPlan.rounds.map((r) => byId.get(r.paperId)?.level),
      ['easy', 'easy', 'medium'],
    );
    assert.equal(lowPlan.rounds.filter((r) => r.withInterference).length, 1);

    const midPlan = buildDailyPlan('2099-01-01', 74);
    assert.deepEqual(
      midPlan.rounds.map((r) => byId.get(r.paperId)?.level),
      ['easy', 'medium', 'hard'],
    );
    assert.equal(midPlan.rounds.filter((r) => r.withInterference).length, 2);

    const highPlan = buildDailyPlan('2099-01-01', 92);
    assert.deepEqual(
      highPlan.rounds.map((r) => byId.get(r.paperId)?.level),
      ['medium', 'hard', 'hard'],
    );
    assert.equal(highPlan.rounds.filter((r) => r.withInterference).length, 2);
  });

  it('DailyTraining page renders the adaptive tier pill and rationale note', () => {
    const latest = makeScore(88, '2026-10-12T02:00:00Z');
    installStorage({ 'memory-train-score-history': JSON.stringify({ latest, history: [latest] }) });
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(DailyTraining)));
    assert.match(html, /data-testid="daily-tier-pill"[^>]*>进阶挑战/);
    assert.match(html, /data-testid="daily-tier-note"/);
    assert.match(html, /88 分/);
  });
});

describe('Batch 2 — 3. Diverse anti-interference tasks', () => {
  it('paper bank includes math, reverse-digit, and parity interference tasks', () => {
    const kinds = new Set(
      PAPERS.filter((p) => p.interference).map((p) => interferenceMeta(p.interference).kind),
    );
    assert.deepEqual([...kinds].sort(), ['math', 'parity', 'reverse']);
  });

  it('grades math, reverse-digit (ignoring whitespace), and parity tasks accurately', () => {
    assert.equal(isInterferenceCorrect({ answer: 11 }, '11'), true);
    assert.equal(isInterferenceCorrect({ answer: 11 }, ' 12 '), false);
    assert.equal(isInterferenceCorrect({ answer: '583' }, '5 8 3'), true);
    assert.equal(isInterferenceCorrect({ answer: '583' }, '385'), false);
    assert.equal(isInterferenceCorrect({ answer: '奇数' }, '奇数'), true);
    assert.equal(isInterferenceCorrect({ answer: '奇数' }, '偶数'), false);
  });

  it('InterferenceCard renders choice buttons for parity tasks and numeric hint for reverse tasks', () => {
    const parityHtml = renderToStaticMarkup(
      createElement(InterferenceCard, {
        prompt: '请判断奇偶：27 是奇数还是偶数？',
        task: { kind: 'parity', prompt: '请判断奇偶：27 是奇数还是偶数？', answer: '奇数', choices: ['奇数', '偶数'] },
        value: '奇数',
        onChange: () => {},
        onSubmit: () => {},
      }),
    );
    assert.match(parityHtml, /data-kind="parity"/);
    assert.match(parityHtml, /奇偶速判/);
    assert.match(parityHtml, /role="radiogroup"/);
    assert.match(parityHtml, />奇数</);
    assert.match(parityHtml, />偶数</);

    const reverseHtml = renderToStaticMarkup(
      createElement(InterferenceCard, {
        prompt: '请倒序输入数字：3 8 5',
        task: { kind: 'reverse', prompt: '请倒序输入数字：3 8 5', answer: '583' },
        value: '',
        onChange: () => {},
        onSubmit: () => {},
      }),
    );
    assert.match(reverseHtml, /data-kind="reverse"/);
    assert.match(reverseHtml, /倒序输入/);
    assert.match(reverseHtml, /3 8 5/);
  });
});

describe('Batch 2 — 4. Natural-language progress summary in ScoreReport', () => {
  it('returns null with fewer than 2 tests and highlights score + category gains with ≥2 tests', () => {
    assert.equal(buildProgressSummary([]), null);
    assert.equal(buildProgressSummary([makeScore(60, '2026-10-08T02:00:00Z')]), null);

    const first = makeScore(56, '2026-10-08T02:00:00Z', [
      ['人物', 1],
      ['时间', 0],
      ['地点', 1],
      ['任务', 1],
      ['数字', 0],
    ]);
    const latest = makeScore(84, '2026-10-12T02:00:00Z', [
      ['人物', 1],
      ['时间', 1],
      ['地点', 1],
      ['任务', 1],
      ['数字', 1],
    ]);
    const summary = buildProgressSummary([latest, first]);
    assert.ok(summary);
    assert.equal(summary.delta, 28);
    assert.match(summary.headline, /\+28 分/);
    assert.match(summary.detail, /2 次正式测试/);
    assert.match(summary.detail, /提升最明显/);

    installStorage({
      'memory-train-score-history': JSON.stringify({ latest, history: [latest, first] }),
    });
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ScoreReport)));
    assert.match(html, /data-testid="progress-summary"/);
    assert.match(html, /\+28 分/);
  });
});
