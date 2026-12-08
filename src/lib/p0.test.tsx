import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { getPaperById, TEST_PAPERS } from '../data/papers';
import { playPassage, readingDurationSec, stopPlayback } from './audio';
import { speak } from './tts';
import { interferenceTimeLimitSec } from './interference';
import {
  PRACTICE_INTERFERENCE_TIMER_KEY,
  loadPracticeInterferenceTimerEnabled,
  savePracticeInterferenceTimerEnabled,
} from './interferencePrefs';
import { exportTrainingBackup } from './backup';
import { lastTestedPaperId, pickNextTestPaperIndex } from './testRotation';
import { buildDailyPlan, resetDailyPlanForRetry, saveDailyPlan } from './dailyTraining';
import { saveScore } from './storage';
import type { ScoreBreakdown } from '../types';

(globalThis as unknown as { React: typeof React }).React = React;

function makeStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k) => (store.has(k) ? store.get(k)! : null),
    key: (i) => Array.from(store.keys())[i] ?? null,
    removeItem: (k) => {
      store.delete(k);
    },
    setItem: (k, v) => {
      store.set(k, String(v));
    },
  };
}

function makeScore(paperId: string, date: string, extra?: Partial<ScoreBreakdown>): ScoreBreakdown {
  return {
    overall: 78,
    accuracy: 80,
    antiInterference: 75,
    categoryStats: [],
    date,
    paperId,
    ...extra,
  };
}

const origLocalStorage = globalThis.localStorage;
const origWindow = (globalThis as { window?: unknown }).window;
const origUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: makeStorage(),
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  stopPlayback();
  Object.defineProperty(globalThis, 'localStorage', {
    value: origLocalStorage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'window', {
    value: origWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
    value: origUtterance,
    configurable: true,
    writable: true,
  });
});

describe('P0 REQ-04: Formal test paper rotation', () => {
  it('picks untested papers first and avoids excluded paper', () => {
    const papers = TEST_PAPERS.slice(0, 3);
    assert.equal(pickNextTestPaperIndex(papers, []), 0);
    assert.equal(pickNextTestPaperIndex(papers, [], papers[0].id), 1);

    const h1 = [makeScore(papers[0].id, '2026-04-01T10:00:00Z')];
    assert.equal(pickNextTestPaperIndex(papers, h1), 1);
    assert.equal(lastTestedPaperId(papers, h1), papers[0].id);
  });

  it('rotates to the least recently tested paper when all have been tested', () => {
    const papers = TEST_PAPERS.slice(0, 3);
    const history = [
      makeScore(papers[2].id, '2026-04-03T10:00:00Z'),
      makeScore(papers[0].id, '2026-04-02T10:00:00Z'),
      makeScore(papers[1].id, '2026-04-01T10:00:00Z'),
    ];
    assert.equal(pickNextTestPaperIndex(papers, history), 1);
    assert.equal(pickNextTestPaperIndex(papers, history, papers[1].id), 0);
    assert.equal(lastTestedPaperId(papers, history), papers[2].id);
  });

  it('auto-rotates in TestSession SSR and marks most recently tested paper', async () => {
    const { TestSession } = await import('../pages/TestSession');
    saveScore(makeScore(TEST_PAPERS[0].id, '2026-04-05T10:00:00Z'));
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/test']}>
        <TestSession />
      </MemoryRouter>,
    );
    assert.match(html, /上次刚测/);
    assert.ok(html.includes(TEST_PAPERS[1].title), 'expected TestSession to auto-select paper 1');
  });

  it('TestResult 再测一次 link passes exclude query parameter and shows fallback badge', async () => {
    const { TestResult } = await import('../pages/TestResult');
    const paper = TEST_PAPERS[0];
    const score = makeScore(paper.id, '2026-04-05T10:00:00Z', { readingModeFallback: true });
    const html = renderToStaticMarkup(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/test/result',
            state: { score, records: [], paperId: paper.id },
          },
        ]}
      >
        <TestResult />
      </MemoryRouter>,
    );
    assert.ok(html.includes(`/test?exclude=${encodeURIComponent(paper.id)}`));
    assert.match(html, /data-testid="reading-fallback-badge"/);
    assert.match(html, /文字模式完成/);
  });
});

