import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

(globalThis as unknown as { React: typeof React }).React = React;

const card = async (props: Record<string, unknown>) => {
  const { PlayCard } = await import('../components/v2/V2');
  return renderToStaticMarkup(
    createElement(PlayCard, { phase: 'ready', playedOnce: false, onPlay: () => {}, img1x: 'a.webp', img2x: 'b.webp', ...props }),
  );
};

describe('练听力 v2 play card', () => {
  it('practice card has no 仅播放一次 tag', async () => {
    const html = await card({ onReplay: () => {} });
    assert.doesNotMatch(html, /仅播放一次/);
    assert.match(html, /data-testid="play-card"/);
  });
  it('after playback the big orange button itself is 再听一遍; no grey circle, no capsule; tip stays', async () => {
    const html = await card({ onReplay: () => {}, phase: 'answering', playedOnce: true });
    assert.match(html, /data-kind="replay"/);
    assert.match(html, /aria-label="再听一遍"/);
    assert.match(html, /没听清可以再听一遍/);
    assert.doesNotMatch(html, /v2-replay-btn/);
    assert.doesNotMatch(html, /disabled/);
    const replaying = await card({ onReplay: () => {}, phase: 'answering', playedOnce: true, replaying: true });
    assert.doesNotMatch(replaying, /data-kind="replay"/);
    assert.doesNotMatch(replaying, /aria-label="再听一遍"/);
    assert.match(replaying, /data-state="playing"/);
  });
  it('formal test card is unchanged: 仅播放一次 and no replay', async () => {
    assert.match(await card({}), /仅播放一次/);
    assert.doesNotMatch(await card({ phase: 'answering', playedOnce: true }), /再听一遍/);
  });
  it('practice page: difficulty switch sits above the v2 play card, unlocked before playback', async () => {
    const { PracticeSession } = await import('./PracticeSession');
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ['/practice?level=easy'] }, createElement(PracticeSession)),
    );
    const sw = html.indexOf('data-testid="level-switch"');
    const chips = html.indexOf('data-testid="paper-chips"');
    const pc = html.indexOf('data-testid="play-card"');
    assert.ok(sw > 0 && chips > sw && pc > chips, '难度 → 选卷 → 播放卡');
    assert.match(html, /session-step skipped[\s\S]*抗干扰/);
    assert.doesNotMatch(html, /is-locked/);
    assert.doesNotMatch(html, /仅播放一次/);
    assert.match(html, /aria-checked="true"[^>]*>初级/);
    assert.doesNotMatch(html, /level-lock|is-locked/);
  });
});

describe('练听力 options and locked switch', () => {
  it('QuestionCard options have A/B/C/D badges, selected letter is marked', async () => {
    const { QuestionCard } = await import('../components/QuestionCard');
    const q = { id: 'q', prompt: '问', answer: '下午两点', choices: ['上午十点', '中午十二点', '下午两点', '晚上六点'], category: '时间' as const };
    const html = renderToStaticMarkup(createElement(QuestionCard, { question: q, index: 0, total: 5, value: '下午两点', onChange() {}, onNext() {} }));
    for (const L of 'ABCD') assert.match(html, new RegExp(`class="letter"[^>]*>${L}<`));
    assert.match(html, /option-btn selected[\s\S]*class="letter"[^>]*>C</);
  });
});

describe('练听力选卷条', () => {
  it('each level shows 第 1–6 套 chips, defaulting to the first paper', async () => {
    const { PracticeSession } = await import('./PracticeSession');
    for (const [level, title] of [['easy', '借书'], ['medium', '周末安排'], ['hard', '运动会']] as const) {
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, { initialEntries: [`/practice?level=${level}`] }, createElement(PracticeSession)),
      );
      assert.match(html, /data-testid="paper-chips"/);
      const chipBlock = html.slice(html.indexOf('data-testid="paper-chips"'));
      assert.equal((chipBlock.match(/class="paper-chip/g) || []).length, 6, level);
      assert.match(html, new RegExp(`第 1 套 · ${title}`));
      assert.match(html, /aria-checked="true"[^>]*>第 1 套/);
    }
  });

  it('page order is 难度 → 选卷 → 播放卡 at every level; only easy skips 抗干扰', async () => {
    const { PracticeSession } = await import('./PracticeSession');
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, { initialEntries: [`/practice?level=${level}`] }, createElement(PracticeSession)),
      );
      const sw = html.indexOf('data-testid="level-switch"');
      const chips = html.indexOf('data-testid="paper-chips"');
      const pc = html.indexOf('data-testid="play-card"');
      assert.ok(sw > 0 && chips > sw && pc > chips, level);
    }
    const easy = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ['/practice?level=easy'] }, createElement(PracticeSession)),
    );
    const medium = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ['/practice?level=medium'] }, createElement(PracticeSession)),
    );
    assert.match(easy, /session-step skipped[\s\S]*抗干扰/);
    assert.doesNotMatch(medium, /session-step skipped/);
  });
});
