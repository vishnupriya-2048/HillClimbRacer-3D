import { Game } from './core/Game'

/**
 * Show a readable failure instead of a blank page.
 *
 * Written against `document.body` with inline styles rather than the stylesheet, because the
 * whole point is to still work when the thing that failed was the renderer.
 */
function showFatalError(heading: string, detail: string): void {
  const panel = document.createElement('div')
  panel.setAttribute('role', 'alert')
  panel.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'gap:0.75rem',
    'padding:2rem',
    'background:#12171d',
    'color:#e8eef5',
    'font:16px/1.5 system-ui,sans-serif',
    'text-align:center',
    'z-index:10',
  ].join(';')

  const title = document.createElement('h1')
  title.textContent = heading
  title.style.cssText = 'margin:0;font-size:1.25rem'

  const body = document.createElement('p')
  body.textContent = detail
  body.style.cssText = 'margin:0;max-width:46ch;opacity:0.85'

  panel.append(title, body)
  document.body.append(panel)
}

const canvas = document.getElementById('game-canvas')

// Fail loudly rather than dereferencing null: a renamed id in index.html should say so, not
// surface as an opaque WebGL error.
if (!(canvas instanceof HTMLCanvasElement)) {
  showFatalError(
    'Could not start',
    'The page is missing its <canvas id="game-canvas"> element. If index.html was edited, ' +
      'restore that element.',
  )
  throw new Error('main: #game-canvas not found, or is not a <canvas> element')
}

/**
 * `new Game()` constructs a `WebGLRenderer`, which **throws** where WebGL is unavailable —
 * no hardware acceleration, a blocklisted driver, WebGL disabled in settings, or a headless
 * browser. Uncaught, that leaves a blank page and a raw three.js stack in the console, which
 * tells a player nothing. The canvas guard above already sets the precedent for reporting
 * what failed and what to do about it; this covers the other way startup can die.
 */
let game: Game
try {
  game = new Game(canvas)
} catch (error) {
  showFatalError(
    'This browser could not start WebGL',
    'Hill Climb Racer 3D needs hardware-accelerated WebGL. Try enabling hardware ' +
      'acceleration in your browser settings, updating your graphics driver, or using a ' +
      'different browser.',
  )
  // Re-thrown deliberately: the panel is for the player, the stack is for whoever debugs it.
  throw error
}

game.start()

// Vite replaces modules in place during dev; without this the old loop keeps running and
// rendering into a dead canvas alongside the new one.
if (import.meta.hot) {
  import.meta.hot.dispose(() => game.dispose())
}
