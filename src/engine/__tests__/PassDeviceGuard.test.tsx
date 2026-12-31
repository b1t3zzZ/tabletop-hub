import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioProvider } from '../audioContext.tsx';
import { PassDeviceGuard } from '../passDevice/PassDeviceGuard.tsx';

function renderWithAudio(ui: React.ReactNode) {
  return render(<AudioProvider>{ui}</AudioProvider>);
}

describe('PassDeviceGuard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('never mounts secret content while locked and re-locks immediately when stepKey changes', () => {
    const onComplete = vi.fn();
    const { rerender } = renderWithAudio(
      <PassDeviceGuard stepKey="step-1" playerName="Мама" onComplete={onComplete}>
        {() => <div>СЕКРЕТ_МАМЫ</div>}
      </PassDeviceGuard>,
    );

    expect(screen.queryByText('СЕКРЕТ_МАМЫ')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Я Мама/i }));
    expect(screen.getByText('СЕКРЕТ_МАМЫ')).toBeInTheDocument();

    // Changing stepKey for next player immediately re-locks!
    rerender(
      <AudioProvider>
        <PassDeviceGuard stepKey="step-2" playerName="Папа" onComplete={onComplete}>
          {() => <div>СЕКРЕТ_ПАПЫ</div>}
        </PassDeviceGuard>
      </AudioProvider>,
    );

    expect(screen.queryByText('СЕКРЕТ_МАМЫ')).not.toBeInTheDocument();
    expect(screen.queryByText('СЕКРЕТ_ПАПЫ')).not.toBeInTheDocument();
    expect(screen.getByText('Папа')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Я Папа/i }));
    expect(screen.getByText('СЕКРЕТ_ПАПЫ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Скрыть и передать дальше/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('СЕКРЕТ_ПАПЫ')).not.toBeInTheDocument();
  });

  it('supports hold-to-reveal mode canceling on early release and unlocking via hold or keyboard', () => {
    renderWithAudio(
      <PassDeviceGuard
        stepKey="hold-1"
        playerName="Аня"
        revealMode="hold"
        onComplete={() => {}}
      >
        {() => <div>СЕКРЕТ_АНИ</div>}
      </PassDeviceGuard>,
    );

    const btn = screen.getByRole('button', { name: /Удерживайте/i });

    // Release too early -> stays locked
    fireEvent.pointerDown(btn);
    act(() => vi.advanceTimersByTime(200));
    fireEvent.pointerUp(btn);
    act(() => vi.advanceTimersByTime(400));
    expect(screen.queryByText('СЕКРЕТ_АНИ')).not.toBeInTheDocument();

    // Full hold -> unlocks
    fireEvent.pointerDown(btn);
    act(() => vi.advanceTimersByTime(500));
    expect(screen.getByText('СЕКРЕТ_АНИ')).toBeInTheDocument();
  });

  it('allows keyboard activation on hold button for accessibility', () => {
    renderWithAudio(
      <PassDeviceGuard
        stepKey="kb-1"
        playerName="Максим"
        revealMode="hold"
        onComplete={() => {}}
      >
        {() => <div>СЕКРЕТ_МАКСИМА</div>}
      </PassDeviceGuard>,
    );

    const btn = screen.getByRole('button', { name: /Удерживайте/i });
    fireEvent.keyDown(btn, { key: 'Enter' });
    expect(screen.getByText('СЕКРЕТ_МАКСИМА')).toBeInTheDocument();
  });
});
