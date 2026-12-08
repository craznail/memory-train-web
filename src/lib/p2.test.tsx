import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { generateVariantPaper, parseVariantPaperId } from './variantPaper';
import { isAnswerCorrect, normalizeAnswer } from './scoring';
import { loadActiveRecallEnabled, saveActiveRecallEnabled } from './recallPrefs';
import { loadFontScale, saveFontScale } from './fontScalePrefs';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  exportTrainingBackupWithImages,
  importTrainingBackupWithImages,
  isBackupKey,
  parseBackupJson,
  type BackupStorage,
} from './backup';
import {
  blobToDataUrl,
  dataUrlToBlob,
  getSceneImageCacheStats,
  memorySceneStore,
} from './sceneImageCache';
import { mapSessionShortcutKey } from '../hooks/useSessionShortcuts';
import { QuestionCard } from '../components/QuestionCard';
import { Settings } from '../pages/Settings';
import { Home } from '../pages/Home';
import type { Question } from '../types';

(globalThis as unknown as { React: typeof React }).React = React;

function createMemStorage(initial: Record<string, string> = {}): BackupStorage & {
  map: Map<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key(i: number) {
      return [...map.keys()][i] ?? null;
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
  };
}

describe('REQ-13: dynamic variant paper narrative templates & correction distractors', () => {
  it('generates at least 4 distinct structural narrative styles for medium and hard levels', () => {
    const mediumStyles = new Set<string>();
    const hardStyles = new Set<string>();
    let foundCancelledTimeDistractor = false;
    let foundCancelledPlaceDistractor = false;

    for (let seed = 100001; seed < 100040; seed++) {
      const m = generateVariantPaper('medium', seed, 'general');
      assert.deepEqual(parseVariantPaperId(m.id), m);
      if (m.passage.includes('原本定在')) {
        mediumStyles.add('correction-time');
        const match = m.passage.match(/原本定在([^的]+)的安排/);
        assert.ok(match, 'extracts cancelled time');
        assert.ok(m.questions[0].choices?.includes(match[1]), 'cancelled time included as distractor');
        foundCancelledTimeDistractor = true;
      } else if (m.passage.includes('原本约在')) {
        mediumStyles.add('correction-place');
        const match = m.passage.match(/原本约在([^碰]+)碰头/);
        assert.ok(match, 'extracts cancelled place');
        assert.ok(m.questions[2].choices?.includes(match[1]), 'cancelled place included as distractor');
        foundCancelledPlaceDistractor = true;
      } else if (m.passage.startsWith('刚才')) {
        mediumStyles.add('dialogue');
      } else if (m.passage.includes('计划一起')) {
        mediumStyles.add('inverted');
      } else {
        mediumStyles.add('chronological');
      }

      const h = generateVariantPaper('hard', seed, 'general');
      assert.deepEqual(parseVariantPaperId(h.id), h);
      if (h.passage.startsWith('通知大家一下')) hardStyles.add('hard-chronological');
      else if (h.passage.startsWith('这次')) hardStyles.add('hard-inverted-time');
      else if (h.passage.startsWith('临时提醒场地变动')) hardStyles.add('hard-place');
      else if (h.passage.startsWith('刚才')) hardStyles.add('hard-dialogue-both');
    }

    assert.ok(mediumStyles.size >= 4, `expected >= 4 medium styles, got ${[...mediumStyles].join(',')}`);
    assert.equal(hardStyles.size, 4, `expected 4 hard styles, got ${[...hardStyles].join(',')}`);
    assert.equal(foundCancelledTimeDistractor, true);
    assert.equal(foundCancelledPlaceDistractor, true);
  });
});

