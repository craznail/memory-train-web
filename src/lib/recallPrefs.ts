/**
 * Active Recall preference (REQ-14).
 * When enabled in Practice / WrongBook, multiple-choice options stay hidden
 * until the learner types a free recall answer, reveals choices, or self-grades.
 */
export const ACTIVE_RECALL_KEY = 'mt-active-recall';

export interface RecallStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): RecallStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadActiveRecallEnabled(
  storage: RecallStorage | null = defaultStorage(),
): boolean {
  try {
    return storage?.getItem(ACTIVE_RECALL_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveActiveRecallEnabled(
  enabled: boolean,
  storage: RecallStorage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(ACTIVE_RECALL_KEY, enabled ? 'true' : 'false');
  } catch {
    /* ignore storage quota errors */
  }
}
