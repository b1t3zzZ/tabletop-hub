import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Player } from '../../../core/types.ts';
import { AudioProvider } from '../../../engine/audioContext.tsx';
import { getDefaultMafiaConfig } from '../mafiaEngine.ts';
import { MafiaSetupScreen } from '../MafiaSetupScreen.tsx';

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Игрок ${idx + 1}`,
    color: '#d98245',
    active: true,
    createdAt: idx,
  }));
}

function Harness({ count }: { count: number }) {
  const players = makePlayers(count);
  const [config, setConfig] = useState(() => getDefaultMafiaConfig(count));
  return (
    <AudioProvider>
      <MafiaSetupScreen
        config={config}
        activePlayers={players}
        onChange={setConfig}
        onOpenPlayers={vi.fn()}
        onStart={vi.fn()}
      />
    </AudioProvider>
  );
}

describe('MafiaSetupScreen role picker', () => {
  it('toggles Classic roles and updates civilian deck counter live', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness count={5} />);

    const civCount = () => container.querySelector('#mafia-civilian-count')?.textContent;
    const sheriffBtn = container.querySelector('#mafia-role-sheriff') as HTMLButtonElement;
    const doctorBtn = container.querySelector('#mafia-role-doctor') as HTMLButtonElement;
    const donBtn = container.querySelector('#mafia-role-don') as HTMLButtonElement;
    const bodyguardBtn = container.querySelector('#mafia-role-bodyguard') as HTMLButtonElement;
    const mafiaPlus = container.querySelector('#mafia-role-mafia-plus') as HTMLButtonElement;

    // 5 players default: 1 Mafia + Sheriff + Doctor = 2 civilians
    expect(civCount()).toBe('×2');
    expect(sheriffBtn).toHaveAttribute('aria-pressed', 'true');
    expect(doctorBtn).toHaveAttribute('aria-pressed', 'true');
    expect(donBtn).toHaveAttribute('aria-pressed', 'false');
    expect(bodyguardBtn).toHaveAttribute('aria-pressed', 'false');
    // For 5 players, maxMafia is 1 so + must be disabled
    expect(mafiaPlus).toBeDisabled();

    await user.click(bodyguardBtn);
    expect(bodyguardBtn).toHaveAttribute('aria-pressed', 'true');
    expect(civCount()).toBe('×1');

    // Don replaces regular mafia slot when mafiaCount is 1
    await user.click(donBtn);
    expect(donBtn).toHaveAttribute('aria-pressed', 'true');
    expect(civCount()).toBe('×1');
    expect(screen.getByText('Включая Дона · ночью выбирают цель')).toBeInTheDocument();

    await user.click(sheriffBtn);
    expect(sheriffBtn).toHaveAttribute('aria-pressed', 'false');
    expect(civCount()).toBe('×2');
  });

  it('bounds Mafia stepper for 6 players (1..2)', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness count={6} />);

    const countEl = container.querySelector('#mafia-role-mafia-count');
    const minusBtn = container.querySelector('#mafia-role-mafia-minus') as HTMLButtonElement;
    const plusBtn = container.querySelector('#mafia-role-mafia-plus') as HTMLButtonElement;

    // Default for 6 players is 2 Mafia (maxMafia = 2)
    expect(countEl?.textContent).toBe('2');
    expect(plusBtn).toBeDisabled();
    expect(minusBtn).not.toBeDisabled();

    await user.click(minusBtn);
    expect(countEl?.textContent).toBe('1');
    expect(minusBtn).toBeDisabled();
    expect(plusBtn).not.toBeDisabled();

    await user.click(plusBtn);
    expect(countEl?.textContent).toBe('2');
    expect(plusBtn).toBeDisabled();
  });

  it('switches to One Night role list with + 3 center cards counter', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness count={4} />);

    const oneNightBtn = container.querySelector('#mafia-variant-one-night') as HTMLButtonElement;
    await user.click(oneNightBtn);

    expect(container.querySelector('#mafia-deck-counter')?.textContent).toBe('4 + 3 в центре');
    expect(container.querySelector('#mafia-role-on-sheriff')).toBeInTheDocument();
    expect(container.querySelector('#mafia-role-on-scout')).toBeInTheDocument();
    expect(container.querySelector('#mafia-role-on-trickster')).toBeInTheDocument();
    expect(container.querySelector('#mafia-role-on-insomniac')).toBeInTheDocument();
  });

  it('shows voice check and speed cycle only in auto_voice mode', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness count={5} />);

    // Default 5p is auto_voice
    const testBtn = container.querySelector('#mafia-test-voice-btn') as HTMLButtonElement;
    const rateBtn = container.querySelector('#mafia-voice-rate-btn') as HTMLButtonElement;
    expect(testBtn).toBeInTheDocument();
    expect(rateBtn.textContent).toContain('0.95');

    await user.click(rateBtn);
    expect(rateBtn.textContent).toContain('1.1');
    await user.click(rateBtn);
    expect(rateBtn.textContent).toContain('0.85');
    await user.click(rateBtn);
    expect(rateBtn.textContent).toContain('0.95');

    await user.click(container.querySelector('#mafia-host-auto-silent') as HTMLButtonElement);
    expect(container.querySelector('#mafia-test-voice-btn')).not.toBeInTheDocument();
    expect(container.querySelector('#mafia-voice-rate-btn')).not.toBeInTheDocument();

    await user.click(container.querySelector('#mafia-host-live') as HTMLButtonElement);
    expect(container.querySelector('#mafia-test-voice-btn')).not.toBeInTheDocument();
  });
});
