import { defineConfig } from '@playwright/test'

// Needs the Firebase emulators, which `npm run e2e:sync` starts. Nothing here reaches a real account.
export default defineConfig({
  testDir: '.', outputDir: '../test-results', timeout: 30_000, fullyParallel: true,
  use: { baseURL: 'http://localhost:4175', locale: 'en-US', viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' },
  webServer: {
    command: 'npx vite build --mode emulator --outDir dist-emulator && npx vite preview --outDir dist-emulator --port 4175 --strictPort', cwd: '..',
    env: { VITE_FIREBASE: 'const firebaseConfig = {\n  apiKey: "demo-key",\n  authDomain: "demo-board.firebaseapp.com",\n  projectId: "demo-board",\n  appId: "1:1:web:1"\n};' },
    url: 'http://localhost:4175', reuseExistingServer: false,
  },
})