describe('P0 REQ-01 & REQ-02: Sound check and fair-test coach lock', () => {
  it('TestSession shows sound check card, fair-test note, and omits CoachBar', async () => {
    const { TestSession } = await import('../pages/TestSession');
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/test']}>
        <TestSession />
      </MemoryRouter>,
    );
    assert.match(html, /data-testid="sound-check-card"/);
    assert.match(html, /data-testid="sound-check-btn"/);
    assert.match(html, /is-highlight/);
    assert.match(html, /data-testid="test-fair-note"/);
    assert.doesNotMatch(html, /class="coach-bar"/);
  });
});

describe('P0 REQ-03: Interference countdown & preference', () => {
  it('returns 15s for kids and 10s for other audiences', () => {
    assert.equal(interferenceTimeLimitSec('kids'), 15);
    assert.equal(interferenceTimeLimitSec('general'), 10);
    assert.equal(interferenceTimeLimitSec('student'), 10);
    assert.equal(interferenceTimeLimitSec('adult'), 10);
  });

  it('persists practice interference timer pref and includes it in backups', () => {
    assert.equal(loadPracticeInterferenceTimerEnabled(), true);
    savePracticeInterferenceTimerEnabled(false);
    assert.equal(loadPracticeInterferenceTimerEnabled(), false);
    const backup = exportTrainingBackup();
    assert.equal(backup.data[PRACTICE_INTERFERENCE_TIMER_KEY], '0');
  });

  it('InterferenceCard renders timer only when timeLimitSec > 0', async () => {
    const { InterferenceCard } = await import('../components/InterferenceCard');
    const timed = renderToStaticMarkup(
      <InterferenceCard
        prompt="请心算：4 + 7 = ?"
        task={{ prompt: '请心算：4 + 7 = ?', answer: 11 }}
        value=""
        onChange={() => {}}
        onSubmit={() => {}}
        timeLimitSec={10}
      />,
    );
    assert.match(timed, /data-testid="intf-timer"/);
    assert.match(timed, /剩余 10s/);

    const untimed = renderToStaticMarkup(
      <InterferenceCard
        prompt="请心算：4 + 7 = ?"
        task={{ prompt: '请心算：4 + 7 = ?', answer: 11 }}
        value=""
        onChange={() => {}}
        onSubmit={() => {}}
      />,
    );
    assert.doesNotMatch(untimed, /data-testid="intf-timer"/);
  });

  it('Settings page renders interference timer switch', async () => {
    const { Settings } = await import('../pages/Settings');
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/settings']}>
        <Settings />
      </MemoryRouter>,
    );
    assert.match(html, /data-testid="settings-interference-timer"/);
    assert.match(html, /data-testid="interference-timer-toggle"/);
    assert.match(html, /已开启/);
  });
});

describe('P0 REQ-05: Daily training fresh retry rounds', () => {
  it('draws 3 fresh resolvable papers avoiding just-finished rounds and increments retryCount', () => {
    const first = buildDailyPlan('2026-04-06', 75, 'kids');
    const firstIds = new Set(first.rounds.map((r) => r.paperId));
    const retried = resetDailyPlanForRetry(first, []);

    assert.equal(retried.retryCount, 1);
    assert.equal(retried.completed, false);
    assert.equal(retried.rounds.length, 3);
    assert.equal(retried.rounds.every((r) => !r.done), true);
    for (const r of retried.rounds) {
      assert.equal(firstIds.has(r.paperId), false, `expected fresh paper, got repeated ${r.paperId}`);
      assert.ok(getPaperById(r.paperId), `expected getPaperById to resolve ${r.paperId}`);
    }
    assert.equal(retried.rounds.some((r) => r.withInterference), true);
  });

  it('renders retry pill on DailyTraining when retryCount > 0', async () => {
    const { DailyTraining } = await import('../pages/DailyTraining');
    const plan = buildDailyPlan('2099-01-01', 75, 'general');
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    saveDailyPlan({ ...plan, date: today, retryCount: 1 });
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/daily']}>
        <DailyTraining />
      </MemoryRouter>,
    );
    assert.match(html, /data-testid="daily-retry-pill"/);
    assert.match(html, /今日第 2 组加练/);
  });
});

