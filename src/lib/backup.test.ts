import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupFilename,
  clearTrainingData,
  exportTrainingBackup,
  importTrainingBackup,
  isBackupKey,
  parseBackupJson,
  summarizeTrainingData,
  type BackupStorage,
} from './backup';

function createMemoryStorage(initial: Record<string, string> = {}): BackupStorage & { map: Map<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

function sampleStorage() {
  return createMemoryStorage({
    'memory-train-score-history': JSON.stringify({
      latest: { overall: 82, auditory: 80, antiInterference: 90, weakPoints: [], date: '2026-12-06T09:00:00Z' },
      history: [
        { overall: 82, auditory: 80, antiInterference: 90, weakPoints: [], date: '2026-12-06T09:00:00Z' },
        { overall: 74, auditory: 70, antiInterference: 85, weakPoints: ['时间'], date: '2026-12-05T09:00:00Z' },
      ],
    }),
    'memory-train-records': JSON.stringify({
      v: 1,
      since: '2026-12-01',
      days: {
        '2026-12-05': { sets: 1, answered: 5, correct: 4, tests: 0, review: [], dailyDone: false },
        '2026-12-06': { sets: 0, answered: 0, correct: 0, tests: 1, review: [], dailyDone: false },
        '2026-12-07': { sets: 0, answered: 0, correct: 0, tests: 0, review: ['q1'], dailyDone: false },
      },
    }),
    'memory-train-wrong-book': JSON.stringify({
      v: 1,
      items: [
        { id: 'w1', question: 'Q1', answer: 'A1' },
        { id: 'w2', question: 'Q2', answer: 'A2' },
        { id: 'w3', question: 'Q3', answer: 'A3' },
      ],
    }),
    'mt-confirmed-scenes': JSON.stringify([{ key: 'k1', title: 'Scene 1' }]),
    coachEnabled: 'true',
    'memory-train-daily-2026-12-07': JSON.stringify({ date: '2026-12-07', rounds: [] }),
    // Sensitive / excluded keys
    'mt-image-gen-prefs': JSON.stringify({ provider: 'openai', apiKey: 'sk-secret-12345', baseUrl: 'https://api.example.com', model: 'gpt-image-1' }),
    'mt-image-gen-daily': JSON.stringify({ date: '2026-12-07', count: 3 }),
    'unrelated-key': 'keep-me',
  });
}

describe('backup allow-list & filename', () => {
  it('allows only known training keys and strictly excludes API keys', () => {
    assert.equal(isBackupKey('memory-train-score-history'), true);
    assert.equal(isBackupKey('memory-train-records'), true);
    assert.equal(isBackupKey('memory-train-wrong-book'), true);
    assert.equal(isBackupKey('mt-confirmed-scenes'), true);
    assert.equal(isBackupKey('coachEnabled'), true);
    assert.equal(isBackupKey('memory-train-daily-2026-12-07'), true);

    assert.equal(isBackupKey('mt-image-gen-prefs'), false);
    assert.equal(isBackupKey('mt-image-gen-daily'), false);
    assert.equal(isBackupKey('memory-train-daily-bad'), false);
    assert.equal(isBackupKey('random-key'), false);
  });

  it('formats backup filename with local YYYY-MM-DD', () => {
    assert.equal(backupFilename(new Date(2026, 11, 7, 15, 30)), 'memory-train-backup-2026-12-07.json');
    assert.equal(backupFilename(new Date(2026, 0, 3, 8, 0)), 'memory-train-backup-2026-01-03.json');
  });
});

describe('summarizeTrainingData & exportTrainingBackup', () => {
  it('accurately counts tests, checked-in days, wrong items, scenes, and daily plans', () => {
    const storage = sampleStorage();
    const summary = summarizeTrainingData(storage);
    assert.deepEqual(summary, {
      testCount: 2,
      checkedDays: 2, // 12-05 (sets=1) and 12-06 (tests=1); 12-07 only has 1 review (<3)
      wrongCount: 3,
      sceneCount: 1,
      dailyPlans: 1,
      hasAnyData: true,
    });
  });

  it('returns empty summary for empty or null storage', () => {
    assert.equal(summarizeTrainingData(createMemoryStorage()).hasAnyData, false);
    assert.equal(summarizeTrainingData(null).hasAnyData, false);
  });

  it('exports all training keys and never leaks API key prefs or unrelated keys', () => {
    const storage = sampleStorage();
    const exported = exportTrainingBackup(storage, new Date('2026-12-07T10:00:00.000Z'));

    assert.equal(exported.format, BACKUP_FORMAT);
    assert.equal(exported.version, BACKUP_VERSION);
    assert.equal(exported.exportedAt, '2026-12-07T10:00:00.000Z');
    assert.deepEqual(Object.keys(exported.data).sort(), [
      'coachEnabled',
      'memory-train-daily-2026-12-07',
      'memory-train-records',
      'memory-train-score-history',
      'memory-train-wrong-book',
      'mt-confirmed-scenes',
    ]);
    assert.equal('mt-image-gen-prefs' in exported.data, false);
    assert.equal('mt-image-gen-daily' in exported.data, false);
    assert.equal('unrelated-key' in exported.data, false);
    assert.doesNotMatch(JSON.stringify(exported), /sk-secret-12345/);
  });
});

describe('parseBackupJson validation', () => {
  it('rejects malformed JSON and invalid envelope fields', () => {
    assert.equal(parseBackupJson('{bad json').ok, false);
    assert.equal(parseBackupJson('[]').ok, false);
    assert.equal(parseBackupJson(JSON.stringify({ format: 'other', version: 1, data: {} })).ok, false);
    assert.equal(parseBackupJson(JSON.stringify({ format: BACKUP_FORMAT, version: 99, data: {} })).ok, false);
    assert.equal(parseBackupJson(JSON.stringify({ format: BACKUP_FORMAT, version: 1, data: null })).ok, false);
    assert.equal(parseBackupJson(JSON.stringify({ format: BACKUP_FORMAT, version: 1, data: [] })).ok, false);
  });

  it('rejects non-string values or corrupted JSON inside JSON-valued keys', () => {
    const badType = parseBackupJson(
      JSON.stringify({ format: BACKUP_FORMAT, version: 1, data: { coachEnabled: 123 } }),
    );
    assert.equal(badType.ok, false);

    const badJsonVal = parseBackupJson(
      JSON.stringify({ format: BACKUP_FORMAT, version: 1, data: { 'memory-train-records': '{corrupt' } }),
    );
    assert.equal(badJsonVal.ok, false);

    const badDailyVal = parseBackupJson(
      JSON.stringify({ format: BACKUP_FORMAT, version: 1, data: { 'memory-train-daily-2026-12-07': 'not-json' } }),
    );
    assert.equal(badDailyVal.ok, false);
  });

  it('strips injected non-allowlisted keys such as mt-image-gen-prefs', () => {
    const raw = JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: '2026-12-07T00:00:00.000Z',
      data: {
        coachEnabled: 'false',
        'mt-image-gen-prefs': '{"apiKey":"injected"}',
        'evil-key': 'x',
      },
    });
    const parsed = parseBackupJson(raw);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.deepEqual(Object.keys(parsed.backup.data), ['coachEnabled']);
    assert.equal(parsed.keyCount, 1);
  });
});

