import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { readStorage, STORAGE_KEYS, writeStorage } from './storage.ts';
import type { ThemeId } from './types.ts';

const THEME_META_COLOR: Record<ThemeId, string> = {
  hub: '#171614',
  mafia: '#121316',
  bunker: '#141917',
  spy: '#12161c',
};

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (next: ThemeId) => void;
  largeText: boolean;
  toggleLargeText: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>('hub');
  const [largeText, setLargeText] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.largeText, false, isBoolean),
  );

  const setTheme = useCallback((next: ThemeId) => {
    document.documentElement.dataset.theme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEME_META_COLOR[next]);
    }
    setThemeState(next);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEME_META_COLOR[theme]);
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.textSize = largeText ? 'large' : 'normal';
    writeStorage(STORAGE_KEYS.largeText, largeText);
  }, [largeText]);

  const toggleLargeText = useCallback(() => {
    setLargeText((prev) => !prev);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, largeText, toggleLargeText }),
    [theme, setTheme, largeText, toggleLargeText],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
