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
}

const { Settings } = await import('./Settings');

const render = () => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Settings)));

describe('设置 page backup section', () => {
  beforeEach(() => installStorage());

  it('renders backup card with zero counts and disabled reset button when no data exists', () => {
    const html = render();
    assert.match(html, /data-testid="settings-backup"/);
    assert.match(html, /训练数据备份/);
    assert.match(html, /导出文件不包含 API Key/);
    assert.match(html, /导出备份/);
    assert.match(html, /导入恢复/);
    assert.match(html, /class="backup-reset-link"[^>]*disabled=""/);
    assert.match(html, /清空训练数据/);
  });

  it('reflects live training data counts and enables reset button when data exists', () => {
    installStorage({
      'memory-train-score-history': JSON.stringify({
        latest: { overall: 80, auditory: 80, antiInterference: 80, weakPoints: [], date: '2026-12-06T09:00:00Z' },
        history: [
          { overall: 80, auditory: 80, antiInterference: 80, weakPoints: [], date: '2026-12-06T09:00:00Z' },
          { overall: 75, auditory: 75, antiInterference: 75, weakPoints: [], date: '2026-12-05T09:00:00Z' },
        ],
      }),
      'memory-train-records': JSON.stringify({
        v: 1,
        since: '2026-12-01',
        days: {
          '2026-12-04': { sets: 1, answered: 5, correct: 4, tests: 0, review: [], dailyDone: false },
          '2026-12-05': { sets: 1, answered: 5, correct: 5, tests: 0, review: [], dailyDone: false },
          '2026-12-06': { sets: 0, answered: 0, correct: 0, tests: 1, review: [], dailyDone: false },
        },
      }),
      'memory-train-wrong-book': JSON.stringify({ v: 1, items: [{ id: 'w1' }, { id: 'w2' }, { id: 'w3' }, { id: 'w4' }] }),
      'mt-confirmed-scenes': JSON.stringify([{ key: 's1' }, { key: 's2' }, { key: 's3' }, { key: 's4' }, { key: 's5' }]),
    });

    const html = render();
    assert.match(html, /<strong>2<\/strong><span>测验记录<\/span>/);
    assert.match(html, /<strong>3<\/strong><span>打卡天数<\/span>/);
    assert.match(html, /<strong>4<\/strong><span>错题本<\/span>/);
    assert.match(html, /<strong>5<\/strong><span>宫殿画面<\/span>/);
    assert.doesNotMatch(html, /class="backup-reset-link"[^>]*disabled/);
  });
});
