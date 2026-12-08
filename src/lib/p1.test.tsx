import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { testPapersForAudience, PAPERS } from '../data/papers';
import { saveAudiencePack, AUDIENCE_PACK_KEY, type AudiencePack } from './audiencePrefs';
import {
  IMAGERY_ROUNDS,
  scoreImageryText,
  shuffledRoundOptions,
} from '../data/imageryGym';
import {
  CODE_TABLE_0_9,
  CODE_TABLE_ADVANCED_PREVIEW,
  generateDigitStringDrill,
} from '../data/codeTable';
import {
  CODE_TABLE_HINTS_KEY,
  applyCodeTableHints,
  loadCodeTableHints,
  resetCodeTableHints,
  saveCodeTableHints,
} from './codeTablePrefs';
import { isBackupKey } from './backup';
import { ASSOC_DEMOS, assocDemoFromWrongBook } from '../data/associationStudio';
import {
  palacePointsFromPaper,
  palacePointsFromWrongBook,
} from '../data/palaceStudio';
import { savePalaceRoute, loadPalaceRoute } from './palaceRoute';
import { imageUrlForPeg } from './confirmedScenes';
import {
  applyAnswer,
  clearWrongBook,
  feedbackCopy,
  loadResolvedWrongBook,
  loadWrongItems,
  recordQuestionResult,
  wrongBookHintForEvent,
} from './wrongBook';
import {
  clearRecords,
  dayView,
  emptyDay,
  isCheckedIn,
  loadRecords,
  recordStudioDone,
  withStudio,
} from './records';

(globalThis as unknown as { React: typeof React }).React = React;

import { pickTeachPapers } from './teachPapers';
const { TeachSession } = await import('../pages/TeachSession');
const { PracticeEnd } = await import('../pages/PracticeEnd');
const { Records } = await import('../pages/Records');
const { ImageryStudio } = await import('../pages/studio/ImageryStudio');
const { EncodingStudio } = await import('../pages/studio/EncodingStudio');
const { AssociationStudio } = await import('../pages/studio/AssociationStudio');

function mockStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => {
      map.delete(k);
    },
    setItem: (k, v) => {
      map.set(k, String(v));
    },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage(),
    configurable: true,
    writable: true,
  });
});

describe('REQ-08 & REQ-09: TeachSession audience & parallel papers', () => {
  it('picks two distinct same-difficulty papers within every audience pack', () => {
    const packs: AudiencePack[] = ['general', 'kids', 'student', 'adult'];
    for (const pack of packs) {
      const poolIds = new Set(testPapersForAudience(pack).map((p) => p.id));
      for (const methodId of ['chunking', 'association', 'palace']) {
        const { blindPaper, replayPaper } = pickTeachPapers(methodId, pack);
        assert.ok(poolIds.has(blindPaper.id), `${pack}/${methodId} blindPaper must belong to pack`);
        assert.ok(poolIds.has(replayPaper.id), `${pack}/${methodId} replayPaper must belong to pack`);
        assert.notEqual(
          blindPaper.id,
          replayPaper.id,
          `${pack}/${methodId} must use two distinct parallel papers`,
        );
        assert.equal(blindPaper.level, 'medium');
        assert.equal(replayPaper.level, 'medium');
      }
    }
  });

  it('renders active audience badge and audience paper title on Step 1', () => {
    saveAudiencePack('kids');
    assert.equal(localStorage.getItem(AUDIENCE_PACK_KEY), 'kids');
    const expected = pickTeachPapers('chunking', 'kids');
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/teach/chunking']}>
        <Routes>
          <Route path="/teach/:methodId" element={<TeachSession />} />
        </Routes>
      </MemoryRouter>,
    );
    assert.ok(html.includes('幼小启蒙'));
    assert.ok(html.includes(expected.blindPaper.title));
  });
});

