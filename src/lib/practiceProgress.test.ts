import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  PRACTICED_PAPERS_KEY,
  loadPracticedPaperIds,
  markPaperPracticed,
  pickFirstUnpracticed,
  pickNextPracticePaper,
} from './practiceProgress';
import { splitTranscriptSegments } from './transcript';
import type { Paper } from '../types';

function installStorage() {
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      clear: () => map.clear(),
      key: (i: number) => [...map.keys()][i] ?? null,
      get length() {
        return map.size;
      },
    },
  });
  return map;
}

const makePaper = (id: string): Paper => ({
  id,
  title: id,
  level: 'easy',
  passage: '',
  withInterference: false,
  questions: [],
  chunks: [],
});

describe('practiceProgress tracking', () => {
  let map: Map<string, string>;
  beforeEach(() => {
    map = installStorage();
  });

  it('marks practiced papers uniquely and handles corrupt storage', () => {
    assert.deepEqual(loadPracticedPaperIds(), []);
    markPaperPracticed('paper-e1');
    markPaperPracticed('paper-e2');
    markPaperPracticed('paper-e1');
    assert.deepEqual(loadPracticedPaperIds(), ['paper-e1', 'paper-e2']);

    map.set(PRACTICED_PAPERS_KEY, '{corrupt');
    assert.deepEqual(loadPracticedPaperIds(), []);
  });

  it('pickFirstUnpracticed skips done papers and falls back to first when all done', () => {
    const papers = [makePaper('p1'), makePaper('p2'), makePaper('p3')];
    assert.equal(pickFirstUnpracticed(papers, [])?.id, 'p1');
    assert.equal(pickFirstUnpracticed(papers, ['p1'])?.id, 'p2');
    assert.equal(pickFirstUnpracticed(papers, ['p1', 'p2'])?.id, 'p3');
    assert.equal(pickFirstUnpracticed(papers, ['p1', 'p2', 'p3'])?.id, 'p1');
  });

  it('pickNextPracticePaper prefers unpracticed after current, then wraps sequentially', () => {
    const papers = [makePaper('p1'), makePaper('p2'), makePaper('p3')];
    assert.equal(pickNextPracticePaper(papers, 'p1', ['p1'])?.id, 'p2');
    assert.equal(pickNextPracticePaper(papers, 'p1', ['p1', 'p2'])?.id, 'p3');
    assert.equal(pickNextPracticePaper(papers, 'p3', ['p3'])?.id, 'p1');
    // All practiced → advance sequentially
    assert.equal(pickNextPracticePaper(papers, 'p2', ['p1', 'p2', 'p3'])?.id, 'p3');
    assert.equal(pickNextPracticePaper(papers, 'p3', ['p1', 'p2', 'p3'])?.id, 'p1');
  });
});

describe('splitTranscriptSegments', () => {
  it('highlights multiple keywords longest-first and escapes regex characters', () => {
    const segs = splitTranscriptSegments('周六上午十点半，小李去图书馆借3本书（含1本历史）。', [
      '十点',
      '上午十点半',
      '图书馆',
      '（含1本历史）',
    ]);
    const highlighted = segs.filter((s) => s.highlighted).map((s) => s.text);
    assert.deepEqual(highlighted, ['上午十点半', '图书馆', '（含1本历史）']);
    assert.equal(
      segs.map((s) => s.text).join(''),
      '周六上午十点半，小李去图书馆借3本书（含1本历史）。',
    );
  });

  it('returns plain text segment when highlights are empty', () => {
    assert.deepEqual(splitTranscriptSegments('测试文本', []), [{ text: '测试文本', highlighted: false }]);
  });
});