describe('REQ-14: hardened isAnswerCorrect & Active Recall mode', () => {
  it('supports Chinese/Arabic numeral and time equivalence while rejecting single-character guesses', () => {
    assert.equal(normalizeAnswer('9:00'), '9点');
    assert.equal(normalizeAnswer('上午九点'), '上午9点');
    assert.equal(normalizeAnswer('八点半'), '8点30分');
    assert.equal(normalizeAnswer('8:30'), '8点30分');

    assert.equal(isAnswerCorrect('3盒', '三盒'), true);
    assert.equal(isAnswerCorrect('2箱', '两箱'), true);
    assert.equal(isAnswerCorrect('12份', '十二份'), true);
    assert.equal(isAnswerCorrect('上午9:00', '上午九点'), true);
    assert.equal(isAnswerCorrect('9:00', '九点'), true);
    assert.equal(isAnswerCorrect('周三早上8:30', '周三早上八点半'), true);
    assert.equal(isAnswerCorrect('市图书馆', '市图书馆东门'), true); // 4/6 = 66.7% >= 60%

    // Single-character or tiny partial guesses must fail
    assert.equal(isAnswerCorrect('点', '上午九点'), false);
    assert.equal(isAnswerCorrect('小', '小林'), false);
    assert.equal(isAnswerCorrect('图', '市图书馆东门'), false);
    assert.equal(isAnswerCorrect('书馆', '市图书馆东门'), false); // 2/6 = 33% < 60%
    // Pasting a huge paragraph to cheat must fail
    assert.equal(
      isAnswerCorrect(
        '通知大家一下周六上午九点由林琳带队在市图书馆东门集合整理活动签到表带三盒彩笔',
        '林琳',
      ),
      false,
    );
  });

  it('persists active recall preference and renders collapsed options when activeRecall is ON', () => {
    const store = createMemStorage();
    assert.equal(loadActiveRecallEnabled(store), false);
    saveActiveRecallEnabled(true, store);
    assert.equal(loadActiveRecallEnabled(store), true);
    assert.equal(isBackupKey('mt-active-recall'), true);

    const q: Question = {
      id: 'q1',
      prompt: '约定的地点在哪里？',
      answer: '市图书馆东门',
      choices: ['市图书馆东门', '社区活动中心', '滨江体育公园', '科技馆一楼大厅'],
      category: '地点',
    };

    const htmlOff = renderToStaticMarkup(
      createElement(QuestionCard, {
        question: q,
        index: 0,
        total: 5,
        value: '',
        onChange: () => {},
        onNext: () => {},
        activeRecall: false,
      }),
    );
    assert.ok(htmlOff.includes('市图书馆东门'), 'choices visible when activeRecall is OFF');
    assert.ok(!htmlOff.includes('active-recall-box'));

    const htmlOn = renderToStaticMarkup(
      createElement(QuestionCard, {
        question: q,
        index: 0,
        total: 5,
        value: '',
        onChange: () => {},
        onNext: () => {},
        activeRecall: true,
      }),
    );
    assert.ok(htmlOn.includes('active-recall-box'), 'shows active recall input box');
    assert.ok(htmlOn.includes('我想好了，展开选项核对'));
    assert.ok(htmlOn.includes('直接看答案自评'));
    assert.ok(!htmlOn.includes('滨江体育公园'), 'multiple-choice options stay hidden initially');
  });
});

