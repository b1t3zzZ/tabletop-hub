import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { createId, readStorage, STORAGE_KEYS, writeStorage } from '../core/storage.ts';
import type { ActionResult, DeletedPlayerSnapshot, Player, PlayerGroup } from '../core/types.ts';

export const MAX_PLAYER_NAME_LENGTH = 24;
export const MAX_GROUP_NAME_LENGTH = 28;

export const AVATAR_COLORS = [
  '#D98245',
  '#7FA384',
  '#C9A45C',
  '#5FA49A',
  '#C77B72',
  '#8C9CC0',
  '#C29D6F',
  '#96A86E',
] as const;

export const FAMILY_QUICK_NAMES = [
  'Мама',
  'Папа',
  'Брат',
  'Сестра',
  'Бабушка',
  'Дедушка',
] as const;

function isValidPlayer(value: unknown): value is Player {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.color === 'string' &&
    typeof item.active === 'boolean' &&
    typeof item.createdAt === 'number'
  );
}

function isPlayerArray(value: unknown): value is Player[] {
  return Array.isArray(value) && value.every(isValidPlayer);
}

function isValidGroup(value: unknown): value is PlayerGroup {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    Array.isArray(item.playerIds) &&
    item.playerIds.every((id) => typeof id === 'string') &&
    typeof item.createdAt === 'number'
  );
}

function isGroupArray(value: unknown): value is PlayerGroup[] {
  return Array.isArray(value) && value.every(isValidGroup);
}

function pickNextColor(existing: Player[]): string {
  const counts = new Map<string, number>();
  for (const c of AVATAR_COLORS) counts.set(c, 0);
  for (const p of existing) {
    if (counts.has(p.color)) {
      counts.set(p.color, (counts.get(p.color) ?? 0) + 1);
    }
  }
  let chosen: string = AVATAR_COLORS[0];
  let minCount = Infinity;
  for (const c of AVATAR_COLORS) {
    const count = counts.get(c) ?? 0;
    if (count < minCount) {
      minCount = count;
      chosen = c;
    }
  }
  return chosen;
}

function normalizeName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function validatePlayerName(
  rawName: string,
  players: Player[],
  ignoreId?: string,
): { ok: true; name: string } | { ok: false; error: string } {
  const name = normalizeName(rawName);
  if (!name) {
    return { ok: false, error: 'Введите имя участника.' };
  }
  if (name.length > MAX_PLAYER_NAME_LENGTH) {
    return {
      ok: false,
      error: `Имя должно быть не длиннее ${MAX_PLAYER_NAME_LENGTH} символов.`,
    };
  }
  const lower = name.toLocaleLowerCase('ru');
  const duplicate = players.some(
    (p) => p.id !== ignoreId && p.name.toLocaleLowerCase('ru') === lower,
  );
  if (duplicate) {
    return { ok: false, error: 'Участник с таким именем уже есть.' };
  }
  return { ok: true, name };
}

function fisherYates<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface PlayersContextValue {
  players: Player[];
  activePlayers: Player[];
  inactivePlayers: Player[];
  groups: PlayerGroup[];
  addPlayer: (rawName: string) => ActionResult<Player>;
  renamePlayer: (id: string, rawName: string) => ActionResult<Player>;
  togglePlayerActive: (id: string) => void;
  movePlayer: (id: string, direction: 'up' | 'down') => void;
  shuffleActiveSeating: () => void;
  deletePlayer: (id: string) => DeletedPlayerSnapshot | null;
  restorePlayer: (snapshot: DeletedPlayerSnapshot) => void;
  saveGroup: (rawName: string) => ActionResult<PlayerGroup>;
  loadGroup: (groupId: string) => ActionResult<{ count: number }>;
  deleteGroup: (groupId: string) => void;
}

const PlayersContext = createContext<PlayersContextValue | null>(null);