describe('P0 REQ-06 & REQ-07: Audio resilience, timed reading & wave icon', () => {
  it('readingDurationSec scales with text length with an 8s minimum', () => {
    assert.equal(readingDurationSec('短句'), 8);
    assert.equal(readingDurationSec('长'.repeat(90)), 20);
  });

  it('TTS waits for voiceschanged before speaking when voices start empty', async () => {
    let spoken = false;
    let voiceHandler: (() => void) | null = null;
    let voices: Array<{ lang: string; name: string }> = [];

    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(t: string) {
        this.text = t;
      }
    }
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: FakeUtterance,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {
        speechSynthesis: {
          cancel() {},
          getVoices: () => voices,
          addEventListener: (_ev: string, fn: () => void) => {
            voiceHandler = fn;
          },
          removeEventListener: () => {
            voiceHandler = null;
          },
          speak: (u: FakeUtterance) => {
            spoken = true;
            assert.equal((u.voice as { lang: string } | null)?.lang, 'zh-CN');
            u.onstart?.();
            u.onend?.();
          },
        },
      },
      configurable: true,
      writable: true,
    });

    const done = new Promise<void>((resolve) => {
      speak('测试朗读', {
        voiceWaitMs: 300,
        onEnd: () => resolve(),
      });
    });

    assert.equal(spoken, false);
    voices = [{ lang: 'zh-CN', name: 'Tingting' }];
    voiceHandler?.();
    await done;
    assert.equal(spoken, true);
  });

  it('playPassage triggers onFallbackRequired instead of auto-advancing when TTS unavailable', async () => {
    Object.defineProperty(globalThis, 'window', {
      value: { speechSynthesis: undefined },
      configurable: true,
      writable: true,
    });

    let fallbackCalled = false;
    let endCalled = false;
    playPassage({
      text: '测试材料',
      onFallbackRequired: () => {
        fallbackCalled = true;
      },
      onEnd: () => {
        endCalled = true;
      },
    });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(fallbackCalled, true);
    assert.equal(endCalled, false);
  });

  it('PlayCard renders wave icon while playing, fallback panel on audio failure, and timed reading card', async () => {
    const { PlayCard } = await import('../components/v2/V2');
    const playingHtml = renderToStaticMarkup(
      <PlayCard phase="playing" playedOnce={false} playStatus="playing" onPlay={() => {}} img1x="a.webp" img2x="b.webp" />,
    );
    assert.match(playingHtml, /data-testid="play-wave-icon"/);
    assert.match(playingHtml, /正在播报，请专注聆听/);

    const fallbackHtml = renderToStaticMarkup(
      <PlayCard
        phase="playing"
        playedOnce={false}
        audioFailed
        onPlay={() => {}}
        onRetryAudio={() => {}}
        onStartReading={() => {}}
        img1x="a.webp"
        img2x="b.webp"
      />,
    );
    assert.match(fallbackHtml, /data-testid="audio-fallback-panel"/);
    assert.match(fallbackHtml, /重试朗读/);
    assert.match(fallbackHtml, /改用限时默读/);

    const readingHtml = renderToStaticMarkup(
      <PlayCard
        phase="playing"
        playedOnce={false}
        readingFallback
        readingPassage="周六上午九点，小李在图书馆门口见面。"
        readingRemainingSec={14}
        readingTotalSec={18}
        onFinishReading={() => {}}
        onPlay={() => {}}
        img1x="a.webp"
        img2x="b.webp"
      />,
    );
    assert.match(readingHtml, /data-testid="timed-reading-card"/);
    assert.match(readingHtml, /剩余 14s/);
    assert.match(readingHtml, /周六上午九点/);
  });
});
