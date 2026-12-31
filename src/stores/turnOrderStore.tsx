import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { readStorage, STORAGE_KEYS, writeStorage } from '../core/storage.ts';
import type { TurnDirection, TurnOrderMode, TurnOrderState } from '../core/types.ts';
import { usePlayers } from './playersStore.tsx';

export const EMPTY_TURN_ORDER: TurnOrderState = {
  orderIds: [],
  currentIndex: 0,
  round: 1,
  direction: 'clockwise',
  mode: 'random_start',
  skippedIds: [],
  updatedAt: null,
};

function isValidTurnOrderState(value: unknown): value is TurnOrderState {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  return (
    Array.isArray(s.orderIds) &&
    s.orderIds.every((id) => typeof id === 'string') &&
    typeof s.currentIndex === 'number' &&
    Number.isInteger(s.currentIndex) &&
    typeof s.round === 'number' &&
    s.round >= 1 &&
    (s.direction === 'clockwise' || s.direction === 'counterclockwise') &&
    (s.mode === 'random_start' || s.mode === 'full_shuffle' || s.mode === 'manual') &&
    Array.isArray(s.skippedIds) &&
    s.skippedIds.every((id) => typeof id === 'string') &&
    (s.updatedAt === null || typeof s.updatedAt === 'number')
  );
}

function rotateFromIndex(ids: string[], startIndex: number): string[] {
  if (ids.length === 0) return [];
  const safe = ((startIndex % ids.length) + ids.length) % ids.length;
  return [...ids.slice(safe), ...ids.slice(0, safe)];
}

