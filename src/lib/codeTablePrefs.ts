import type { CodeEntry } from '../data/codeTable';

export const CODE_TABLE_HINTS_KEY = 'mt-code-table-hints';

const VALID_DIGITS = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

export function sanitizeCodeHints(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_DIGITS.has(k) || typeof v !== 'string') continue;
    const trimmed = v.trim().slice(0, 16);
    if (trimmed) out[k] = trimmed;
  }
  return out;
}

export function loadCodeTableHints(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CODE_TABLE_HINTS_KEY);
    if (!raw) return {};
    return sanitizeCodeHints(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveCodeTableHints(hints: Record<string, string>): Record<string, string> {
  const clean = sanitizeCodeHints(hints);
  try {
    if (Object.keys(clean).length === 0) {
      localStorage.removeItem(CODE_TABLE_HINTS_KEY);
    } else {
      localStorage.setItem(CODE_TABLE_HINTS_KEY, JSON.stringify(clean));
    }
  } catch {
    /* best-effort */
  }
  return clean;
}

export function resetCodeTableHints(): void {
  try {
    localStorage.removeItem(CODE_TABLE_HINTS_KEY);
  } catch {
    /* ignore */
  }
}

export function applyCodeTableHints(
  entries: readonly CodeEntry[],
  customHints: Record<string, string>,
): CodeEntry[] {
  return entries.map((e) => {
    const custom = customHints[e.digit]?.trim();
    return custom ? { ...e, hint: custom } : e;
  });
}
