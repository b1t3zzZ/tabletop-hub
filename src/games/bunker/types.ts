import type { RevealMode } from '../../engine/passDevice/PassDeviceGuard.tsx';
import type { VoteMode } from '../../engine/voting/votingLogic.ts';

export type TraitCategory =
  | 'profession'
  | 'biology'
  | 'health'
  | 'hobby'
  | 'phobia'
  | 'baggage'
  | 'fact';

export const TRAIT_ORDER: readonly TraitCategory[] = [
  'profession',
  'biology',
  'health',
  'hobby',
  'phobia',
  'baggage',
  'fact',
];

export const TRAIT_LABELS: Record<TraitCategory, string> = {
  profession: 'Профессия',
  biology: 'Биология',
  health: 'Здоровье',
  hobby: 'Хобби',
  phobia: 'Фобия',
  baggage: 'Багаж',
  fact: 'Факт',
};

export interface BunkerTrait {
  category: TraitCategory;
  value: string;
  revealed: boolean;
  revealedRound: number | null;
}

export type ActionCardType =
  | 'immunity'
  | 'share_immunity'
  | 'heal'
  | 'calm_phobia'
  | 'reroll_profession'
  | 'swap_baggage'
  | 'swap_profession'
  | 'force_reveal'
  | 'scout_bunker'
  | 'reroll_target_baggage';

export type ActionCardTargetMode = 'none' | 'other' | 'self_or_other' | 'other_hidden_trait';

export interface ActionCardDef {
  type: ActionCardType;
  title: string;
  shortEffect: string;
  targetMode: ActionCardTargetMode;
}

export interface PlayerActionCard {
  instanceId: string;
  type: ActionCardType;
  used: boolean;
  usedRound: number | null;
}

export interface CatastropheCard {
  id: string;
  title: string;
  duration: string;
  surface: string;
  summary: string;
}

export type BunkerConditionGroup = 'shelter' | 'supplies' | 'equipment' | 'quirk';

export const CONDITION_GROUP_LABELS: Record<BunkerConditionGroup, string> = {
  shelter: 'Убежище',
  supplies: 'Запасы',
  equipment: 'Техника',
  quirk: 'Особенность',
};

export interface BunkerConditionCard {
  id: string;
  group: BunkerConditionGroup;
  title: string;
  detail: string;
  revealed: boolean;
  revealedRound: number | null;
}

export interface BunkerRoundSpec {
  round: number;
  traitsToReveal: number;
  requireProfession: boolean;
  hasVote: boolean;
  isOvertime?: boolean;
}

export interface BunkerPlayer {
  id: string;
  name: string;
  color: string;
  alive: boolean;
  exiledRound: number | null;
  traits: Record<TraitCategory, BunkerTrait>;
  actionCards: PlayerActionCard[];
  immuneRound: number | null;
}

export interface BunkerConfig {
  bunkerSlots: number;
  actionCardsPerPlayer: 0 | 1 | 2;
  voteMode: VoteMode;
  timerSeconds: number;
  revealMode: RevealMode;
  firstRoundNoExile: boolean;
}

export interface BunkerLogEntry {
  id: string;
  label: string;
  detail: string;
}

export type BunkerPhase = 'briefing' | 'table' | 'vote' | 'verdict' | 'results';

export interface BunkerGameState {
  config: BunkerConfig;
  phase: BunkerPhase;
  round: number;
  roundPlan: BunkerRoundSpec[];
  catastrophe: CatastropheCard;
  bunkerCards: BunkerConditionCard[];
  players: BunkerPlayer[];
  roundRevealsDone: Record<string, number>;
  lastBanner: string | null;
  lastVerdict: { eliminatedId: string | null; round: number } | null;
  log: BunkerLogEntry[];
  remainingPools: {
    profession: string[];
    baggage: string[];
  };
}
