import { DEFAULT_HOME_ROUTE, type PalaceSite } from '../data/palaceStudio';

export const PALACE_ROUTE_KEY = 'mt-palace-route';

function cloneDefault(): PalaceSite[] {
  return DEFAULT_HOME_ROUTE.map((s) => ({ ...s }));
}

export function loadPalaceRoute(): PalaceSite[] {
  try {
    const raw = localStorage.getItem(PALACE_ROUTE_KEY);
    if (!raw) return cloneDefault();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length !== DEFAULT_HOME_ROUTE.length) {
      return cloneDefault();
    }
    const valid = parsed.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof (item as PalaceSite).id === 'string' &&
        typeof (item as PalaceSite).name === 'string' &&
        (item as PalaceSite).name.trim().length > 0,
    );
    if (!valid) return cloneDefault();
    return parsed.map((item) => ({
      id: (item as PalaceSite).id,
      name: (item as PalaceSite).name.trim(),
    }));
  } catch {
    return cloneDefault();
  }
}

export function savePalaceRoute(sites: readonly PalaceSite[]): void {
  const sanitized = sites.map((s, i) => ({
    id: s.id,
    name: s.name.trim() || DEFAULT_HOME_ROUTE[i]?.name || s.id,
  }));
  try {
    localStorage.setItem(PALACE_ROUTE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage errors
  }
}

export function resetPalaceRoute(): PalaceSite[] {
  try {
    localStorage.removeItem(PALACE_ROUTE_KEY);
  } catch {
    // ignore storage errors
  }
  return cloneDefault();
}

export function isCustomPalaceRoute(sites: readonly PalaceSite[]): boolean {
  if (sites.length !== DEFAULT_HOME_ROUTE.length) return true;
  return sites.some((s, i) => s.name.trim() !== DEFAULT_HOME_ROUTE[i].name);
}
