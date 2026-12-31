import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PlayersProvider, usePlayers } from '../playersStore.tsx';
import { reconcileTurnOrder, TurnOrderProvider, useTurnOrder } from '../turnOrderStore.tsx';
import type { TurnOrderState } from '../../core/types.ts';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <PlayersProvider>
      <TurnOrderProvider>{children}</TurnOrderProvider>
    </PlayersProvider>
  );
}

function useCombined() {
  return {
    players: usePlayers(),
    turns: useTurnOrder(),
  };
}

describe('turnOrderStore', () => {
  it('rotates circularly on random start and tracks rounds forward and back', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5); // index 2 of 4
    const { result } = renderHook(() => useCombined(), { wrapper });

    act(() => {
      result.current.players.addPlayer('А');
      result.current.players.addPlayer('Б');
      result.current.players.addPlayer('В');
      result.current.players.addPlayer('Г');
    });

    const ids = result.current.players.activePlayers.map((p) => p.id);
    act(() => {
      const starter = result.current.turns.drawRandomStart(ids, 'clockwise');
      expect(starter).toBe(ids[2]); // В
    });

    expect(result.current.turns.state.orderIds).toEqual([ids[2], ids[3], ids[0], ids[1]]);
    expect(result.current.turns.state.round).toBe(1);

    // Walk full round
    act(() => {
      result.current.turns.nextTurn(); // Г
      result.current.turns.nextTurn(); // А
      result.current.turns.nextTurn(); // Б
    });
    expect(result.current.turns.currentPlayerId).toBe(ids[1]);
    expect(result.current.turns.state.round).toBe(1);

    act(() => {
      result.current.turns.nextTurn(); // Wrap to В -> round 2
    });
    expect(result.current.turns.currentPlayerId).toBe(ids[2]);
    expect(result.current.turns.state.round).toBe(2);

    // Step back -> Б round 1
    act(() => {
      result.current.turns.prevTurn();
    });
    expect(result.current.turns.currentPlayerId).toBe(ids[1]);
    expect(result.current.turns.state.round).toBe(1);

    // Step past floor doesn't drop round below 1
    act(() => {
      result.current.turns.setManualStart(ids, ids[0], 'clockwise');
      result.current.turns.prevTurn();
    });
    expect(result.current.turns.state.round).toBe(1);

    spy.mockRestore();
  });

  it('reverses direction mid-round keeping current player unchanged', () => {
    const { result } = renderHook(() => useCombined(), { wrapper });

    act(() => {
      result.current.players.addPlayer('А');
      result.current.players.addPlayer('Б');
      result.current.players.addPlayer('В');
      result.current.players.addPlayer('Г');
    });

    const ids = result.current.players.activePlayers.map((p) => p.id);
    act(() => {
      result.current.turns.setManualStart(ids, ids[0], 'clockwise');
      result.current.turns.nextTurn(); // Б
      result.current.turns.nextTurn(); // В
    });
    expect(result.current.turns.currentPlayerId).toBe(ids[2]);

    act(() => {
      result.current.turns.toggleDirection();
    });
    expect(result.current.turns.currentPlayerId).toBe(ids[2]);
    expect(result.current.turns.nextPlayerId).toBe(ids[1]); // Б

    act(() => {
      result.current.turns.nextTurn();
    });
    expect(result.current.turns.currentPlayerId).toBe(ids[1]);
  });

  it('handles skipping current/other players and safely clears when all are skipped', () => {
    const { result } = renderHook(() => useCombined(), { wrapper });

    act(() => {
      result.current.players.addPlayer('А');
      result.current.players.addPlayer('Б');
      result.current.players.addPlayer('В');
    });

    const [a, b, c] = result.current.players.activePlayers.map((p) => p.id);
    act(() => {
      result.current.turns.setManualStart([a, b, c], a, 'clockwise');
    });

    // Skip Б (next player)
    act(() => {
      result.current.turns.toggleSkipPlayer(b);
    });
    expect(result.current.turns.nextPlayerId).toBe(c);

    // Skip А (current player) -> advances straight to В
    act(() => {
      result.current.turns.toggleSkipPlayer(a);
    });
    expect(result.current.turns.currentPlayerId).toBe(c);

    // Skip last remaining player В -> clears skips cleanly and never deadlocks
    act(() => {
      result.current.turns.toggleSkipPlayer(c);
    });
    expect(result.current.turns.state.skippedIds).toEqual([]);
    expect(result.current.turns.currentPlayerId).toBe(a);
  });

  it('reconciles mid-game roster removal, tracks new players, and persists across remount', () => {
    const first = renderHook(() => useCombined(), { wrapper });

    act(() => {
      first.result.current.players.addPlayer('А');
      first.result.current.players.addPlayer('Б');
      first.result.current.players.addPlayer('В');
    });

    const [a, b, c] = first.result.current.players.activePlayers.map((p) => p.id);
    act(() => {
      first.result.current.turns.setManualStart([a, b, c], a, 'clockwise');
      first.result.current.turns.nextTurn(); // Б is current
    });

    // Remove current player Б
    act(() => {
      first.result.current.players.deletePlayer(b);
    });
    expect(first.result.current.turns.state.orderIds).toEqual([a, c]);
    expect(first.result.current.turns.currentPlayerId).toBe(c);

    // Add new player Г -> surfaced as untracked until appended
    act(() => {
      first.result.current.players.addPlayer('Г');
    });
    const d = first.result.current.players.activePlayers.find((p) => p.name === 'Г')!.id;
    expect(first.result.current.turns.untrackedActiveIds).toEqual([d]);

    act(() => {
      first.result.current.turns.appendMissingPlayers(
        first.result.current.players.activePlayers.map((p) => p.id),
      );
    });
    expect(first.result.current.turns.untrackedActiveIds).toEqual([]);
    expect(first.result.current.turns.state.orderIds).toEqual([a, c, d]);

    first.unmount();

    const second = renderHook(() => useCombined(), { wrapper });
    expect(second.result.current.turns.state.orderIds).toEqual([a, c, d]);
    expect(second.result.current.turns.currentPlayerId).toBe(c);
  });

  it('counts full counterclockwise rounds accurately including skipped anchor', () => {
    const { result } = renderHook(() => useCombined(), { wrapper });

    act(() => {
      result.current.players.addPlayer('А');
      result.current.players.addPlayer('Б');
      result.current.players.addPlayer('В');
      result.current.players.addPlayer('Г');
    });

    const [a, b, c, d] = result.current.players.activePlayers.map((p) => p.id);
    act(() => {
      result.current.turns.setManualStart([a, b, c, d], a, 'counterclockwise');
    });

    // Full round counterclockwise: А (R1) -> Г (R1) -> В (R1) -> Б (R1) -> А (R2)
    expect(result.current.turns.currentPlayerId).toBe(a);
    expect(result.current.turns.state.round).toBe(1);

    act(() => result.current.turns.nextTurn());
    expect(result.current.turns.currentPlayerId).toBe(d);
    expect(result.current.turns.state.round).toBe(1);

    act(() => result.current.turns.nextTurn());
    expect(result.current.turns.currentPlayerId).toBe(c);
    expect(result.current.turns.state.round).toBe(1);

    act(() => result.current.turns.nextTurn());
    expect(result.current.turns.currentPlayerId).toBe(b);
    expect(result.current.turns.state.round).toBe(1);

    act(() => result.current.turns.nextTurn());
    expect(result.current.turns.currentPlayerId).toBe(a);
    expect(result.current.turns.state.round).toBe(2);

    // Step back unwraps cleanly from А (R2) -> Б (R1)
    act(() => result.current.turns.prevTurn());
    expect(result.current.turns.currentPlayerId).toBe(b);
    expect(result.current.turns.state.round).toBe(1);

    // Skip anchor А: Б (R1) -> Г (R2)
    act(() => result.current.turns.toggleSkipPlayer(a));
    act(() => result.current.turns.nextTurn());
    expect(result.current.turns.currentPlayerId).toBe(d);
    expect(result.current.turns.state.round).toBe(2);

    // Step back across skipped anchor А: Г (R2) -> Б (R1)
    act(() => result.current.turns.prevTurn());
    expect(result.current.turns.currentPlayerId).toBe(b);
    expect(result.current.turns.state.round).toBe(1);
  });

  it('reconcileTurnOrder clears queue when all active players are removed', () => {
    const base: TurnOrderState = {
      orderIds: ['1', '2'],
      currentIndex: 1,
      round: 3,
      direction: 'counterclockwise',
      mode: 'manual',
      skippedIds: ['1'],
      updatedAt: 100,
    };
    const reconciled = reconcileTurnOrder(base, []);
    expect(reconciled.orderIds).toEqual([]);
    expect(reconciled.round).toBe(1);
    expect(reconciled.direction).toBe('counterclockwise');
  });
});
