import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { papersByLevel } from '../data/papers';
import { gradeAnswers, summarizePractice } from '../lib/scoring';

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

const { PracticeEnd } = await import('./PracticeEnd');
const { PracticeSession } = await import('./PracticeSession');
const { Settings } = await import('./Settings');
const { PlayCard } = await import('../components/v2/V2');
const { PassageTranscript } = await import('../components/v2/PassageTranscript');
const { markPaperPracticed } = await import('../lib/practiceProgress');

describe('PracticeEnd v2 & smart next-paper flow', () => {
  beforeEach(() => installStorage());

  it('renders v2 banner, per-question rows, collapsed transcript, and smart 练下一套 link', () => {
    const easyPapers = papersByLevel('easy');
    const p1 = easyPapers[0];
    const p2 = easyPapers[1];
    markPaperPracticed(p1.id);

    const [q0, q1] = p1.questions;
    const wrongChoice = q1.choices?.find((c) => c !== q1.answer) ?? 'wrong';
    const records = gradeAnswers(p1, { [q0.id]: q0.answer, [q1.id]: wrongChoice });
    const summary = summarizePractice(records);

    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [{ pathname: '/practice/end', state: { summary, paperId: p1.id, records } }] },
        createElement(PracticeEnd),
      ),
    );

    assert.match(html, /data-testid="practice-end-banner"/);
    assert.match(html, /练习完成/);
    assert.match(html, new RegExp(`<strong>1</strong><span>/ ${p1.questions.length}</span>`));
    assert.equal(html.match(/data-testid="practice-result-row"/g)?.length, p1.questions.length);
    assert.match(html, /data-testid="passage-transcript"/);
    assert.match(html, /核对听力原文/);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /练下一套/);
    assert.match(html, new RegExp(`href="/practice\\?level=easy&amp;paper=${encodeURIComponent(p2.id)}"`));
    assert.match(html, /再练本套/);
  });

  it('PracticeSession marks practiced paper with ✓ and auto-picks first unpracticed paper', () => {
    const easyPapers = papersByLevel('easy');
    markPaperPracticed(easyPapers[0].id);

    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/practice?level=easy'] },
        createElement(PracticeSession),
      ),
    );

    assert.match(html, /paper-chip-done[^>]*>✓/);
    assert.match(html, new RegExp(easyPapers[1].title));
    assert.match(html, /data-testid="speed-control"/);
  });

  it('PlayCard renders live progress bar while playing and PassageTranscript highlights keywords when open', () => {
    const playingHtml = renderToStaticMarkup(
      createElement(PlayCard, {
        phase: 'playing',
        playedOnce: false,
        playStatus: 'playing',
        progress: 0.42,
        playbackRate: 0.8,
        onPlaybackRateChange: () => {},
        onPlay: () => {},
        img1x: 'a.webp',
        img2x: 'b.webp',
      }),
    );
    assert.match(playingHtml, /data-testid="play-progress"/);
    assert.match(playingHtml, /aria-valuenow="42"/);
    assert.match(playingHtml, /width:42%/);
    assert.match(playingHtml, /data-testid="speed-control"/);

    const openTranscript = renderToStaticMarkup(
      createElement(PassageTranscript, {
        passage: '明天下午两点在图书馆集合。',
        highlights: ['下午两点', '图书馆'],
        defaultOpen: true,
      }),
    );
    assert.match(openTranscript, /收起听力原文/);
    assert.match(openTranscript, /<mark class="pt-mark">下午两点<\/mark>/);
    assert.match(openTranscript, /<mark class="pt-mark">图书馆<\/mark>/);
  });

  it('Settings page renders 朗读语速 preference card', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Settings)));
    assert.match(html, /data-testid="settings-playback"/);
    assert.match(html, /朗读语速/);
    assert.match(html, /慢速 0\.8x/);
    assert.match(html, /标准 1\.0x/);
    assert.match(html, /快速 1\.2x/);
  });
});
