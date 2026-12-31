import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '../../../core/storage.ts';
import { SessionProvider } from '../../../engine/sessionStore.tsx';
import { PwaUpdateBanner } from '../PwaUpdateBanner.tsx';

let capturedCallback: (() => void) | null = null;

vi.mock('../../../core/pwa.ts', () => ({
  initPwaUpdater: (cb: () => void) => {
    capturedCallback = cb;
    return () => {
      capturedCallback = null;
    };
  },
  applyAppUpdate: vi.fn().mockResolvedValue(undefined),
}));

describe('PwaUpdateBanner', () => {
  beforeEach(() => {
    capturedCallback = null;
  });

  it('stays hidden cleanly when no update callback fires', () => {
    render(
      <SessionProvider>
        <PwaUpdateBanner />
      </SessionProvider>,
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows update banner instead of auto-reloading when a game session is active', () => {
    window.localStorage.setItem(
      STORAGE_KEYS.activeSession,
      JSON.stringify({
        version: 1,
        gameId: 'tools_voting',
        gameTitle: 'Голосование',
        theme: 'hub',
        phaseLabel: 'Тайное · голос 2 из 4',
        playerNames: ['Мама', 'Папа', 'Аня', 'Максим'],
        startedAt: 100,
        updatedAt: 200,
        payload: {},
      }),
    );

    render(
      <SessionProvider>
        <PwaUpdateBanner />
      </SessionProvider>,
    );

    expect(capturedCallback).not.toBeNull();
    act(() => {
      capturedCallback?.();
    });

    expect(screen.getByText('Доступна новая версия приложения')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Обновить/i })).toBeInTheDocument();
  });
});
