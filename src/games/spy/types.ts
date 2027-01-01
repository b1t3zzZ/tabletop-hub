import type { RevealMode } from '../../engine/passDevice/PassDeviceGuard.tsx';
import type { VoteMode } from '../../engine/voting/votingLogic.ts';

export type SpyPackId = 'everyday' | 'travel' | 'culture' | 'adventure';

export interface SpyPackMeta {
  id: SpyPackId;
  label: string;
}

export interface SpyLocation {
  id: string;
  title: string;
  pack: SpyPackId;
  roles: readonly string[];
}

export interface SpyConfig {
  spyCount: number;
  enabledPacks: SpyPackId[];
  showRoles: boolean;
  spiesKnowEachOther: boolean;
  voteMode: VoteMode;
  timerSeconds: number;
  revealMode: RevealMode;
}

export interface SpyPlayerState {
  id: string;
  name: string;
  color: string;
  isSpy: boolean;
  role: string | null;
}

export type SpyPhase = 'deal' | 'play' | 'vote' | 'spy_guess' | 'results';

export type SpyWinner = 'town' | 'spy' | null;

export interface SpyGameState {
  config: SpyConfig;
  phase: SpyPhase;
  location: SpyLocation;
  activeLocationIds: string[];
  players: SpyPlayerState[];
  dealIndex: number;
  firstPlayerId: string;
  crossedOutLocationIds: string[];
  caughtSpyId: string | null;
  votedOutPlayerId: string | null;
  spyGuessedLocationId: string | null;
  winner: SpyWinner;
  winnerReason: string;
}
