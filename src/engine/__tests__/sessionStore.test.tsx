import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../../core/storage.ts';
import { SessionProvider, useSession } from '../sessionStore.tsx';

function wrapper({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}

describe('sessionStore', () => {
  it('saves, persists across remounts, and clears active sessions', () => {
    const first = renderHook(() => useSession(), { wrapper });
    expect(first.result.current.activeSession).toBeNull();

    act(() => {
      first.result.current.saveSession({
        gameId: 'tools_voting',
        gameTitle: 'Голосование',
        theme: 'hub',
        phaseLabel: 'Тайное · голос 2 из 4',
        playerNames: ['Мама', 'Папа', 'Аня', 'Максим'],
        payload: { step: 2 },
      });
    });

    first.unmount();

    const second = renderHook(() => useSession(), { wrapper });
    expect(second.result.current.activeSession?.gameId).toBe('tools_voting');
    expect(second.result.current.activeSession?.phaseLabel).toBe('Тайное · голос 2 из 4');

    // Clearing a different gameId does nothing
    act(() => second.result.current.clearSession('mafia'));
    expect(second.result.current.activeSession).not.toBeNull();

    // Clearing matching gameId clears it
    act(() => second.result.current.clearSession('tools_voting'));
    expect(second.result.current.activeSession).toBeNull();
  });

  it('recovers cleanly from corrupt JSON or mismatched version', () => {
    window.localStorage.setItem(STORAGE_KEYS.activeSession, '{not-json');
    const bad = renderHook(() => useSession(), { wrapper });
    expect(bad.result.current.activeSession).toBeNull();
    bad.unmount();

    window.localStorage.setItem(
      STORAGE_KEYS.activeSession,
      JSON.stringify({ version: 99, gameId: 'old' }),
    );
    const oldVer = renderHook(() => useSession(), { wrapper });
    expect(oldVer.result.current.activeSession).toBeNull();
  });
});