describe('REQ-10: Palace route sync by site.id', () => {
  it('keeps stable site.id after rename so placements match across Steps 3 and 4', () => {
    const custom = [
      { id: 'door', name: '玄关鞋柜' },
      { id: 'sofa', name: '懒人沙发' },
      { id: 'table', name: '书桌' },
      { id: 'fridge', name: '双开门冰箱' },
      { id: 'balcony', name: '晒太阳阳台' },
    ];
    savePalaceRoute(custom);
    const loaded = loadPalaceRoute();
    assert.equal(loaded[0].id, 'door');
    assert.equal(loaded[0].name, '玄关鞋柜');
    const url = imageUrlForPeg(
      { door: 's1' },
      loaded[0].id,
      [{ id: 's1', url: 'https://example.com/1.png', sentence: 'test', confirmedAt: 1, permanent: true }],
    );
    assert.equal(url, 'https://example.com/1.png');
  });
});

describe('REQ-11: Studios check-in integration & content depth', () => {
  it('withStudio and recordStudioDone mark day checked-in and render tag in Records', () => {
    const d0 = emptyDay();
    assert.equal(isCheckedIn(d0), false);

    const s1 = withStudio({ v: 1, since: '2026-12-07', days: {} }, '2026-12-07');
    assert.equal(isCheckedIn(s1.days['2026-12-07']), true);
    assert.equal(dayView(s1, '2026-12-07', '2026-12-07').studios, 1);

    clearRecords();
    recordStudioDone();
    recordStudioDone();
    const loaded = loadRecords();
    const todayKey = Object.keys(loaded.days)[0];
    assert.equal(loaded.days[todayKey].studios, 2);

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Records />
      </MemoryRouter>,
    );
    assert.ok(html.includes('练习台 2 局'));
    assert.ok(html.includes('或完成 1 局练习台'));
  });

  it('ImageryStudio has 15 pairs, shuffles options, and checks pair words', () => {
    assert.equal(IMAGERY_ROUNDS.length, 15);
    // Deterministic seeded shuffle produces bestIndex !== 0 at least once
    let nonZeroSeen = false;
    const seeds = [0.05, 0.25, 0.55, 0.85];
    for (const s of seeds) {
      const res = shuffledRoundOptions(IMAGERY_ROUNDS[0], () => s);
      assert.equal(res.options.length, 3);
      if (res.bestIndex !== 0) nonZeroSeen = true;
    }
    assert.ok(nonZeroSeen, 'shuffledRoundOptions should vary best option position');

    const missingPair = scoreImageryText('一只巨大的企鹅跳起来喷出火焰', {
      left: '图书馆',
      right: '闹钟',
    });
    assert.equal(missingPair.hasPairWords, false);
    assert.equal(missingPair.pass, false);
    assert.ok(missingPair.tip.includes('图书馆'));

    const good = scoreImageryText('巨大的闹钟长出两条腿冲破图书馆大门', {
      left: '图书馆',
      right: '闹钟',
    });
    assert.equal(good.hasPairWords, true);
    assert.equal(good.exaggerated, true);
    assert.equal(good.pass, true);

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ImageryStudio />
      </MemoryRouter>,
    );
    assert.ok(html.includes('15 组生活词对'));
  });

  it('EncodingStudio supports listenDigits, custom hints persistence, backup key, and 00-99 preview', () => {
    assert.equal(CODE_TABLE_ADVANCED_PREVIEW.length, 10);
    const drill = generateDigitStringDrill(5, () => 0.42);
    assert.equal(drill.digits.length, 5);
    assert.equal(drill.chain.length, 5);
    assert.ok(drill.spokenText.includes(drill.scenario));

    assert.ok(isBackupKey(CODE_TABLE_HINTS_KEY));
    saveCodeTableHints({ '1': '像一支火箭', '99': 'invalid' });
    const hints = loadCodeTableHints();
    assert.equal(hints['1'], '像一支火箭');
    assert.equal(hints['99'], undefined);
    const merged = applyCodeTableHints(CODE_TABLE_0_9, hints);
    assert.equal(merged[1].hint, '像一支火箭');
    resetCodeTableHints();
    assert.deepEqual(loadCodeTableHints(), {});

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <EncodingStudio />
      </MemoryRouter>,
    );
    assert.ok(html.includes('听数字串'));
  });

  it('AssociationStudio has 6 themes and supports wrong-book point import', () => {
    assert.equal(ASSOC_DEMOS.length, 6);
    assert.equal(assocDemoFromWrongBook([]), null);

    clearWrongBook();
    recordQuestionResult(PAPERS[0], PAPERS[0].questions[0], false, 'practice', new Date('2026-12-06T10:00:00'));
    const entries = loadResolvedWrongBook();
    const wbDemo = assocDemoFromWrongBook(entries);
    assert.ok(wbDemo);
    assert.equal(wbDemo.points.length, 1);
    assert.ok(wbDemo.points[0].includes(PAPERS[0].questions[0].answer));

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AssociationStudio />
      </MemoryRouter>,
    );
    assert.ok(html.includes('换一组要点（1/6）'));
    assert.ok(html.includes('从我的错题导入'));
  });

  it('PalaceStudio builds point pools from papers and wrong book', () => {
    const paperPts = palacePointsFromPaper(PAPERS[0]);
    assert.equal(paperPts.length, PAPERS[0].chunks.length);
    assert.equal(paperPts[0].label, PAPERS[0].chunks[0].label);

    clearWrongBook();
    recordQuestionResult(PAPERS[0], PAPERS[0].questions[1], false, 'practice', new Date('2026-12-06T10:00:00'));
    const wbPts = palacePointsFromWrongBook(loadResolvedWrongBook());
    assert.equal(wbPts.length, 1);
    assert.equal(wbPts[0].text, PAPERS[0].questions[1].answer);
  });
});

