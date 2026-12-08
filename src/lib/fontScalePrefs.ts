/**
 * Large Text accessibility preference (REQ-16).
 * Persisted in localStorage (`mt-font-scale`) and applied to `<html data-font-scale="large">`.
 */
export const FONT_SCALE_KEY = 'mt-font-scale';

export type FontScale = 'standard' | 'large';

export interface FontScaleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): FontScaleStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadFontScale(storage: FontScaleStorage | null = defaultStorage()): FontScale {
  try {
    return storage?.getItem(FONT_SCALE_KEY) === 'large' ? 'large' : 'standard';
  } catch {
    return 'standard';
  }
}

export function saveFontScale(
  scale: FontScale,
  storage: FontScaleStorage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(FONT_SCALE_KEY, scale);
  } catch {
    /* ignore quota errors */
  }
}

export function applyFontScale(scale: FontScale): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  if (scale === 'large') {
    document.documentElement.dataset.fontScale = 'large';
  } else {
    delete document.documentElement.dataset.fontScale;
  }
}
