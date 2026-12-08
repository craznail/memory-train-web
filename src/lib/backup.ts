import { isCheckedIn, type DayRecord } from './records';
import {
  exportSceneImagesAsDataUrls,
  importSceneImagesFromDataUrls,
  isValidImageDataUrl,
  type SceneBlobStore,
} from './sceneImageCache';

export const BACKUP_FORMAT = 'memory-train-backup' as const;
export const BACKUP_VERSION = 2 as const;
export const SUPPORTED_BACKUP_VERSIONS = [1, 2] as const;
export const MAX_RECOMMENDED_IMAGE_BYTES = 5 * 1024 * 1024;

const FIXED_KEYS = new Set([
  'memory-train-score-history',
  'memory-train-records',
  'memory-train-wrong-book',
  'mt-confirmed-scenes',
  'coachEnabled',
  'mt-playback-rate',
  'memory-train-practiced-papers',
  'mt-palace-route',
  'mt-audience-pack',
  'mt-practice-interference-timer',
  'mt-code-table-hints',
  'mt-active-recall',
  'mt-font-scale',
]);

const DAILY_KEY_RE = /^memory-train-daily-\d{4}-\d{2}-\d{2}$/;

const JSON_KEYS = new Set([
  'memory-train-score-history',
  'memory-train-records',
  'memory-train-wrong-book',
  'mt-confirmed-scenes',
  'memory-train-practiced-papers',
  'mt-palace-route',
  'mt-code-table-hints',
]);

/** Minimal Storage subset so all functions can be unit-tested without a browser. */
export interface BackupStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface TrainingBackup {
  format: typeof BACKUP_FORMAT;
  version: 1 | 2;
  exportedAt: string;
  data: Record<string, string>;
  /** V2 optional embedded local palace images (sceneId -> data:image/...;base64,...). */
  sceneImages?: Record<string, string>;
}

export interface TrainingSummary {
  testCount: number;
  checkedDays: number;
  wrongCount: number;
  sceneCount: number;
  dailyPlans: number;
  hasAnyData: boolean;
}

export type ParseBackupResult =
  | {
      ok: true;
      backup: TrainingBackup;
      summary: TrainingSummary;
      keyCount: number;
      imageCount: number;
      sourceVersion: 1 | 2;
    }
  | { ok: false; error: string };

function defaultStorage(): BackupStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Strict allow-list for training data keys.
 * Never includes `mt-image-gen-prefs` (API key) or `mt-image-gen-daily`.
 */
export function isBackupKey(key: string): boolean {
  return FIXED_KEYS.has(key) || DAILY_KEY_RE.test(key);
}

function listBackupKeys(storage: BackupStorage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && isBackupKey(k)) keys.push(k);
  }
  return keys.sort();
}

