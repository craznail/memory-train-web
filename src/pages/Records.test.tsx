import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

(globalThis as unknown as { React: typeof React }).React = React;

function installStorage(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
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

const R = await import('../lib/records');
const { localDayKey } = await import('../lib/wrongBook');
const { Records } = await import('./Records');
const { ScoreReport } = await import('./ScoreReport');
const { RecordsEntry } = await import('../components/v2/RecordsEntry');

const render = (el: React.ReactElement) => renderToStaticMarkup(createElement(MemoryRouter, null, el));
const TODAY = localDayKey();
const ago = (n: number) => R.addDays(TODAY, -n);
const d = (o: Partial<import('../lib/records').DayRecord>) => ({ ...R.emptyDay(), ...o });
const rec = (since: string, days: Record<string, unknown>) => ({ v: 1, since, days });
const score = (overall: number, day: string) => ({
  overall, auditory: overall, antiInterference: 100, weakPoints: [], date: new Date(`${day}T09:00:00`).toISOString(), paperId: 'paper-a',
  categoryStats: [{ category: '时间', correct: 1, total: 1 }], interferencePassed: true,
});
const hist = (...s: ReturnType<typeof score>[]) => ({ latest: s[0] ?? null, history: s });

describe('学习记录 page', () => {
  beforeEach(() => installStorage());

  it('empty state: elephant, 还没有学习记录, two buttons, privacy line, no charts', () => {
    const html = render(createElement(Records));
    assert.match(html, /data-testid="records-empty"/);
    assert.match(html, /还没有学习记录/);
    assert.match(html, /elephant-empty@1x\.webp/);
    assert.match(html, /href="\/practice"[^>]*>去练听力/);
    assert.match(html, /href="\/test"[^>]*>去测听力/);
    assert.match(html, /记录只保存在这台设备上/);
    assert.doesNotMatch(html, /data-testid="lr-(week|volume|trend|list)"/);
    assert.doesNotMatch(html, /NaN/);
  });

  it('full data: banner streak, 7 dots with text, bars, trend tabs, per-day rows', () => {
    installStorage({
      'memory-train-records': rec(ago(10), {
        [ago(6)]: d({ sets: 2, answered: 10, correct: 8, tests: 1 }),
        [ago(4)]: d({ sets: 3, answered: 15, correct: 12 }),
        [ago(3)]: d({ sets: 1, answered: 5, correct: 4 }),
        [ago(2)]: d({ dailyDone: true, sets: 1, answered: 5, correct: 3 }),
        [ago(1)]: d({ review: ['a', 'b', 'c'] }),
        [TODAY]: d({ sets: 2, answered: 10, correct: 9, tests: 1 }),
      }),
      'memory-train-score-history': hist(score(72, TODAY), score(68, ago(6))),
    });
    const html = render(createElement(Records));
    assert.match(html, /data-testid="lr-streak"><strong>5<\/strong>/);
    assert.match(html, /今天已打卡 · 已练 2 套/);
    assert.match(html, /最长连续 <b>5<\/b> 天/);
    assert.match(html, /累计打卡 <b>6<\/b> 天/);
    assert.equal((html.match(/class="lr-day/g) || []).length, 7);
    assert.match(html, /aria-label="今天已打卡"/);
    assert.match(html, /aria-label="每日练习量：[^"]*套/);
    assert.match(html, /role="tablist"/);
    assert.match(html, /测听力 · 分/);
    assert.match(html, /练听力 · 正确率/);
    assert.match(html, /最近 2 次测听力/);
    assert.match(html, /练听力 2 套/);
    assert.match(html, /答对 9\/10 题/);
    assert.match(html, />90%</);
    assert.match(html, /测听力 72 分/);
    assert.match(html, /错题本复听 3 题/);
    assert.match(html, /没有练听力套数/);
    assert.doesNotMatch(html, /NaN|undefined/);
    assert.doesNotMatch(html, /data-testid="lr-first-open"/, 'a full week of data has no 从这次更新开始 note');
    assert.match(html, /完成今日训练（3 轮）/);
    assert.match(html, /近 7 天共 <b>\d+<\/b> 套 · 日均 /);
    assert.doesNotMatch(html, /还没开始记/);
  });

  it('first open (old user): note, dashed placeholders, today only, 1 test point', () => {
    installStorage({
      'memory-train-records': rec(TODAY, { [TODAY]: d({ sets: 1, answered: 5, correct: 4 }) }),
      'memory-train-score-history': hist(score(64, ago(6))),
    });
    const html = render(createElement(Records));
    assert.match(html, /学习记录从这次更新开始/);
    assert.equal((html.match(/lr-day[^"]*is-none/g) || []).length, 6);
    assert.match(html, /aria-label="周[一二三四五六日]没有记录"/);
    assert.match(html, /这几天没有记录，不是你没练，是还没开始记/);
    assert.match(html, /今天起/);
    assert.match(html, /完成今日训练（3 轮）/);
    assert.match(html, /目前只有 1 次测听力成绩/);
    assert.match(html, /再测 1 次，这里就会画出成绩变化/);
    assert.match(html, /练习没有记录/);
    assert.match(html, new RegExp(`记录从 ${R.shortDay(TODAY)} 开始`));
    assert.match(html, /测听力 64 分/);
    assert.match(html, /data-testid="lr-streak"><strong>1<\/strong>/);
  });

  it('volume hint after the start date uses 近 7 天共 n 套, not 还没开始记', () => {
    installStorage({
      'memory-train-records': rec(ago(4), { [ago(4)]: d({ sets: 1, answered: 5, correct: 2 }), [ago(2)]: d({ tests: 1 }) }),
      'memory-train-score-history': hist(score(70, ago(2))),
    });
    const html = render(createElement(Records));
    assert.match(html, /学习记录从这次更新开始/);
    assert.match(html, /近 7 天共 <b>1<\/b> 套 · 日均 0\.2 套/);
    assert.doesNotMatch(html, /还没开始记/);
    assert.match(html, /完成今日训练（3 轮）/);
  });

  it('days with no practice: 这天没练 / 连续打卡在这天中断, never NaN', () => {
    installStorage({
      'memory-train-records': rec(ago(8), { [ago(3)]: d({ sets: 1, answered: 5, correct: 5 }) }),
      'memory-train-score-history': hist(score(70, ago(8))),
    });
    const html = render(createElement(Records));
    assert.match(html, /这天没练/);
    assert.match(html, /连续打卡在这天中断/);
    assert.match(html, /今天还没练/);
    assert.match(html, /显示更早的记录/);
    assert.doesNotMatch(html, /NaN/);
  });

  it('today not yet checked in with 错题本 1/3: banner and row say so', () => {
    installStorage({
      'memory-train-records': rec(ago(5), { [ago(1)]: d({ sets: 1, answered: 5, correct: 5 }), [TODAY]: d({ review: ['q1'] }) }),
      'memory-train-score-history': hist(score(70, ago(5))),
    });
    const html = render(createElement(Records));
    assert.match(html, /data-state="progress"/);
    assert.match(html, /错题本已复听 1\/3 题/);
    assert.match(html, /data-testid="lr-streak"><strong>1<\/strong>/);
  });

  it('only test history, no practice yet: charts render, banner starts from 0', () => {
    installStorage({ 'memory-train-records': rec(TODAY, {}), 'memory-train-score-history': hist(score(64, ago(2)), score(60, ago(5))) });
    const html = render(createElement(Records));
    assert.doesNotMatch(html, /data-testid="records-empty"/);
    assert.match(html, /data-testid="lr-streak"><strong>0<\/strong>/);
    assert.match(html, /今天还没打卡/);
    assert.match(html, /任一项都能开始/);
    assert.match(html, /lr-nowrap/);
    assert.match(html, /最近 2 次测听力/);
  });

  it('records page links back to 能力报告', () => {
    const html = render(createElement(Records));
    assert.match(html, /href="\/report"/);
  });
});

describe('学习记录 entry card', () => {
  const text = (kind: Parameters<typeof RecordsEntry>[0]['state']['kind'], streak = 5, review = 0) =>
    render(createElement(RecordsEntry, { state: { kind, streak, review } }));

  it('done', () => {
    const h = text('done');
    assert.match(h, /连续打卡 <b>5<\/b> 天 · 今天已打卡/);
    assert.match(h, /href="\/records"/);
    assert.doesNotMatch(h, /is-multi/);
  });
  it('not yet today (昨天的连续天数仍算数)', () => {
    const h = text('todo');
    assert.match(h, /已连续 <b>5<\/b> 天 · 今天还没打卡/);
    assert.match(h, /测 1 次听力，或错题本复听满 3 题就接上/);
    assert.match(h, /is-multi/);
  });
  it('错题本已复听 1/3 题', () => {
    const h = text('progress', 5, 1);
    assert.match(h, /错题本已复听 <b>1\/3<\/b> 题/);
    assert.match(h, /再复听 2 题，或练完 1 套、测 1 次就接上/);
  });
  it('broken streak and 2/3 without a streak', () => {
    assert.match(text('zero', 0), /今天练完 1 套练听力或完成今日训练（3 轮）、/);
    assert.match(text('zero', 0), /就开始/);
    const p = text('zero-progress', 0, 2);
    assert.match(p, /今天错题本已复听 <b>2\/3<\/b> 题/);
    assert.match(p, /再复听 1 题/);
  });
  it('empty: lighter style, still shown', () => {
    const h = text('empty', 0);
    assert.match(h, /is-empty/);
    assert.match(h, /还没有记录。/);
  });
  it('aria-label carries the full text', () => {
    assert.match(text('progress', 5, 1), /aria-label="学习记录，已连续 5 天，错题本已复听 1\/3 题。/);
  });
});

describe('能力报告 shows the 学习记录 entry below 错题本', () => {
  beforeEach(() => installStorage());
  const order = (html: string) => [html.indexOf('data-testid="wrongbook-entry"'), html.indexOf('data-testid="records-entry"'), html.indexOf('去练习')];

  it('with a test result: 错题本 → 学习记录 → 去练习', () => {
    installStorage({ 'memory-train-score-history': hist(score(72, TODAY)) });
    const [wb, rc, go] = order(render(createElement(ScoreReport)));
    assert.ok(wb > 0 && rc > wb && go > rc, `${wb} ${rc} ${go}`);
  });
  it('without any test: still there under 错题本, state empty', () => {
    const html = render(createElement(ScoreReport));
    const [wb, rc] = order(html);
    assert.ok(wb > 0 && rc > wb);
    assert.match(html, /data-state="empty"/);
  });
});
