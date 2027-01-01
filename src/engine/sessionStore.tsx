import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { readStorage, STORAGE_KEYS, writeStorage } from '../core/storage.ts';
import type { ThemeId } from '../core/types.ts';

export interface SavedGameSession<T = unknown> {
  version: 1;
  gameId: string;
  gameTitle: string;
  theme: ThemeId;
  phaseLabel: string;
  playerNames: string[];
  startedAt: number;
  updatedAt: number;
  payload: T;
}

function isValidThemeId(value: unknown): value is ThemeId {
  return value === 'hub' || value === 'mafia' || value === 'bunker' || value === 'spy';
}

export function isValidSavedSession(value: unknown): value is SavedGameSession | null {
  if (value === null) return true;
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  return (
    s.version === 1 &&
    typeof s.gameId === 'string' &&
    typeof s.gameTitle === 'string' &&
    isValidThemeId(s.theme) &&
    typeof s.phaseLabel === 'string' &&
    Array.isArray(s.playerNames) &&
    s.playerNames.every((n) => typeof n === 'string') &&
    typeof s.startedAt === 'number' &&
    typeof s.updatedAt === 'number' &&
    'payload' in s
  );
}

export function loadActiveSession(): SavedGameSession | null {
  return readStorage<SavedGameSession | null>(
    STORAGE_KEYS.activeSession,
    null,
    isValidSavedSession,
  );
}

interface SessionContextValue {
  activeSession: SavedGameSession | null;
  saveSession: <T>(
    session: Omit<SavedGameSession<T>, 'version' | 'startedAt' | 'updatedAt'> & {
      startedAt?: number;
    },
  ) => void;
  clearSession: (onlyGameId?: string) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [activeSession, setActiveSession] = useState<SavedGameSession | null>(() =>
    loadActiveSession(),
  );

  useEffect(() => {
    writeStorage(STORAGE_KEYS.activeSession, activeSession);
  }, [activeSession]);

  const saveSession = useCallback(
    <T,>(
      session: Omit<SavedGameSession<T>, 'version' | 'startedAt' | 'updatedAt'> & {
        startedAt?: number;
      },
    ) => {
      setActiveSession((prev) => {
        const now = Date.now();
        const startedAt =
          session.startedAt ??
          (prev && prev.gameId === session.gameId ? prev.startedAt : now);
        return {
          version: 1,
          gameId: session.gameId,
          gameTitle: session.gameTitle,
          theme: session.theme,
          phaseLabel: session.phaseLabel,
          playerNames: session.playerNames,
          startedAt,
          updatedAt: now,
          payload: session.payload,
        };
      });
    },
    [],
  );

  const clearSession = useCallback((onlyGameId?: string) => {
    setActiveSession((prev) => {
      if (!prev) return null;
      if (onlyGameId && prev.gameId !== onlyGameId) return prev;
      return null;
    });
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({ activeSession, saveSession, clearSession }),
    [activeSession, saveSession, clearSession],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return ctx;
}