function safeJsonParse(raw: string | null | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Summarize counts directly from a key→raw-string map (works for both live storage and parsed backup). */
export function summarizeDataMap(data: Record<string, string | null | undefined>): TrainingSummary {
  const scoreObj = safeJsonParse(data['memory-train-score-history']) as { history?: unknown } | null;
  const testCount = Array.isArray(scoreObj?.history) ? scoreObj.history.length : 0;

  const recObj = safeJsonParse(data['memory-train-records']) as { days?: Record<string, DayRecord> } | null;
  let checkedDays = 0;
  if (recObj?.days && typeof recObj.days === 'object') {
    for (const d of Object.values(recObj.days)) {
      if (d && typeof d === 'object' && isCheckedIn(d)) checkedDays += 1;
    }
  }

  const wbObj = safeJsonParse(data['memory-train-wrong-book']) as { items?: unknown } | null;
  const wrongCount = Array.isArray(wbObj?.items) ? wbObj.items.length : 0;

  const scenesArr = safeJsonParse(data['mt-confirmed-scenes']);
  const sceneCount = Array.isArray(scenesArr) ? scenesArr.length : 0;

  const dailyPlans = Object.keys(data).filter((k) => DAILY_KEY_RE.test(k) && data[k]).length;

  return {
    testCount,
    checkedDays,
    wrongCount,
    sceneCount,
    dailyPlans,
    hasAnyData: testCount > 0 || checkedDays > 0 || wrongCount > 0 || sceneCount > 0 || dailyPlans > 0,
  };
}

export function summarizeTrainingData(storage: BackupStorage | null = defaultStorage()): TrainingSummary {
  if (!storage) {
    return { testCount: 0, checkedDays: 0, wrongCount: 0, sceneCount: 0, dailyPlans: 0, hasAnyData: false };
  }
  const map: Record<string, string> = {};
  for (const k of listBackupKeys(storage)) {
    const v = storage.getItem(k);
    if (v !== null) map[k] = v;
  }
  return summarizeDataMap(map);
}

/** Export allow-listed training records as a structured backup object (excludes API keys). */
export function exportTrainingBackup(
  storage: BackupStorage | null = defaultStorage(),
  now: Date = new Date(),
): TrainingBackup {
  const data: Record<string, string> = {};
  if (storage) {
    for (const k of listBackupKeys(storage)) {
      const v = storage.getItem(k);
      if (v !== null) data[k] = v;
    }
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    data,
  };
}

/**
 * V2 async export: bundles localStorage training records plus optional IndexedDB palace local images.
 * Strictly excludes `mt-image-gen-prefs` (API key) and `mt-image-gen-daily`.
 */
export async function exportTrainingBackupWithImages(
  storage: BackupStorage | null = defaultStorage(),
  now: Date = new Date(),
  opts: { includeImages?: boolean; store?: SceneBlobStore | null } = {},
): Promise<{ backup: TrainingBackup; imageCount: number; imageBytes: number }> {
  const base = exportTrainingBackup(storage, now);
  if (opts.includeImages === false) {
    return { backup: base, imageCount: 0, imageBytes: 0 };
  }
  const { images, count, totalBytes } = await exportSceneImagesAsDataUrls(opts.store);
  const backup: TrainingBackup = count > 0 ? { ...base, sceneImages: images } : base;
  return { backup, imageCount: count, imageBytes: totalBytes };
}

export function backupFilename(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `memory-train-backup-${y}-${m}-${d}.json`;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Validate raw JSON text before importing into localStorage (accepts both V1 and V2). */
export function parseBackupJson(raw: string): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: '文件不是有效的 JSON 格式' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '备份文件格式不正确' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.format !== BACKUP_FORMAT) {
    return { ok: false, error: '不是「听力记忆训练」导出的备份文件' };
  }
  if (obj.version !== 1 && obj.version !== 2) {
    return { ok: false, error: `不支持的备份版本（v${String(obj.version ?? '?')}）` };
  }
  const sourceVersion: 1 | 2 = obj.version;
  if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
    return { ok: false, error: '备份文件缺少有效数据字段' };
  }

  const cleanData: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj.data as Record<string, unknown>)) {
    if (!isBackupKey(k)) continue;
    if (typeof v !== 'string') {
      return { ok: false, error: `备份字段 ${k} 数据类型损坏` };
    }
    if (JSON_KEYS.has(k) || DAILY_KEY_RE.test(k)) {
      try {
        JSON.parse(v);
      } catch {
        return { ok: false, error: `备份字段 ${k} 内容损坏` };
      }
    }
    cleanData[k] = v;
  }

  let cleanImages: Record<string, string> | undefined;
  let imageCount = 0;
  if (obj.sceneImages !== undefined) {
    if (!obj.sceneImages || typeof obj.sceneImages !== 'object' || Array.isArray(obj.sceneImages)) {
      return { ok: false, error: '备份文件中的宫殿图片字段损坏' };
    }
    const imgs: Record<string, string> = {};
    for (const [id, dataUrl] of Object.entries(obj.sceneImages as Record<string, unknown>)) {
      if (!id.trim() || !isValidImageDataUrl(dataUrl)) {
        return { ok: false, error: `宫殿图片 ${id || '?'} 格式无效或已损坏` };
      }
      imgs[id] = dataUrl;
    }
    imageCount = Object.keys(imgs).length;
    if (imageCount > 0) cleanImages = imgs;
  }

  const backup: TrainingBackup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    data: cleanData,
    ...(cleanImages ? { sceneImages: cleanImages } : {}),
  };
  const keyCount = Object.keys(cleanData).length;
  return {
    ok: true,
    backup,
    summary: summarizeDataMap(cleanData),
    keyCount,
    imageCount,
    sourceVersion,
  };
}

/** Replace local training keys with the validated backup (leaves API key prefs intact). */
export function importTrainingBackup(
  backup: TrainingBackup,
  storage: BackupStorage | null = defaultStorage(),
): number {
  if (!storage) return 0;
  clearTrainingData(storage);
  let written = 0;
  for (const [k, v] of Object.entries(backup.data)) {
    if (!isBackupKey(k) || typeof v !== 'string') continue;
    storage.setItem(k, v);
    written += 1;
  }
  return written;
}

/** V2 async import: restores both localStorage training records and IndexedDB local palace images. */
export async function importTrainingBackupWithImages(
  backup: TrainingBackup,
  storage: BackupStorage | null = defaultStorage(),
  store?: SceneBlobStore | null,
): Promise<{ keyCount: number; imageCount: number }> {
  const keyCount = importTrainingBackup(backup, storage);
  const imageCount = await importSceneImagesFromDataUrls(backup.sceneImages, store, storage);
  return { keyCount, imageCount };
}

/** Remove all allow-listed training keys; never touches API key preferences. */
export function clearTrainingData(storage: BackupStorage | null = defaultStorage()): number {
  if (!storage) return 0;
  const keys = listBackupKeys(storage);
  for (const k of keys) {
    storage.removeItem(k);
  }
  return keys.length;
}
