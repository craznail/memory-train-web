import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  ALL_AUDIENCE_PAPERS,
  ADULT_PAPERS,
  KIDS_PAPERS,
  STUDENT_PAPERS,
} from '../data/audiencePapers';
import {
  ALL_PAPERS,
  PAPERS,
  getPaperById,
  papersByLevelForAudience,
  papersForAudience,
  testPapersForAudience,
} from '../data/papers';
import {
  AUDIENCE_PACKS,
  AUDIENCE_PACK_KEY,
  DEFAULT_AUDIENCE_PACK,
  loadAudiencePack,
  saveAudiencePack,
} from './audiencePrefs';
import { isBackupKey } from './backup';
import { buildDailyPlan, loadOrCreateDailyPlan } from './dailyTraining';
import { generateVariantPaper, parseVariantPaperId } from './variantPaper';
import { findQuestion } from './wrongBook';

(globalThis as unknown as { React: typeof React }).React = React;
const { Settings } = await import('../pages/Settings');
const { PracticeSession } = await import('../pages/PracticeSession');
const { TestSession } = await import('../pages/TestSession');

const ALL_CATEGORIES = ['人物', '地点', '数字', '时间', '任务'];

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

describe('Audience packs — data integrity and age-appropriateness', () => {
  it('keeps default general bank untouched while providing 9 well-formed papers per specialized audience', () => {
    assert.equal(PAPERS.length, 18);
    assert.equal(KIDS_PAPERS.length, 9);
    assert.equal(STUDENT_PAPERS.length, 9);
    assert.equal(ADULT_PAPERS.length, 9);
    assert.equal(ALL_AUDIENCE_PAPERS.length, 27);
    assert.equal(ALL_PAPERS.length, 45);

    const seenPaperIds = new Set<string>();
    const seenQIds = new Set<string>();
    for (const p of ALL_PAPERS) {
      assert.ok(!seenPaperIds.has(p.id), `duplicate paper id: ${p.id}`);
      seenPaperIds.add(p.id);
      assert.equal(p.questions.length, 5, `${p.id} must have 5 questions`);
      assert.deepEqual(
        [...p.questions.map((q) => q.category)].sort(),
        [...ALL_CATEGORIES].sort(),
        `${p.id} must cover all 5 categories`,
      );
      if (p.level === 'easy') {
        assert.equal(p.withInterference, false, `${p.id} easy should not have interference`);
        assert.equal(p.interference, undefined);
      } else {
        assert.equal(p.withInterference, true, `${p.id} ${p.level} should have interference`);
        assert.ok(p.interference, `${p.id} must define interference`);
      }
      for (const q of p.questions) {
        assert.ok(!seenQIds.has(q.id), `duplicate question id: ${q.id}`);
        seenQIds.add(q.id);
        assert.equal(q.choices?.length, 4, `${q.id} must have 4 choices`);
        assert.equal(new Set(q.choices).size, 4, `${q.id} choices must be distinct`);
        assert.ok(q.choices!.includes(q.answer), `${q.id} answer must be in choices`);
      }
    }

    for (const pack of ['kids', 'student', 'adult'] as const) {
      assert.equal(papersForAudience(pack).length, 9);
      assert.equal(papersByLevelForAudience('easy', pack).length, 3);
      assert.equal(papersByLevelForAudience('medium', pack).length, 3);
      assert.equal(papersByLevelForAudience('hard', pack).length, 3);
      assert.equal(testPapersForAudience(pack).length, 3);
    }
  });

  it('enforces age-appropriate vocabulary boundaries between kids and adult packs', () => {
    const kidsText = KIDS_PAPERS.map((p) => `${p.title} ${p.passage} ${p.questions.map((q) => q.prompt + q.answer).join(' ')}`).join(' ');
    for (const forbidden of ['合同', '预算', '压测', '发票', '法务']) {
      assert.ok(!kidsText.includes(forbidden), `kids bank should not contain "${forbidden}"`);
    }

    const adultText = ADULT_PAPERS.map((p) => `${p.title} ${p.passage} ${p.questions.map((q) => q.prompt + q.answer).join(' ')}`).join(' ');
    for (const childish of ['小兔子', '滑滑梯', '长颈鹿', '小熊']) {
      assert.ok(!adultText.includes(childish), `adult bank should not contain "${childish}"`);
    }
  });
});