describe('REQ-12: Replay count tracking & strict wrong-book rules', () => {
  it('replayed correct answer returns replayed-correct without advancing or resetting streak', () => {
    const prev = {
      questionId: 'a-q1',
      paperId: 'paper-a',
      category: '时间' as const,
      source: 'practice' as const,
      streak: 1,
      lastCorrectDay: '2026-12-05',
      lastWrongAt: 1000,
    };
    const out = applyAnswer(prev, {
      questionId: 'a-q1',
      paperId: 'paper-a',
      category: '时间',
      source: 'practice',
      correct: true,
      replayed: true,
      day: '2026-12-07',
      at: 2000,
    });
    assert.equal(out.event, 'replayed-correct');
    assert.deepEqual(out.item, prev);

    // Storage round-trip: replayed correct does NOT master or mutate item
    clearWrongBook();
    const paper = PAPERS[0];
    const q = paper.questions[0];
    recordQuestionResult(paper, q, false, 'practice', new Date('2026-12-05T10:00:00'));
    const r1 = recordQuestionResult(paper, q, true, 'practice', new Date('2026-12-06T10:00:00'), {
      replayed: true,
    });
    assert.equal(r1.event, 'replayed-correct');
    assert.equal(loadWrongItems()[0].streak, 0);

    // First-listen correct advances normally
    const r2 = recordQuestionResult(paper, q, true, 'practice', new Date('2026-12-06T11:00:00'), {
      replayed: false,
    });
    assert.equal(r2.event, 'counted');
    assert.equal(loadWrongItems()[0].streak, 1);

    assert.ok(wrongBookHintForEvent('replayed-correct')?.includes('重听后答对了'));
    assert.equal(feedbackCopy('replayed-correct', true, '上午九点').title, '重听后答对了！');
  });

  it('PracticeEnd renders replay count note only when replayCount > 0', () => {
    const baseState = {
      summary: { total: 5, correct: 4, wrong: 1, missed: 0 },
      paperId: PAPERS[0].id,
      records: [],
    };
    const withReplay = renderToStaticMarkup(
      <MemoryRouter initialEntries={[{ pathname: '/practice/end', state: { ...baseState, replayCount: 2 } }]}>
        <PracticeEnd />
      </MemoryRouter>,
    );
    assert.ok(withReplay.includes('本轮共重听 2 次'));

    const withoutReplay = renderToStaticMarkup(
      <MemoryRouter initialEntries={[{ pathname: '/practice/end', state: { ...baseState, replayCount: 0 } }]}>
        <PracticeEnd />
      </MemoryRouter>,
    );
    assert.ok(!withoutReplay.includes('本轮共重听'));
  });
});
