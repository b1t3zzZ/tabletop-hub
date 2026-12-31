import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Player } from '../../core/types.ts';
import { AudioProvider } from '../audioContext.tsx';
import { VotingFlow } from '../voting/VotingFlow.tsx';
import type { VotingSnapshot } from '../voting/VotingFlow.tsx';

const PLAYERS: Player[] = [
  { id: 'p1', name: 'Мама', color: '#D98245', active: true, createdAt: 1 },
  { id: 'p2', name: 'Папа', color: '#7FA384', active: true, createdAt: 2 },
  { id: 'p3', name: 'Аня', color: '#C9A45C', active: true, createdAt: 3 },
  { id: 'p4', name: 'Максим', color: '#5FA49A', active: true, createdAt: 4 },
];

describe('VotingFlow', () => {
  it('runs a 4-player secret vote with immunity, produces a 2-2 tie, and resolves via runoff', () => {
    const onComplete = vi.fn();
    render(
      <AudioProvider>
        <VotingFlow
          candidates={PLAYERS.map((player) => ({
            player,
            immune: player.id === 'p1',
            immuneReason: 'Иммунитет',
          }))}
          voters={PLAYERS}
          initialMode="secret"
          onComplete={onComplete}
        />
      </AudioProvider>,
    );

    const castSecret = (voterName: string, targetName: string, checkImmune = true) => {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`Я ${voterName}`, 'i') }));
      // Verify immune player Мама is disabled for everyone else in round 1
      if (checkImmune && voterName !== 'Мама') {
        const mamaBtn = screen.getByRole('radio', { name: /Мама/i });
        expect(mamaBtn).toBeDisabled();
      }
      fireEvent.click(screen.getByRole('radio', { name: new RegExp(targetName, 'i') }));
      fireEvent.click(screen.getByRole('button', { name: /Подтвердить/i }));
    };

    // 2 votes for Папа, 2 votes for Аня -> 2-2 tie!
    castSecret('Мама', 'Папа');
    castSecret('Папа', 'Аня');
    castSecret('Аня', 'Папа');
    castSecret('Максим', 'Аня');

    expect(screen.getByText(/Голоса разделились поровну/i)).toBeInTheDocument();

    // Launch runoff among tied leaders (Папа vs Аня)
    fireEvent.click(screen.getByRole('button', { name: /Переголосовать среди лидеров/i }));

    // Runoff: 3 votes for Папа, 1 for Аня
    castSecret('Мама', 'Папа', false);
    castSecret('Папа', 'Аня', false);
    castSecret('Аня', 'Папа', false);
    castSecret('Максим', 'Папа', false);

    expect(screen.getByText(/Выбывает Папа/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Подтвердить итог/i }));
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'eliminated', eliminatedId: 'p2', round: 2 }),
    );
  });

  it('supports live voting with hand tally (+/-) and restores saved mid-vote snapshot', () => {
    const saved: VotingSnapshot = {
      mode: 'secret',
      liveSubMode: 'direct',
      round: 1,
      candidateIds: ['p1', 'p2', 'p3', 'p4'],
      ballots: [
        { voterId: 'p1', targetId: 'p2' },
        { voterId: 'p2', targetId: 'p3' },
      ],
      stepIndex: 2,
      liveCounts: {},
      liveAbstainCount: 0,
      directSelectedId: undefined,
      phase: 'voting',
    };

    const { unmount } = render(
      <AudioProvider>
        <VotingFlow
          candidates={PLAYERS.map((player) => ({ player }))}
          voters={PLAYERS}
          persistedState={saved}
        />
      </AudioProvider>,
    );

    // Resumes straight at voter #3 (Аня) behind PassDeviceGuard
    expect(screen.getByText('Голос 3 из 4')).toBeInTheDocument();
    expect(screen.getByText('Аня')).toBeInTheDocument();
    unmount();

    // Live tally (+/-)
    render(
      <AudioProvider>
        <VotingFlow
          candidates={PLAYERS.slice(0, 3).map((player) => ({ player }))}
          voters={PLAYERS.slice(0, 3)}
          initialMode="live"
        />
      </AudioProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Счётчик рук/i }));
    fireEvent.click(screen.getByRole('button', { name: /Плюс голос для Аня/i }));
    fireEvent.click(screen.getByRole('button', { name: /Плюс голос для Аня/i }));
    fireEvent.click(screen.getByRole('button', { name: /Плюс голос для Папа/i }));
    fireEvent.click(screen.getByRole('button', { name: /Подвести итоги/i }));
    expect(screen.getByText(/Выбывает Аня/i)).toBeInTheDocument();
  });

  it('transitions gracefully to results when voters shrink below persisted stepIndex', () => {
    const saved: VotingSnapshot = {
      mode: 'secret',
      liveSubMode: 'direct',
      round: 1,
      candidateIds: ['p1', 'p2', 'p3'],
      ballots: [
        { voterId: 'p1', targetId: 'p3' },
        { voterId: 'p2', targetId: 'p3' },
      ],
      stepIndex: 3,
      liveCounts: {},
      liveAbstainCount: 0,
      directSelectedId: undefined,
      phase: 'voting',
    };

    render(
      <AudioProvider>
        <VotingFlow
          candidates={PLAYERS.slice(0, 3).map((player) => ({ player }))}
          voters={PLAYERS.slice(0, 2)}
          persistedState={saved}
        />
      </AudioProvider>,
    );

    expect(screen.getByText(/Выбывает Аня/i)).toBeInTheDocument();
  });
});
