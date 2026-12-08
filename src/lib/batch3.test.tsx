import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { getPaperById } from '../data/papers';
import { findQuestion } from './wrongBook';
import {
  generateVariantPaper,
  isVariantPaperId,
  parseVariantPaperId,
} from './variantPaper';
import { gradeAnswers, summarizePractice } from './scoring';

(globalThis as unknown as { React: typeof React }).React = React;
const { PracticeSession } = await import('../pages/PracticeSession');
const { PracticeEnd } = await import('../pages/PracticeEnd');
const { Settings } = await import('../pages/Settings');
const { OfflineIndicator } = await import('../components/OfflineIndicator');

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

describe('Batch 3 — 1. Dynamic variant listening paper generator', () => {
  it('generates well-formed, deterministic papers for easy, medium, and hard levels', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const p1 = generateVariantPaper(level, 246801);
      const p2 = generateVariantPaper(level, 246801);
      assert.deepEqual(p1, p2, 'same seed produces identical paper');
      assert.equal(isVariantPaperId(p1.id), true);
      assert.equal(p1.level, level);
      assert.equal(p1.audioUrl, undefined);
      assert.equal(p1.questions.length, 5);
      assert.deepEqual([...p1.questions.map((q) => q.category)].sort(), [...ALL_CATEGORIES].sort());
      for (const q of p1.questions) {
        assert.equal(q.choices?.length, 4);
        assert.equal(new Set(q.choices).size, 4);
        assert.ok(q.choices!.includes(q.answer), `${q.id} answer included`);
      }
      if (level === 'easy') {
        assert.equal(p1.withInterference, false);
        assert.equal(p1.interference, undefined);
      } else {
        assert.equal(p1.withInterference, true);
        assert.ok(p1.interference);
      }
    }

    const diffA = generateVariantPaper('medium', 100001);
    const diffB = generateVariantPaper('medium', 100002);
    assert.notEqual(diffA.passage, diffB.passage);
  });

  it('resolves variant paper & question IDs via getPaperById and WrongBook findQuestion', () => {
    const p = generateVariantPaper('hard', 333777);
    assert.deepEqual(parseVariantPaperId(p.id), p);
    assert.deepEqual(getPaperById(p.id), p);
    const resolved = findQuestion(p.questions[2].id);
    assert.ok(resolved);
    assert.equal(resolved.paper.id, p.id);
    assert.equal(resolved.question.answer, p.questions[2].answer);
  });

  it('PracticeSession and PracticeEnd support variant mode end-to-end', () => {
    installStorage();
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/practice?level=medium&mode=variant&seed=555111'] },
        createElement(PracticeSession),
      ),
    );
    assert.match(html, /动态变式题/);
    assert.match(html, /随机变式 ·/);
    assert.match(html, /data-testid="variant-trigger"[^>]*>换一道随机变式题/);

    const paper = generateVariantPaper('medium', 555111);
    const answers = Object.fromEntries(paper.questions.map((q) => [q.id, q.answer]));
    const records = gradeAnswers(paper, answers);
    const summary = summarizePractice(records);
    const endHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [{ pathname: '/practice/end', state: { summary, paperId: paper.id, records } }] },
        createElement(PracticeEnd),
      ),
    );
    assert.match(endHtml, /再练一道随机变式/);
    assert.match(endHtml, /mode=variant/);
    assert.match(endHtml, /核对听力原文/);
  });
});

describe('Batch 3 — 2. PWA offline caching, icons, and install UI', () => {
  it('provides required PNG & SVG PWA icon assets and compliant index.html tags', () => {
    for (const file of ['icon.svg', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'apple-touch-icon.png']) {
      const full = new URL(`../../public/${file}`, import.meta.url);
      assert.ok(fs.existsSync(full), `public/${file} must exist`);
      assert.ok(fs.statSync(full).size > 200, `public/${file} must be non-empty`);
    }
    const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    assert.match(html, /apple-touch-icon\.png/);
    assert.match(html, /apple-mobile-web-app-capable/);
    assert.match(html, /name="theme-color" content="#E8751A"/);
  });

  it('Settings page renders PWA offline & install section and OfflineIndicator respects connectivity', () => {
    installStorage();
    const settingsHtml = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Settings)));
    assert.match(settingsHtml, /data-testid="settings-pwa"/);
    assert.match(settingsHtml, /离线使用与安装/);

    const origNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: false },
    });
    try {
      const offlineHtml = renderToStaticMarkup(createElement(OfflineIndicator));
      assert.match(offlineHtml, /data-testid="offline-indicator"/);
      assert.match(offlineHtml, /离线模式/);
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: origNav,
      });
    }
  });
});
