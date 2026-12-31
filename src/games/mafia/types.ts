import type { RevealMode } from '../../engine/passDevice/PassDeviceGuard.tsx';
import type { VoteMode } from '../../engine/voting/votingLogic.ts';

export type MafiaVariant = 'classic' | 'one_night';

export type MafiaHostMode = 'auto_voice' | 'auto_silent' | 'live';

export type ClassicRoleId =
  | 'civilian'
  | 'mafia'
  | 'don'
  | 'sheriff'
  | 'doctor'
  | 'bodyguard';

export type OneNightRoleId =
  | 'civilian'
  | 'mafia'
  | 'sheriff'
  | 'scout'
  | 'trickster'
  | 'insomniac';

export type MafiaRoleId = ClassicRoleId | OneNightRoleId;

export interface MafiaConfig {
  variant: MafiaVariant;
  hostMode: MafiaHostMode;
  liveHostPlayerId: string | null;
  voteMode: VoteMode;
  timerSeconds: number;
  revealMode: RevealMode;
  revealRoleOnElimination: boolean;
  // Classic options
  mafiaCount: number;
  includeSheriff: boolean;
  includeDoctor: boolean;
  doctorCanHealSelf: boolean;
  includeDon: boolean;
  includeBodyguard: boolean;
  // One Night options
  oneNightMafiaCount: number;
  includeOneNightSheriff: boolean;
  includeScout: boolean;
  includeTrickster: boolean;
  includeInsomniac: boolean;
}

export interface MafiaPlayerState {
  id: string;
  name: string;
  color: string;
  initialRole: MafiaRoleId;
  currentRole: MafiaRoleId;
  alive: boolean;
  eliminatedOn?: string;
}

export interface ClassicNightActions {
  mafiaTargetId: string | null;
  donCheckId: string | null;
  sheriffCheckId: string | null;
  doctorHealId: string | null;
  bodyguardProtectId: string | null;
}

export interface MafiaLogItem {
  id: string;
  label: string;
  detail: string;
}

export type MafiaPhase =
  | 'deal'
  | 'night'
  | 'morning'
  | 'day_discuss'
  | 'day_vote'
  | 'day_verdict'
  | 'game_over';

export type MafiaWinner = 'town' | 'mafia' | 'town_no_mafia' | null;

export interface MafiaGameState {
  config: MafiaConfig;
  phase: MafiaPhase;
  round: number;
  players: MafiaPlayerState[];
  centerCards: MafiaRoleId[];
  dealIndex: number;
  lastDoctorTargetId: string | null;
  lastMorningSummary: { killedId: string | null; saved: boolean } | null;
  lastDayVerdict: { eliminatedId: string | null; role: MafiaRoleId | null } | null;
  winner: MafiaWinner;
  winnerReason: string;
  log: MafiaLogItem[];
}