function shuffleIds(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function didWrapRound(
  currentIndex: number,
  offset: number,
  len: number,
  direction: TurnDirection,
  action: 'next' | 'prev',
): boolean {
  if (action === 'next') {
    if (direction === 'clockwise') {
      return currentIndex + offset >= len;
    }
    return currentIndex > 0 && currentIndex - offset <= 0;
  }

  // action === 'prev'
  if (direction === 'clockwise') {
    return currentIndex - offset < 0;
  }
  return currentIndex === 0 || currentIndex + offset > len;
}

function findNextIndex(
  orderIds: string[],
  currentIndex: number,
  skippedSet: Set<string>,
  direction: TurnDirection,
  action: 'next' | 'prev',
): { index: number; wrapped: boolean; clearSkips: boolean } {
  const len = orderIds.length;
  if (len === 0) return { index: 0, wrapped: false, clearSkips: false };

  const step: 1 | -1 =
    action === 'next'
      ? direction === 'clockwise'
        ? 1
        : -1
      : direction === 'clockwise'
        ? -1
        : 1;

  for (let offset = 1; offset <= len; offset += 1) {
    const candidate = ((currentIndex + step * offset) % len + len) % len;
    if (!skippedSet.has(orderIds[candidate])) {
      return {
        index: candidate,
        wrapped: didWrapRound(currentIndex, offset, len, direction, action),
        clearSkips: false,
      };
    }
  }

  // All players skipped — gracefully unskip everyone and advance by 1
  const fallbackIndex = ((currentIndex + step) % len + len) % len;
  return {
    index: fallbackIndex,
    wrapped: didWrapRound(currentIndex, 1, len, direction, action),
    clearSkips: true,
  };
}

export function reconcileTurnOrder(
  state: TurnOrderState,
  activeIds: string[],
): TurnOrderState {
  if (state.orderIds.length === 0) return state;

  const activeSet = new Set(activeIds);
  const currentId = state.orderIds[state.currentIndex];
  const filteredOrder = state.orderIds.filter((id) => activeSet.has(id));

  if (filteredOrder.length === 0) {
    return {
      ...EMPTY_TURN_ORDER,
      direction: state.direction,
    };
  }

  const unchanged =
    filteredOrder.length === state.orderIds.length &&
    filteredOrder.every((id, idx) => id === state.orderIds[idx]);

  const filteredSkipped = state.skippedIds.filter((id) => activeSet.has(id));

  if (unchanged && filteredSkipped.length === state.skippedIds.length) {
    return state;
  }

  // Keep pointing at the same current player if still active
  let nextIndex = filteredOrder.indexOf(currentId);
  if (nextIndex === -1) {
    const oldSkipped = new Set(filteredSkipped);
    let candidate = Math.min(state.currentIndex, filteredOrder.length - 1);
    if (candidate >= filteredOrder.length) candidate = 0;
    nextIndex = candidate;
    if (oldSkipped.has(filteredOrder[nextIndex])) {
      const found = findNextIndex(
        filteredOrder,
        nextIndex,
        oldSkipped,
        state.direction,
        'next',
      );
      nextIndex = found.index;
      if (found.clearSkips) {
        return {
          ...state,
          orderIds: filteredOrder,
          currentIndex: nextIndex,
          skippedIds: [],
          updatedAt: Date.now(),
        };
      }
    }
  }

  return {
    ...state,
    orderIds: filteredOrder,
    currentIndex: Math.max(0, Math.min(nextIndex, filteredOrder.length - 1)),
    skippedIds: filteredSkipped,
    updatedAt: Date.now(),
  };
}

interface TurnOrderContextValue {
  state: TurnOrderState;
  hasActiveOrder: boolean;
  currentPlayerId: string | null;
  nextPlayerId: string | null;
  untrackedActiveIds: string[];
  drawRandomStart: (activeIds: string[], direction?: TurnDirection) => string | null;
  drawFullShuffle: (activeIds: string[], direction?: TurnDirection) => string | null;
  setManualStart: (
    activeIds: string[],
    startPlayerId: string,
    direction?: TurnDirection,
  ) => void;
  nextTurn: () => void;
  prevTurn: () => void;
  jumpToPlayer: (playerId: string) => void;
  toggleDirection: () => void;
  setDirection: (direction: TurnDirection) => void;
  toggleSkipPlayer: (playerId: string) => void;
  appendMissingPlayers: (activeIds: string[]) => void;
  resetTurnOrder: () => void;
}

const TurnOrderContext = createContext<TurnOrderContextValue | null>(null);

export function TurnOrderProvider({ children }: { children: ReactNode }) {
  const { activePlayers } = usePlayers();
  const [rawState, setRawState] = useState<TurnOrderState>(() =>
    readStorage<TurnOrderState>(STORAGE_KEYS.turnOrder, EMPTY_TURN_ORDER, isValidTurnOrderState),
  );

  const activeIds = useMemo(() => activePlayers.map((p) => p.id), [activePlayers]);
  const activeIdsRef = useRef<string[]>(activeIds);

  useEffect(() => {
    activeIdsRef.current = activeIds;
  }, [activeIds]);

  // Synchronously derive reconciled state so UI never flashes stale/deleted player IDs
  const state = useMemo(() => reconcileTurnOrder(rawState, activeIds), [rawState, activeIds]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.turnOrder, state);
  }, [state]);

  const untrackedActiveIds = useMemo(() => {
    if (state.orderIds.length === 0) return [];
    const inOrder = new Set(state.orderIds);
    return activeIds.filter((id) => !inOrder.has(id));
  }, [state.orderIds, activeIds]);

  const hasActiveOrder = state.orderIds.length >= 2;
  const currentPlayerId = hasActiveOrder ? state.orderIds[state.currentIndex] ?? null : null;

  const nextPlayerId = useMemo(() => {
    if (!hasActiveOrder) return null;
    const found = findNextIndex(
      state.orderIds,
      state.currentIndex,
      new Set(state.skippedIds),
      state.direction,
      'next',
    );
    return state.orderIds[found.index] ?? null;
  }, [hasActiveOrder, state.orderIds, state.currentIndex, state.skippedIds, state.direction]);

  const startWithOrder = useCallback(
    (orderIds: string[], mode: TurnOrderMode, direction: TurnDirection) => {
      setRawState({
        orderIds,
        currentIndex: 0,
        round: 1,
        direction,
        mode,
        skippedIds: [],
        updatedAt: Date.now(),
      });
    },
    [],
  );

  const drawRandomStart = useCallback(
    (ids: string[], direction?: TurnDirection): string | null => {
      if (ids.length === 0) return null;
      const startIndex = Math.floor(Math.random() * ids.length);
      const rotated = rotateFromIndex(ids, startIndex);
      const dir = direction ?? state.direction;
      startWithOrder(rotated, 'random_start', dir);
      return rotated[0];
    },
    [state.direction, startWithOrder],
  );

  const drawFullShuffle = useCallback(
    (ids: string[], direction?: TurnDirection): string | null => {
      if (ids.length === 0) return null;
      const shuffled = shuffleIds(ids);
      const dir = direction ?? state.direction;
      startWithOrder(shuffled, 'full_shuffle', dir);
      return shuffled[0];
    },
    [state.direction, startWithOrder],
  );

  const setManualStart = useCallback(
    (ids: string[], startPlayerId: string, direction?: TurnDirection) => {
      if (ids.length === 0) return;
      const startIndex = ids.indexOf(startPlayerId);
      const rotated = startIndex === -1 ? [...ids] : rotateFromIndex(ids, startIndex);
      const dir = direction ?? state.direction;
      startWithOrder(rotated, 'manual', dir);
    },
    [state.direction, startWithOrder],
  );

  const nextTurn = useCallback(() => {
    setRawState((prevRaw) => {
      const prev = reconcileTurnOrder(prevRaw, activeIdsRef.current);
      if (prev.orderIds.length < 2) return prev;
      const found = findNextIndex(
        prev.orderIds,
        prev.currentIndex,
        new Set(prev.skippedIds),
        prev.direction,
        'next',
      );
      return {
        ...prev,
        currentIndex: found.index,
        round: found.wrapped ? prev.round + 1 : prev.round,
        skippedIds: found.clearSkips ? [] : prev.skippedIds,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const prevTurn = useCallback(() => {
    setRawState((prevRaw) => {
      const prev = reconcileTurnOrder(prevRaw, activeIdsRef.current);
      if (prev.orderIds.length < 2) return prev;
      const found = findNextIndex(
        prev.orderIds,
        prev.currentIndex,
        new Set(prev.skippedIds),
        prev.direction,
        'prev',
      );
      return {
        ...prev,
        currentIndex: found.index,
        round: found.wrapped ? Math.max(1, prev.round - 1) : prev.round,
        skippedIds: found.clearSkips ? [] : prev.skippedIds,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const jumpToPlayer = useCallback((playerId: string) => {
    setRawState((prevRaw) => {
      const prev = reconcileTurnOrder(prevRaw, activeIdsRef.current);
      const idx = prev.orderIds.indexOf(playerId);
      if (idx === -1) return prev;
      return {
        ...prev,
        currentIndex: idx,
        skippedIds: prev.skippedIds.filter((id) => id !== playerId),
        updatedAt: Date.now(),
      };
    });
  }, []);

  const toggleDirection = useCallback(() => {
    setRawState((prevRaw) => {
      const prev = reconcileTurnOrder(prevRaw, activeIdsRef.current);
      return {
        ...prev,
        direction: prev.direction === 'clockwise' ? 'counterclockwise' : 'clockwise',
        updatedAt: Date.now(),
      };
    });
  }, []);

  const setDirection = useCallback((direction: TurnDirection) => {
    setRawState((prevRaw) => {
      const prev = reconcileTurnOrder(prevRaw, activeIdsRef.current);
      return {
        ...prev,
        direction,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const toggleSkipPlayer = useCallback((playerId: string) => {
    setRawState((prevRaw) => {
      const prev = reconcileTurnOrder(prevRaw, activeIdsRef.current);
      if (!prev.orderIds.includes(playerId)) return prev;
      const isCurrentlySkipped = prev.skippedIds.includes(playerId);
      if (isCurrentlySkipped) {
        return {
          ...prev,
          skippedIds: prev.skippedIds.filter((id) => id !== playerId),
          updatedAt: Date.now(),
        };
      }

      const nextSkipped = [...prev.skippedIds, playerId];
      if (prev.orderIds[prev.currentIndex] === playerId) {
        const found = findNextIndex(
          prev.orderIds,
          prev.currentIndex,
          new Set(nextSkipped),
          prev.direction,
          'next',
        );
        return {
          ...prev,
          currentIndex: found.index,
          round: found.wrapped ? prev.round + 1 : prev.round,
          skippedIds: found.clearSkips ? [] : nextSkipped,
          updatedAt: Date.now(),
        };
      }

      return {
        ...prev,
        skippedIds: nextSkipped,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const appendMissingPlayers = useCallback((ids: string[]) => {
    setRawState((prevRaw) => {
      const prev = reconcileTurnOrder(prevRaw, activeIdsRef.current);
      if (prev.orderIds.length === 0) return prev;
      const existing = new Set(prev.orderIds);
      const additions = ids.filter((id) => !existing.has(id));
      if (additions.length === 0) return prev;
      return {
        ...prev,
        orderIds: [...prev.orderIds, ...additions],
        updatedAt: Date.now(),
      };
    });
  }, []);

  const resetTurnOrder = useCallback(() => {
    setRawState((prev) => ({
      ...EMPTY_TURN_ORDER,
      direction: prev.direction,
    }));
  }, []);

  const value = useMemo<TurnOrderContextValue>(
    () => ({
      state,
      hasActiveOrder,
      currentPlayerId,
      nextPlayerId,
      untrackedActiveIds,
      drawRandomStart,
      drawFullShuffle,
      setManualStart,
      nextTurn,
      prevTurn,
      jumpToPlayer,
      toggleDirection,
      setDirection,
      toggleSkipPlayer,
      appendMissingPlayers,
      resetTurnOrder,
    }),
    [
      state,
      hasActiveOrder,
      currentPlayerId,
      nextPlayerId,
      untrackedActiveIds,
      drawRandomStart,
      drawFullShuffle,
      setManualStart,
      nextTurn,
      prevTurn,
      jumpToPlayer,
      toggleDirection,
      setDirection,
      toggleSkipPlayer,
      appendMissingPlayers,
      resetTurnOrder,
    ],
  );

  return <TurnOrderContext.Provider value={value}>{children}</TurnOrderContext.Provider>;
}

export function useTurnOrder(): TurnOrderContextValue {
  const ctx = useContext(TurnOrderContext);
  if (!ctx) {
    throw new Error('useTurnOrder must be used inside TurnOrderProvider');
  }
  return ctx;
}
