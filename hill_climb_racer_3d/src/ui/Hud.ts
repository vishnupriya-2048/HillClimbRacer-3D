import type { ObstacleKind } from '../obstacles/collision'
import type { GameOverReason } from '../core/GameState'

/** Everything the readout draws. Plain data, so `Game` does no DOM work of its own. */
export interface HudState {
  /** 0..1 of a full tank. */
  fuelFraction: number
  /** m/s. */
  speed: number
  /** Metres travelled. */
  distance: number
  difficulty: number
  /** Metres to the next fuel canister, or null if none is planned ahead. */
  nextFuelDistance: number | null
  /** Most recent collision, for the crash flash. Null before the first one. */
  lastCollision: ObstacleKind | null
  /** Monotonic count of distinct collisions — what actually triggers the flash. */
  collisionCount: number
}

/** Seconds a crash message stays up after a new collision. */
const CRASH_FLASH_SECONDS = 1.4

/**
 * The minimal in-game readout: fuel, speed, distance, difficulty.
 *
 * Deliberately **not** M6's HUD. There is no start screen, no game-over screen and no state
 * machine here — those are M6's, and building them now would pull that milestone forward. This
 * exists because fuel is the one mechanic in this slice that is invisible without it: a gauge is
 * the only way a human can judge in a browser whether the canisters arrive "challenging yet
 * playable", which is the acceptance criterion the user actually set.
 *
 * Speed is shown in km/h rather than the simulation's m/s, which means little to a player. The 2D
 * game did the same with `speed_kmh = speed * 15`, though that factor was a fudge for pixels per
 * frame; this is the real 3.6 conversion.
 */
export class Hud {
  private readonly root: HTMLDivElement
  private readonly fuelBar: HTMLDivElement
  private readonly fuelLabel: HTMLSpanElement
  private readonly speedLabel: HTMLSpanElement
  private readonly distanceLabel: HTMLSpanElement
  private readonly difficultyLabel: HTMLSpanElement
  private readonly nextFuelLabel: HTMLSpanElement
  private readonly crashLabel: HTMLDivElement
  private readonly gameOverOverlay: HTMLDivElement
  private readonly gameOverReason: HTMLParagraphElement
  private readonly gameOverDistance: HTMLParagraphElement

  /** Collision count the flash was last triggered on, so each new hit retriggers it. */
  private shownCollisionCount = 0
  private crashTimer = 0

  constructor(parent: HTMLElement = document.body, onRestart: () => void = () => undefined) {
    this.root = document.createElement('div')
    this.root.className = 'hud'

    const gauge = document.createElement('div')
    gauge.className = 'hud__gauge'
    this.fuelBar = document.createElement('div')
    this.fuelBar.className = 'hud__gauge-fill'
    gauge.appendChild(this.fuelBar)

    const readout = document.createElement('div')
    readout.className = 'hud__readout'
    this.fuelLabel = document.createElement('span')
    this.speedLabel = document.createElement('span')
    this.distanceLabel = document.createElement('span')
    this.difficultyLabel = document.createElement('span')
    this.nextFuelLabel = document.createElement('span')
    readout.append(
      this.fuelLabel,
      this.speedLabel,
      this.distanceLabel,
      this.difficultyLabel,
      this.nextFuelLabel,
    )

    this.crashLabel = document.createElement('div')
    this.crashLabel.className = 'hud__crash'

    this.root.append(gauge, readout, this.crashLabel)

    this.gameOverOverlay = document.createElement('div')
    this.gameOverOverlay.className = 'game-over'
    this.gameOverOverlay.hidden = true
    this.gameOverOverlay.setAttribute('role', 'dialog')
    this.gameOverOverlay.setAttribute('aria-modal', 'true')
    this.gameOverOverlay.setAttribute('aria-labelledby', 'game-over-title')

    const panel = document.createElement('div')
    panel.className = 'game-over__panel'
    const title = document.createElement('h1')
    title.id = 'game-over-title'
    title.textContent = 'GAME OVER'
    this.gameOverReason = document.createElement('p')
    this.gameOverReason.className = 'game-over__reason'
    this.gameOverDistance = document.createElement('p')
    this.gameOverDistance.className = 'game-over__distance'

    const restartButton = document.createElement('button')
    restartButton.type = 'button'
    restartButton.className = 'game-over__restart'
    restartButton.textContent = 'Restart'
    restartButton.addEventListener('click', onRestart)

    panel.append(title, this.gameOverReason, this.gameOverDistance, restartButton)
    this.gameOverOverlay.appendChild(panel)
    parent.append(this.root, this.gameOverOverlay)
  }

  update(state: HudState, dt: number): void {
    const percent = Math.max(0, Math.min(1, state.fuelFraction)) * 100
    this.fuelBar.style.width = `${percent.toFixed(1)}%`
    // Colour is the actual warning channel — a bar that only shrinks is easy to miss while the
    // player is watching the terrain rather than the corner of the screen.
    this.fuelBar.dataset.level = percent < 15 ? 'critical' : percent < 35 ? 'low' : 'ok'

    this.fuelLabel.textContent = `FUEL ${percent.toFixed(0)}%`
    this.speedLabel.textContent = `${(state.speed * 3.6).toFixed(0)} km/h`
    this.distanceLabel.textContent = `${state.distance.toFixed(0)} m`
    this.difficultyLabel.textContent = `LVL ${state.difficulty.toFixed(1)}`
    this.nextFuelLabel.textContent =
      state.nextFuelDistance === null ? '' : `⛽ ${state.nextFuelDistance.toFixed(0)} m`

    this.updateCrashFlash(state, dt)
  }

  showGameOver(reason: GameOverReason, distance: number): void {
    this.gameOverReason.textContent =
      reason === 'out-of-fuel' ? 'Out of fuel' : 'The car toppled over'
    this.gameOverDistance.textContent = `Distance: ${Math.max(0, distance).toFixed(0)} m`
    this.gameOverOverlay.hidden = false

    // Move keyboard focus to the only useful action. requestAnimationFrame is unnecessary here:
    // removing `hidden` makes the button focusable synchronously.
    const button = this.gameOverOverlay.querySelector<HTMLButtonElement>('button')
    button?.focus()
  }

  reset(): void {
    this.gameOverOverlay.hidden = true
    this.gameOverReason.textContent = ''
    this.gameOverDistance.textContent = ''
    this.crashLabel.textContent = ''
    this.shownCollisionCount = 0
    this.crashTimer = 0
  }

  dispose(): void {
    this.root.remove()
    this.gameOverOverlay.remove()
  }

  /**
   * Show a brief message when a *new* collision happens.
   *
   * Driven off `collisionCount` rather than off `lastCollision`, which is a latch and stays set long
   * after the hit. Keying on the kind alone would show the message on the first crash and then stay
   * silent for every subsequent hit of the same kind.
   */
  private updateCrashFlash(state: HudState, dt: number): void {
    if (state.collisionCount !== this.shownCollisionCount) {
      this.shownCollisionCount = state.collisionCount
      this.crashTimer = CRASH_FLASH_SECONDS
      this.crashLabel.textContent = state.lastCollision === 'tree' ? 'TREE!' : 'BRANCH!'
    }

    if (this.crashTimer > 0) {
      this.crashTimer = Math.max(0, this.crashTimer - dt)
      if (this.crashTimer === 0) this.crashLabel.textContent = ''
    }
  }
}
