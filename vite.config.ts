import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // The minifier moves font-variant-numeric ahead of the font shorthand, which resets it and loses tabular numerals.
  build: { cssMinify: false },
  test: { include: ['src/**/*.test.ts'] },
})
