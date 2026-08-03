export type GamePhase = 'playing' | 'game-over'
export type GameOverReason = 'out-of-fuel' | 'toppled'

export interface FailureSignals {
  fuelEmpty: boolean
  flipped: boolean
}

/**
 * Headless run-state latch.
 *
 * Physics and fuel own the failure facts; this class only turns those facts into a stable game
 * phase. Once a run ends it cannot silently resume because the car rolls downhill or a condition
 * clears — the player must explicitly restart.
 */
export class GameState {
  phase: GamePhase = 'playing'
  reason: GameOverReason | null = null

  get isPlaying(): boolean {
    return this.phase === 'playing'
  }

  /** Returns the reason only on the step that transitions into game over. */
  update(signals: FailureSignals): GameOverReason | null {
    if (!this.isPlaying) return null

    // A topple is the more specific visible event if both happen on the same fixed step.
    const reason: GameOverReason | null = signals.flipped
      ? 'toppled'
      : signals.fuelEmpty
        ? 'out-of-fuel'
        : null
    if (reason === null) return null

    this.phase = 'game-over'
    this.reason = reason
    return reason
  }

  restart(): void {
    this.phase = 'playing'
    this.reason = null
  }
}