export function PlayersProvider({ children }: { children: ReactNode }) {
  const [players, setPlayers] = useState<Player[]>(() =>
    readStorage<Player[]>(STORAGE_KEYS.players, [], isPlayerArray),
  );
  const [groups, setGroups] = useState<PlayerGroup[]>(() =>
    readStorage<PlayerGroup[]>(STORAGE_KEYS.groups, [], isGroupArray),
  );

  useEffect(() => {
    writeStorage(STORAGE_KEYS.players, players);
  }, [players]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.groups, groups);
  }, [groups]);

  const activePlayers = useMemo(() => players.filter((p) => p.active), [players]);
  const inactivePlayers = useMemo(() => players.filter((p) => !p.active), [players]);

  const addPlayer = useCallback(
    (rawName: string): ActionResult<Player> => {
      const check = validatePlayerName(rawName, players);
      if (!check.ok) {
        return { ok: false, error: check.error };
      }
      const newPlayer: Player = {
        id: createId('pl'),
        name: check.name,
        color: pickNextColor(players),
        active: true,
        createdAt: Date.now(),
      };
      setPlayers((prev) => [...prev, newPlayer]);
      return { ok: true, data: newPlayer };
    },
    [players],
  );

  const renamePlayer = useCallback(
    (id: string, rawName: string): ActionResult<Player> => {
      const existing = players.find((p) => p.id === id);
      if (!existing) {
        return { ok: false, error: 'Участник не найден.' };
      }
      const check = validatePlayerName(rawName, players, id);
      if (!check.ok) {
        return { ok: false, error: check.error };
      }
      const updated: Player = { ...existing, name: check.name };
      setPlayers((prev) => prev.map((p) => (p.id === id ? updated : p)));
      return { ok: true, data: updated };
    },
    [players],
  );

  const togglePlayerActive = useCallback((id: string) => {
    setPlayers((prev) =>
      prev.map((p) => (p.id === id ? { ...p, active: !p.active } : p)),
    );
  }, []);

  const movePlayer = useCallback((id: string, direction: 'up' | 'down') => {
    setPlayers((prev) => {
      const target = prev.find((p) => p.id === id);
      if (!target) return prev;

      const sameBucketIndices: number[] = [];
      prev.forEach((p, idx) => {
        if (p.active === target.active) {
          sameBucketIndices.push(idx);
        }
      });

      const posInBucket = sameBucketIndices.findIndex((idx) => prev[idx].id === id);
      if (posInBucket === -1) return prev;

      const swapPosInBucket = direction === 'up' ? posInBucket - 1 : posInBucket + 1;
      if (swapPosInBucket < 0 || swapPosInBucket >= sameBucketIndices.length) {
        return prev;
      }

      const idxA = sameBucketIndices[posInBucket];
      const idxB = sameBucketIndices[swapPosInBucket];
      const next = [...prev];
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      return next;
    });
  }, []);

  const shuffleActiveSeating = useCallback(() => {
    setPlayers((prev) => {
      const active = prev.filter((p) => p.active);
      if (active.length < 2) return prev;
      let shuffled = fisherYates(active);
      // Avoid accidental no-op when there are >= 2 players
      if (shuffled.every((p, i) => p.id === active[i].id)) {
        shuffled = [...active.slice(1), active[0]];
      }
      let cursor = 0;
      return prev.map((p) => (p.active ? shuffled[cursor++] : p));
    });
  }, []);

  const deletePlayer = useCallback(
    (id: string): DeletedPlayerSnapshot | null => {
      const index = players.findIndex((p) => p.id === id);
      if (index === -1) return null;
      const player = players[index];
      const groupIds = groups
        .filter((g) => g.playerIds.includes(id))
        .map((g) => g.id);

      setPlayers((prev) => prev.filter((p) => p.id !== id));
      if (groupIds.length > 0) {
        setGroups((prev) =>
          prev.map((g) =>
            g.playerIds.includes(id)
              ? { ...g, playerIds: g.playerIds.filter((pid) => pid !== id) }
              : g,
          ),
        );
      }

      return { player, index, groupIds };
    },
    [players, groups],
  );

  const restorePlayer = useCallback((snapshot: DeletedPlayerSnapshot) => {
    setPlayers((prev) => {
      if (prev.some((p) => p.id === snapshot.player.id)) return prev;
      const next = [...prev];
      const insertAt = Math.min(Math.max(0, snapshot.index), next.length);
      next.splice(insertAt, 0, snapshot.player);
      return next;
    });
    if (snapshot.groupIds.length > 0) {
      setGroups((prev) =>
        prev.map((g) =>
          snapshot.groupIds.includes(g.id) && !g.playerIds.includes(snapshot.player.id)
            ? { ...g, playerIds: [...g.playerIds, snapshot.player.id] }
            : g,
        ),
      );
    }
  }, []);

  const saveGroup = useCallback(
    (rawName: string): ActionResult<PlayerGroup> => {
      const name = normalizeName(rawName);
      if (!name) {
        return { ok: false, error: 'Введите название компании.' };
      }
      if (name.length > MAX_GROUP_NAME_LENGTH) {
        return {
          ok: false,
          error: `Название должно быть не длиннее ${MAX_GROUP_NAME_LENGTH} символов.`,
        };
      }
      const currentActiveIds = players.filter((p) => p.active).map((p) => p.id);
      if (currentActiveIds.length === 0) {
        return { ok: false, error: 'Сначала посадите за стол хотя бы одного участника.' };
      }
      const existing = groups.find(
        (g) => g.name.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'),
      );
      if (existing) {
        const updated: PlayerGroup = { ...existing, name, playerIds: currentActiveIds };
        setGroups((prev) => prev.map((g) => (g.id === existing.id ? updated : g)));
        return { ok: true, data: updated };
      }
      const group: PlayerGroup = {
        id: createId('grp'),
        name,
        playerIds: currentActiveIds,
        createdAt: Date.now(),
      };
      setGroups((prev) => [...prev, group]);
      return { ok: true, data: group };
    },
    [players, groups],
  );

  const loadGroup = useCallback(
    (groupId: string): ActionResult<{ count: number }> => {
      const group = groups.find((g) => g.id === groupId);
      if (!group) {
        return { ok: false, error: 'Компания не найдена.' };
      }
      const playerMap = new Map(players.map((p) => [p.id, p]));
      const orderedActive: Player[] = [];
      const seen = new Set<string>();
      for (const pid of group.playerIds) {
        const p = playerMap.get(pid);
        if (p && !seen.has(pid)) {
          orderedActive.push({ ...p, active: true });
          seen.add(pid);
        }
      }
      if (orderedActive.length === 0) {
        return { ok: false, error: 'В этой компании не осталось сохранённых участников.' };
      }
      const restInactive = players
        .filter((p) => !seen.has(p.id))
        .map((p) => ({ ...p, active: false }));
      setPlayers([...orderedActive, ...restInactive]);
      return { ok: true, data: { count: orderedActive.length } };
    },
    [players, groups],
  );

  const deleteGroup = useCallback((groupId: string) => {
    setGroups((prev) => prev.filter((g) => g.id !== groupId));
  }, []);

  const value = useMemo<PlayersContextValue>(
    () => ({
      players,
      activePlayers,
      inactivePlayers,
      groups,
      addPlayer,
      renamePlayer,
      togglePlayerActive,
      movePlayer,
      shuffleActiveSeating,
      deletePlayer,
      restorePlayer,
      saveGroup,
      loadGroup,
      deleteGroup,
    }),
    [
      players,
      activePlayers,
      inactivePlayers,
      groups,
      addPlayer,
      renamePlayer,
      togglePlayerActive,
      movePlayer,
      shuffleActiveSeating,
      deletePlayer,
      restorePlayer,
      saveGroup,
      loadGroup,
      deleteGroup,
    ],
  );

  return <PlayersContext.Provider value={value}>{children}</PlayersContext.Provider>;
}

export function usePlayers(): PlayersContextValue {
  const ctx = useContext(PlayersContext);
  if (!ctx) {
    throw new Error('usePlayers must be used inside PlayersProvider');
  }
  return ctx;
}
