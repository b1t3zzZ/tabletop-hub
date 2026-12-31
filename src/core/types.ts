export type ThemeId = 'hub' | 'mafia' | 'bunker';

export type AppRoute = 'hub' | 'players' | 'tools' | 'gamePreview';

export type ToolTab = 'turnOrder' | 'timer' | 'voting' | 'voice';

export interface Player {
  id: string;
  name: string;
  color: string;
  active: boolean;
  createdAt: number;
}

export interface PlayerGroup {
  id: string;
  name: string;
  playerIds: string[];
  createdAt: number;
}

export type TurnDirection = 'clockwise' | 'counterclockwise';

export type TurnOrderMode = 'random_start' | 'full_shuffle' | 'manual';

export interface TurnOrderState {
  orderIds: string[];
  currentIndex: number;
  round: number;
  direction: TurnDirection;
  mode: TurnOrderMode;
  skippedIds: string[];
  updatedAt: number | null;
}

export interface GameDefinition {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  theme: ThemeId;
  minPlayers: number;
  recommendedMaxPlayers: number;
  durationLabel: string;
  tags: string[];
  status: 'ready' | 'planned';
  stageLabel?: string;
  highlights: string[];
}

export type ReadinessStatus = 'too_few' | 'optimal' | 'large_group';

export interface PlayerReadiness {
  status: ReadinessStatus;
  label: string;
  hint: string;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface DeletedPlayerSnapshot {
  player: Player;
  index: number;
  groupIds: string[];
}
