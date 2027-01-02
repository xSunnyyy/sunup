import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [react(), VitePWA({
    // A new version is fetched in the background and used the next time the page opens.
    // The plain script only registers. The plugin's own one would reload the page mid-sentence.
    registerType: 'autoUpdate',
    injectRegister: 'script-defer',
    workbox: { globPatterns: ['**/*.{html,js,css,woff2,png}'], skipWaiting: true, clientsClaim: true, cleanupOutdatedCaches: true },
    manifest: {
      name: 'Morning board', short_name: 'Board', description: 'Your calendar, day, to-dos and bills on one page.',
      display: 'standalone', background_color: '#0B0B0B', theme_color: '#0B0B0B',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
  })],
  // The minifier moves font-variant-numeric ahead of the font shorthand, which resets it and loses tabular numerals.
  build: { cssMinify: false },
  test: { include: ['src/**/*.test.ts'], setupFiles: 'src/logic/setup.ts' },
})