describe('Audience preferences, backup, variants, and daily training', () => {
  it('persists audience pack preference and includes key in backup allow-list', () => {
    installStorage();
    assert.equal(loadAudiencePack(), DEFAULT_AUDIENCE_PACK);
    saveAudiencePack('kids');
    assert.equal(loadAudiencePack(), 'kids');
    installStorage({ [AUDIENCE_PACK_KEY]: 'invalid-value' });
    assert.equal(loadAudiencePack(), 'general');
    assert.equal(isBackupKey(AUDIENCE_PACK_KEY), true);
  });

  it('generates audience-specific dynamic variant papers resolvable by paper and WrongBook lookups', () => {
    for (const pack of ['kids', 'student', 'adult'] as const) {
      for (const level of ['easy', 'medium', 'hard'] as const) {
        const p1 = generateVariantPaper(level, 424242, pack);
        const p2 = generateVariantPaper(level, 424242, pack);
        assert.deepEqual(p1, p2);
        assert.match(p1.id, new RegExp(`^variant-${pack}-${level}-424242$`));
        assert.deepEqual(parseVariantPaperId(p1.id), p1);
        assert.deepEqual(getPaperById(p1.id), p1);
        const q = p1.questions[0];
        const found = findQuestion(q.id);
        assert.ok(found, `WrongBook should resolve ${q.id}`);
        assert.equal(found.paper.id, p1.id);
        assert.equal(found.question.answer, q.answer);
      }
    }

    const kidsVar = generateVariantPaper('medium', 777888, 'kids');
    const adultVar = generateVariantPaper('medium', 777888, 'adult');
    assert.notEqual(kidsVar.passage, adultVar.passage);
  });

  it('adapts DailyTraining plan to selected audience and rebuilds unstarted plan on switch', () => {
    installStorage({ [AUDIENCE_PACK_KEY]: 'kids' });
    const kidsPlan = loadOrCreateDailyPlan();
    assert.equal(kidsPlan.audience, 'kids');
    const kidsIds = new Set(KIDS_PAPERS.map((p) => p.id));
    assert.ok(kidsPlan.rounds.every((r) => kidsIds.has(r.paperId)));

    saveAudiencePack('adult');
    const adultPlan = loadOrCreateDailyPlan();
    assert.equal(adultPlan.audience, 'adult');
    const adultIds = new Set(ADULT_PAPERS.map((p) => p.id));
    assert.ok(adultPlan.rounds.every((r) => adultIds.has(r.paperId)));

    const studentPlan = buildDailyPlan('2026-06-15', null, 'student');
    const studentIds = new Set(STUDENT_PAPERS.map((p) => p.id));
    assert.ok(studentPlan.rounds.every((r) => studentIds.has(r.paperId)));
  });

  it('renders audience controls in Settings and applies selected pack in PracticeSession and TestSession', () => {
    installStorage();
    const settingsHtml = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Settings)));
    assert.match(settingsHtml, /data-testid="settings-audience"/);
    for (const pack of AUDIENCE_PACKS) {
      assert.match(settingsHtml, new RegExp(`data-testid="audience-opt-${pack.id}"`));
    }

    installStorage({ [AUDIENCE_PACK_KEY]: 'kids' });
    const kidsPracticeHtml = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ['/practice?level=easy'] }, createElement(PracticeSession)),
    );
    assert.match(kidsPracticeHtml, /幼小启蒙/);
    assert.match(kidsPracticeHtml, /喂小兔子/);

    installStorage({ [AUDIENCE_PACK_KEY]: 'adult' });
    const adultPracticeHtml = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ['/practice?level=medium'] }, createElement(PracticeSession)),
    );
    assert.match(adultPracticeHtml, /职场生活/);
    assert.match(adultPracticeHtml, /季度预算评审/);

    const adultTestHtml = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ['/test'] }, createElement(TestSession)),
    );
    assert.match(adultTestHtml, /职场生活/);
    assert.match(adultTestHtml, /第 1 套 · 季度预算评审/);
    assert.equal((adultTestHtml.match(/role="radio"/g) ?? []).length, 3);
  });
});
