import { defineConfig } from 'vite'

// Relative base so the built dist/ works when opened from a subpath (e.g. GitHub
// Pages) as well as from a server root.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  server: {
    open: true,
  },
})
