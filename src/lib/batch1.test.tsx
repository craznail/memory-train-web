import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { DEFAULT_HOME_ROUTE } from '../data/palaceStudio';
import { PAPERS } from '../data/papers';
import { prescriptionFor } from './weaknessAdvice';
import {
  PALACE_ROUTE_KEY,
  isCustomPalaceRoute,
  loadPalaceRoute,
  resetPalaceRoute,
  savePalaceRoute,
} from './palaceRoute';
import { registerExitGuard, tryExitGuard } from './exitGuard';
import { isBackupKey } from './backup';
import { gradeAnswers, computeTestScore } from './scoring';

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

const W = await import('./wrongBook');
const { WrongBook } = await import('../pages/WrongBook');
const { ScoreReport } = await import('../pages/ScoreReport');
const { TestResult } = await import('../pages/TestResult');
const { PalaceStudio } = await import('../pages/studio/PalaceStudio');
const { Layout } = await import('../components/Layout');

const render = (el: React.ReactElement, path = '/') =>
  renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, el));

describe('弱项直达处方', () => {
  beforeEach(() => installStorage());

  it('maps all five categories to concrete methods and optional studios', () => {
    assert.equal(prescriptionFor('数字').methodId, 'encoding');
    assert.equal(prescriptionFor('数字').studioTo, '/studio/encoding');
    assert.equal(prescriptionFor('地点').methodId, 'palace');
    assert.equal(prescriptionFor('地点').studioTo, '/studio/palace');
    assert.equal(prescriptionFor('人物').methodId, 'association');
    assert.equal(prescriptionFor('任务').methodId, 'story');
    assert.equal(prescriptionFor('时间').methodId, 'chunking');
  });

  it('ScoreReport weak cards render method links and wrongbook shortcuts when wrong items exist', () => {
    const paper = PAPERS[0];
    const numQ = paper.questions.find((q) => q.category === '数字')!;
    W.recordQuestionResult(paper, numQ, false, 'test');

    const latest = {
      overall: 60,
      auditory: 60,
      antiInterference: 60,
      weakPoints: ['数字', '地点'],
      date: '2026-12-06T09:00:00Z',
      paperId: paper.id,
      categoryStats: [
        { category: '时间' as const, correct: 1, total: 1 },
        { category: '人物' as const, correct: 1, total: 1 },
        { category: '地点' as const, correct: 0, total: 1 },
        { category: '任务' as const, correct: 1, total: 1 },
        { category: '数字' as const, correct: 0, total: 1 },
      ],
    };
    localStorage.setItem('memory-train-score-history', JSON.stringify({ latest, history: [latest] }));

    const html = render(createElement(ScoreReport));
    assert.match(html, /href="\/teach\/encoding"/);
    assert.match(html, /用「信息编码」练/);
    assert.match(html, /data-testid="weak-wrongbook-link"/);
    assert.match(html, /复习错题 1 题/);
    assert.match(html, /href="\/studio\/palace"/);
  });

  it('TestResult renders weak-rx-list with method recommendations below weak chips', () => {
    const paper = PAPERS[0];
    const answers = Object.fromEntries(
      paper.questions.map((q) => [q.id, q.category === '数字' ? '错误' : q.answer]),
    );
    const records = gradeAnswers(paper, answers);
    const score = computeTestScore(paper, records, true);
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [{ pathname: '/test/result', state: { score, records, paperId: paper.id } }] },
        createElement(TestResult),
      ),
    );
    assert.match(html, /data-testid="weak-rx-list"/);
    assert.match(html, /学「信息编码」/);
    assert.match(html, /去编码码表/);
  });
});

describe('错题本「今日可移出」置顶与高亮', () => {
  beforeEach(() => installStorage());

  it('marks streak=1 items from an earlier day as ready to master today and floats them first', () => {
    const paper = PAPERS[0];
    const q1 = paper.questions[0];
    const paper2 = PAPERS[1];
    const q2 = paper2.questions.find((q) => q.category === q1.category)!;

    // q1: answered wrong on Dec 4, answered right on Dec 5 -> ready to master on Dec 7
    W.recordQuestionResult(paper, q1, false, 'practice', new Date(2026, 11, 4, 9));
    W.recordQuestionResult(paper, q1, true, 'review', new Date(2026, 11, 5, 9));
    // q2: answered wrong more recently on Dec 6 (streak 0) -> NOT ready to master
    W.recordQuestionResult(paper2, q2, false, 'practice', new Date(2026, 11, 6, 9));

    const entries = W.loadResolvedWrongBook();
    const today = '2026-12-07';
    assert.equal(W.readyToMasterCount(entries, today), 1);

    const groups = W.groupByCategory(entries, today);
    const sameCat = groups.find((g) => g.category === q1.category)!;
    assert.equal(sameCat.entries[0].item.questionId, q1.id, 'ready-to-master item floats to top');

    const html = render(createElement(WrongBook), '/wrongbook');
    assert.match(html, /data-testid="wb-ready-banner"/);
    assert.match(html, /今天有 <b>1<\/b> 题答对即可移出/);
    assert.match(html, /data-testid="wb-ready-tag"[^>]*>今日可移出/);
  });
});

describe('个人记忆宫殿持久化', () => {
  let map: Map<string, string>;
  beforeEach(() => {
    map = installStorage();
  });

  it('saves, loads, resets custom palace route and includes key in backup allow-list', () => {
    assert.equal(isBackupKey(PALACE_ROUTE_KEY), true);
    assert.equal(isCustomPalaceRoute(loadPalaceRoute()), false);

    const custom = DEFAULT_HOME_ROUTE.map((s, i) => (i === 0 ? { ...s, name: '玄关鞋柜' } : { ...s }));
    savePalaceRoute(custom);
    const loaded = loadPalaceRoute();
    assert.equal(loaded[0].name, '玄关鞋柜');
    assert.equal(isCustomPalaceRoute(loaded), true);

    const html = render(createElement(PalaceStudio));
    assert.match(html, /玄关鞋柜 · 改名/);
    assert.match(html, /data-testid="palace-reset-route"/);

    resetPalaceRoute();
    assert.equal(loadPalaceRoute()[0].name, DEFAULT_HOME_ROUTE[0].name);

    map.set(PALACE_ROUTE_KEY, '{corrupt');
    assert.equal(loadPalaceRoute()[0].name, DEFAULT_HOME_ROUTE[0].name);
  });
});

describe('会话防误退保护', () => {
  it('exitGuard registry intercepts when active and cleans up on unsubscribe', () => {
    assert.equal(tryExitGuard(), false);
    let triggered = 0;
    const off = registerExitGuard(() => {
      triggered += 1;
      return true;
    });
    assert.equal(tryExitGuard(), true);
    assert.equal(triggered, 1);
    off();
    assert.equal(tryExitGuard(), false);
  });

  it('Layout renders guarded back button only when confirmExit is true', () => {
    const normal = render(createElement(Layout, { title: '普通页' }, createElement('div')));
    assert.doesNotMatch(normal, /data-testid="guarded-back-btn"/);
    assert.match(normal, /href="\/"/);

    const guarded = render(
      createElement(Layout, { title: '测听力', confirmExit: true }, createElement('div')),
    );
    assert.match(guarded, /data-testid="guarded-back-btn"/);
  });
});
