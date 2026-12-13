import { defineConfig } from 'vite'
import { cpSync } from 'node:fs'

// Serve Cesium's prebuilt runtime and workers unchanged and only load them on map entry.
export default defineConfig({
  base:'./',
  plugins: [{
    name: 'local-cesium',
    closeBundle() {
      cpSync('node_modules/cesium/Build/Cesium', 'dist/cesium', { recursive: true })
      cpSync('graphics/LICENSE','dist/notices/graphics.txt')
    },
  }],
})