describe('importTrainingBackup & clearTrainingData', () => {
  it('replaces stale training keys on import while preserving API key prefs', () => {
    const source = sampleStorage();
    const exported = exportTrainingBackup(source, new Date('2026-12-07T10:00:00.000Z'));

    const target = createMemoryStorage({
      'memory-train-daily-2026-11-01': JSON.stringify({ date: '2026-11-01', rounds: [] }),
      'memory-train-wrong-book': JSON.stringify({ v: 1, items: [{ id: 'stale' }] }),
      'mt-image-gen-prefs': JSON.stringify({ apiKey: 'sk-keep-target-key' }),
      'mt-image-gen-daily': JSON.stringify({ date: '2026-12-07', count: 5 }),
    });

    const written = importTrainingBackup(exported, target);
    assert.equal(written, 6);
    // Stale daily key removed
    assert.equal(target.getItem('memory-train-daily-2026-11-01'), null);
    // Exported data restored
    assert.equal(target.getItem('memory-train-daily-2026-12-07'), source.getItem('memory-train-daily-2026-12-07'));
    assert.equal(summarizeTrainingData(target).wrongCount, 3);
    // API key prefs preserved untouched
    assert.equal(target.getItem('mt-image-gen-prefs'), JSON.stringify({ apiKey: 'sk-keep-target-key' }));
    assert.equal(target.getItem('mt-image-gen-daily'), JSON.stringify({ date: '2026-12-07', count: 5 }));
  });

  it('clearTrainingData removes all allow-listed keys including multiple daily keys and preserves API keys', () => {
    const storage = sampleStorage();
    storage.setItem('memory-train-daily-2026-12-06', JSON.stringify({ date: '2026-12-06', rounds: [] }));

    const removed = clearTrainingData(storage);
    assert.equal(removed, 7);
    assert.equal(summarizeTrainingData(storage).hasAnyData, false);
    assert.equal(storage.getItem('coachEnabled'), null);
    assert.equal(storage.getItem('memory-train-daily-2026-12-06'), null);
    assert.equal(storage.getItem('memory-train-daily-2026-12-07'), null);
    // Preserved
    assert.match(storage.getItem('mt-image-gen-prefs') ?? '', /sk-secret-12345/);
    assert.ok(storage.getItem('mt-image-gen-daily'));
    assert.equal(storage.getItem('unrelated-key'), 'keep-me');
  });
});
