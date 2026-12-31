import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../../core/storage.ts';
import { MAX_PLAYER_NAME_LENGTH, PlayersProvider, usePlayers } from '../playersStore.tsx';

function wrapper({ children }: { children: ReactNode }) {
  return <PlayersProvider>{children}</PlayersProvider>;
}

describe('playersStore', () => {
  it('adds, trims, and rejects empty, overly long, or duplicate names', () => {
    const { result } = renderHook(() => usePlayers(), { wrapper });

    act(() => {
      expect(result.current.addPlayer('   ').ok).toBe(false);
      expect(result.current.addPlayer('А'.repeat(MAX_PLAYER_NAME_LENGTH + 1)).ok).toBe(false);
    });

    act(() => {
      const added = result.current.addPlayer('  Мама  ');
      expect(added.ok).toBe(true);
      expect(added.data?.name).toBe('Мама');
    });

    act(() => {
      const dup = result.current.addPlayer('мама');
      expect(dup.ok).toBe(false);
    });

    expect(result.current.activePlayers).toHaveLength(1);
    expect(result.current.activePlayers[0].name).toBe('Мама');
  });

  it('renames, toggles active status, and reorders seating within boundaries', () => {
    const { result } = renderHook(() => usePlayers(), { wrapper });

    act(() => {
      result.current.addPlayer('Мама');
      result.current.addPlayer('Папа');
      result.current.addPlayer('Аня');
    });

    const [mama, papa, anya] = result.current.activePlayers;

    // Boundary move up does nothing
    act(() => {
      result.current.movePlayer(mama.id, 'up');
    });
    expect(result.current.activePlayers.map((p) => p.name)).toEqual(['Мама', 'Папа', 'Аня']);

    // Move Anya up once
    act(() => {
      result.current.movePlayer(anya.id, 'up');
    });
    expect(result.current.activePlayers.map((p) => p.name)).toEqual(['Мама', 'Аня', 'Папа']);

    // Rename Papa to himself (case change) succeeds; to Мама fails
    act(() => {
      expect(result.current.renamePlayer(papa.id, 'Мама').ok).toBe(false);
      expect(result.current.renamePlayer(papa.id, 'Отец').ok).toBe(true);
    });
    expect(result.current.activePlayers.map((p) => p.name)).toEqual(['Мама', 'Аня', 'Отец']);

    // Bench Аня
    act(() => {
      result.current.togglePlayerActive(anya.id);
    });
    expect(result.current.activePlayers.map((p) => p.name)).toEqual(['Мама', 'Отец']);
    expect(result.current.inactivePlayers.map((p) => p.name)).toEqual(['Аня']);
  });

  it('supports delete with full undo restoring index and group membership', () => {
    const { result } = renderHook(() => usePlayers(), { wrapper });

    act(() => {
      result.current.addPlayer('Мама');
      result.current.addPlayer('Папа');
      result.current.addPlayer('Аня');
    });

    act(() => {
      const saved = result.current.saveGroup('Семья');
      expect(saved.ok).toBe(true);
    });

    const papaId = result.current.players[1].id;
    let snapshot: ReturnType<typeof result.current.deletePlayer> = null;
    act(() => {
      snapshot = result.current.deletePlayer(papaId);
    });

    expect(result.current.players.map((p) => p.name)).toEqual(['Мама', 'Аня']);
    expect(result.current.groups[0].playerIds).toHaveLength(2);

    act(() => {
      if (snapshot) result.current.restorePlayer(snapshot);
    });

    expect(result.current.players.map((p) => p.name)).toEqual(['Мама', 'Папа', 'Аня']);
    expect(result.current.groups[0].playerIds).toContain(papaId);
  });

  it('saves, loads, deletes group presets and persists across remounts', () => {
    const first = renderHook(() => usePlayers(), { wrapper });

    act(() => {
      first.result.current.addPlayer('Мама');
      first.result.current.addPlayer('Папа');
      first.result.current.addPlayer('Друг');
    });

    const friendId = first.result.current.players[2].id;
    act(() => {
      first.result.current.togglePlayerActive(friendId);
    });

    let familyId = '';
    act(() => {
      const g = first.result.current.saveGroup('Семья');
      expect(g.ok).toBe(true);
      familyId = g.data?.id ?? '';
    });

    // Switch table to only friend
    act(() => {
      first.result.current.togglePlayerActive(first.result.current.players[0].id);
      first.result.current.togglePlayerActive(first.result.current.players[1].id);
      first.result.current.togglePlayerActive(friendId);
    });
    expect(first.result.current.activePlayers.map((p) => p.name)).toEqual(['Друг']);

    // Load Family preset
    act(() => {
      expect(first.result.current.loadGroup(familyId).ok).toBe(true);
    });
    expect(first.result.current.activePlayers.map((p) => p.name)).toEqual(['Мама', 'Папа']);
    expect(first.result.current.inactivePlayers.map((p) => p.name)).toEqual(['Друг']);

    // Confirm persistence in localStorage across fresh mount
    expect(window.localStorage.getItem(STORAGE_KEYS.players)).toBeTruthy();
    first.unmount();

    const second = renderHook(() => usePlayers(), { wrapper });
    expect(second.result.current.activePlayers.map((p) => p.name)).toEqual(['Мама', 'Папа']);
    expect(second.result.current.groups).toHaveLength(1);

    act(() => {
      second.result.current.deleteGroup(familyId);
    });
    expect(second.result.current.groups).toHaveLength(0);
  });
});