describe('REQ-15: Offline Backup V2 with lossless palace local images', () => {
  it('round-trips IndexedDB scene images through V2 backup without leaking API keys', async () => {
    const sourceStorage = createMemStorage({
      'mt-confirmed-scenes': JSON.stringify([
        {
          id: 'scene-1',
          sentence: '大象举着苹果',
          url: 'https://expired.example/1.png',
          confirmedAt: '2026-12-08T00:00:00.000Z',
          temporary: true,
        },
      ]),
      'mt-active-recall': 'true',
      'mt-font-scale': 'large',
      'mt-image-gen-prefs': JSON.stringify({ provider: 'openai', apiKey: 'sk-top-secret-999' }),
    });

    const sampleBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x20, 0x30, 0x40]);
    const sourceStore = memorySceneStore({
      'scene-1': new Blob([sampleBytes], { type: 'image/webp' }),
    });

    const stats = await getSceneImageCacheStats(sourceStore);
    assert.equal(stats.count, 1);
    assert.equal(stats.totalBytes, sampleBytes.length);

    const { backup, imageCount } = await exportTrainingBackupWithImages(
      sourceStorage,
      new Date('2026-12-08T00:00:00Z'),
      { includeImages: true, store: sourceStore },
    );

    assert.equal(backup.version, BACKUP_VERSION);
    assert.equal(imageCount, 1);
    assert.ok(backup.sceneImages?.['scene-1']?.startsWith('data:image/webp;base64,'));
    assert.doesNotMatch(JSON.stringify(backup), /sk-top-secret-999/);

    // Parse serialized JSON and verify V2 image count
    const parsed = parseBackupJson(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.imageCount, 1);
    assert.equal(parsed.sourceVersion, 2);

    // Import onto a fresh device with existing API key
    const targetStorage = createMemStorage({
      'mt-image-gen-prefs': JSON.stringify({ apiKey: 'sk-target-device-key' }),
    });
    const targetStore = memorySceneStore();

    const imported = await importTrainingBackupWithImages(parsed.backup, targetStorage, targetStore);
    assert.equal(imported.imageCount, 1);

    // Restored blob matches original bytes verbatim
    const restoredBlob = await targetStore.get('scene-1');
    assert.ok(restoredBlob, 'restored image blob exists in target store');
    assert.deepEqual(new Uint8Array(await restoredBlob.arrayBuffer()), sampleBytes);

    // Restored scene record marked localCached: true and temporary removed
    const scenes = JSON.parse(targetStorage.getItem('mt-confirmed-scenes') ?? '[]');
    assert.equal(scenes[0].localCached, true);
    assert.equal(scenes[0].temporary, undefined);
    // Preferences restored, API key untouched
    assert.equal(targetStorage.getItem('mt-active-recall'), 'true');
    assert.equal(targetStorage.getItem('mt-font-scale'), 'large');
    assert.equal(targetStorage.getItem('mt-image-gen-prefs'), JSON.stringify({ apiKey: 'sk-target-device-key' }));
  });

  it('remains backward-compatible with V1 backups and rejects malformed sceneImages', async () => {
    const v1Raw = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: '2026-12-01T00:00:00.000Z',
      data: { coachEnabled: 'true' },
    });
    const parsedV1 = parseBackupJson(v1Raw);
    assert.equal(parsedV1.ok, true);
    if (!parsedV1.ok) return;
    assert.equal(parsedV1.sourceVersion, 1);
    assert.equal(parsedV1.imageCount, 0);

    const badImg = parseBackupJson(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: 2,
        exportedAt: '2026-12-08T00:00:00.000Z',
        data: {},
        sceneImages: { s1: 'https://not-a-data-url.example/x.png' },
      }),
    );
    assert.equal(badImg.ok, false);

    // DataURL roundtrip check
    const raw = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' });
    const url = await blobToDataUrl(raw);
    const decoded = dataUrlToBlob(url);
    assert.ok(decoded);
    assert.deepEqual(new Uint8Array(await decoded.arrayBuffer()), new Uint8Array([1, 2, 3, 4]));
  });
});

describe('REQ-16: accessibility, large text, keyboard shortcuts, and Home hierarchy', () => {
  it('removes maximum-scale=1 from index.html viewport meta', () => {
    const html = readFileSync('index.html', 'utf8');
    assert.match(html, /name="viewport"/);
    assert.doesNotMatch(html, /maximum-scale\s*=\s*1/);
  });

  it('persists font scale preference and maps desktop session shortcuts cleanly', () => {
    const store = createMemStorage();
    assert.equal(loadFontScale(store), 'standard');
    saveFontScale('large', store);
    assert.equal(loadFontScale(store), 'large');
    assert.equal(isBackupKey('mt-font-scale'), true);

    assert.deepEqual(mapSessionShortcutKey('1'), { kind: 'choice', index: 0 });
    assert.deepEqual(mapSessionShortcutKey('4'), { kind: 'choice', index: 3 });
    assert.deepEqual(mapSessionShortcutKey('Enter'), { kind: 'confirm' });
    assert.deepEqual(mapSessionShortcutKey(' '), { kind: 'play' });
    assert.equal(mapSessionShortcutKey('a'), null);
  });

  it('renders P2 controls in Settings and differentiated copy on Home', () => {
    const storage = createMemStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    });

    const settingsHtml = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(Settings)),
    );
    assert.match(settingsHtml, /data-testid="settings-active-recall"/);
    assert.match(settingsHtml, /data-testid="settings-accessibility"/);
    assert.match(settingsHtml, /大字（护眼）/);
    assert.match(settingsHtml, /data-testid="backup-image-note"/);

    const homeHtml = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Home)));
    assert.match(homeHtml, /每日 3 轮 · 自适应/);
    assert.match(homeHtml, /自选难度 · 无限变式/);
  });
});
