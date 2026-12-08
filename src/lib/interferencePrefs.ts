export const PRACTICE_INTERFERENCE_TIMER_KEY = 'mt-practice-interference-timer';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Practice/daily anti-interference countdown preference (defaults to true; formal test is always on). */
export function loadPracticeInterferenceTimerEnabled(storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return true;
  try {
    const raw = storage.getItem(PRACTICE_INTERFERENCE_TIMER_KEY);
    if (raw === null) return true;
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

export function savePracticeInterferenceTimerEnabled(
  enabled: boolean,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(PRACTICE_INTERFERENCE_TIMER_KEY, enabled ? '1' : '0');
  } catch {
    /* ignore quota errors */
  }
}
