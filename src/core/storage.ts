export const STORAGE_KEYS = {
  players: 'tabletop_hub:players:v1',
  groups: 'tabletop_hub:groups:v1',
  turnOrder: 'tabletop_hub:turn_order:v1',
  largeText: 'tabletop_hub:text_size:v1',
  audio: 'tabletop_hub:audio:v1',
  activeSession: 'tabletop_hub:active_session:v1',
  spyRecentLocations: 'tabletop_hub:spy_recent:v1',
} as const;

export function readStorage<T>(
  key: string,
  fallback: T,
  validator?: (value: unknown) => value is T,
): T {
  if (typeof window === 'undefined') {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) {
      return fallback;
    }
    const parsed: unknown = JSON.parse(raw);
    if (validator && !validator(parsed)) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 1).toUpperCase();
}
