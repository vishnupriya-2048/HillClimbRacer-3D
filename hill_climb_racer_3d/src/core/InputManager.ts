/**
 * Keyboard state tracker.
 *
 * Tracks keys as a held set rather than reacting to events directly, because the
 * simulation runs on a fixed timestep and may take several steps per frame (or none):
 * it needs to ask "is throttle held *now*", not "did a keydown arrive".
 *
 * Uses `event.code` (physical key) rather than `event.key` (character), so WASD keeps
 * working on AZERTY/Dvorak layouts where `key` would report different letters.
 */
export class InputManager {
  private readonly held = new Set<string>()

  private readonly onKeyDown: (event: KeyboardEvent) => void
  private readonly onKeyUp: (event: KeyboardEvent) => void
  private readonly onBlur: () => void

  /**
   * Listens on `window` specifically, not on a configurable target. An earlier version
   * took a target parameter but still hard-wired the blur listener to `window`, so any
   * non-window target would silently lose the stuck-key protection below. Since keyboard
   * capture is genuinely window-global here, the parameter was unused generality hiding
   * an inconsistency.
   */
  constructor() {
    this.onKeyDown = (event: KeyboardEvent) => {
      this.held.add(event.code)
      // Arrows and space scroll the page by default, which fights the controls.
      if (PREVENT_DEFAULT_CODES.has(event.code)) event.preventDefault()
    }

    this.onKeyUp = (event: KeyboardEvent) => {
      this.held.delete(event.code)
    }

    // Losing focus mid-key (alt-tab while accelerating) never delivers the keyup, so
    // without this the vehicle would drive off on its own.
    this.onBlur = () => this.clear()

    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
  }

  /** 1 if any of `codes` is held, else 0 — for building signed axes. */
  axis(codes: readonly string[]): number {
    return codes.some(code => this.held.has(code)) ? 1 : 0
  }

  /** Release every held key, used on focus loss and when a run restarts. */
  clear(): void {
    this.held.clear()
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.clear()
  }
}

const PREVENT_DEFAULT_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
])
