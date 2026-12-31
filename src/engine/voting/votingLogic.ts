import type { Player } from '../../core/types.ts';

export type VoteMode = 'live' | 'secret';

export interface VoteCandidate {
  player: Player;
  immune?: boolean;
  immuneReason?: string;
}

export interface BallotRecord {
  voterId: string;
  targetId: string | null;
}

export interface VoteTallyItem {
  player: Player;
  votes: number;
  immune: boolean;
  immuneReason?: string;
}

export type VoteOutcome = 'eliminated' | 'tie' | 'no_elimination';

export interface VoteResolution {
  outcome: VoteOutcome;
  eliminatedId: string | null;
  tiedIds: string[];
  tally: VoteTallyItem[];
  abstainedCount: number;
  totalBallots: number;
  ignoredCount: number;
  mode: VoteMode;
  round: number;
}

export function tallyVotes(
  candidates: VoteCandidate[],
  ballots: BallotRecord[],
  options: { mode?: VoteMode; round?: number } = {},
): VoteResolution {
  const mode = options.mode ?? 'secret';
  const round = options.round ?? 1;

  // Deduplicate by voterId (last ballot wins)
  const deduped = new Map<string, string | null>();
  for (const b of ballots) {
    deduped.set(b.voterId, b.targetId);
  }

  const candidateMap = new Map<string, VoteCandidate>();
  const voteCounts = new Map<string, number>();
  for (const c of candidates) {
    candidateMap.set(c.player.id, c);
    voteCounts.set(c.player.id, 0);
  }

  let abstainedCount = 0;
  let ignoredCount = 0;

  for (const targetId of deduped.values()) {
    if (targetId === null) {
      abstainedCount += 1;
      continue;
    }
    const candidate = candidateMap.get(targetId);
    if (!candidate || candidate.immune) {
      ignoredCount += 1;
      continue;
    }
    voteCounts.set(targetId, (voteCounts.get(targetId) ?? 0) + 1);
  }

  const tally: VoteTallyItem[] = candidates
    .map((c) => ({
      player: c.player,
      votes: voteCounts.get(c.player.id) ?? 0,
      immune: Boolean(c.immune),
      immuneReason: c.immuneReason,
    }))
    .sort((a, b) => b.votes - a.votes);

  const highestVotes = tally[0]?.votes ?? 0;

  if (highestVotes <= 0) {
    return {
      outcome: 'no_elimination',
      eliminatedId: null,
      tiedIds: [],
      tally,
      abstainedCount,
      totalBallots: deduped.size,
      ignoredCount,
      mode,
      round,
    };
  }

  const leaders = tally.filter((item) => item.votes === highestVotes);
  if (leaders.length > 1) {
    return {
      outcome: 'tie',
      eliminatedId: null,
      tiedIds: leaders.map((l) => l.player.id),
      tally,
      abstainedCount,
      totalBallots: deduped.size,
      ignoredCount,
      mode,
      round,
    };
  }

  return {
    outcome: 'eliminated',
    eliminatedId: leaders[0].player.id,
    tiedIds: [],
    tally,
    abstainedCount,
    totalBallots: deduped.size,
    ignoredCount,
    mode,
    round,
  };
}
