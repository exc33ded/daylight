import { readdirSync, statSync } from 'node:fs'
import { defineConfig } from 'vite'

const WASM = 'node_modules/@dimforge/rapier3d-compat/dist/rapier_wasm3d_bg.wasm'
const files = [WASM, 'public/models/car.glb', 'public/models/person.bin', 'public/tex/sky.hdr', ...readdirSync('public/tex').filter(f => f.endsWith('.jpg')).map(f => 'public/tex/' + f)]

export default defineConfig({
  // What must arrive before play can start, for the progress shown on the start button.
  define: { __BYTES__: files.reduce((n, f) => n + statSync(f).size, 0) },
  // Left alone in development, so the plugin below applies there too.
  optimizeDeps: { exclude: ['@dimforge/rapier3d-compat'] },
  plugins: [{
    // Rapier carries its engine as 4 MB of text inside the script. Use the copy that src/real.ts downloads as a file.
    name: 'rapier-wasm-file',
    enforce: 'pre',
    transform(code, id) {
      if (!/rapier3d-compat\/dist\/rapier\.mjs/.test(id)) return
      const out = code.replace(/[\w$]+\.toByteArray\("[A-Za-z0-9+/=]{100000,}"\)\.buffer/, () => 'globalThis.rapierWasm')
      if (out === code) throw new Error('Rapier changed how it carries its engine: update vite.config.ts')
      return { code: out, map: null }
    },
  }],
})
