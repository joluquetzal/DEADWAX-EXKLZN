import { defineConfig } from '@playwright/test';

// End-to-end tests. Google (sign-in, Data API, player, thumbnails) is faked
// in tests/e2e/fakes.ts, so the suite needs no account and no network.
// The test server runs on 5174 so it never collides with `npm run dev`.
const PORT = 5174;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  // The shop renders a lot of gradients; more workers just starve each other.
  workers: 3,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'msedge',
    viewport: { width: 1600, height: 1000 },
    trace: 'retain-on-failure',
  },
  webServer: {
    // --bypass-lock: Vite refuses a second dev server per project; this one is on its own port.
    command: `npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    // Wins over .env: the fake sign-in doesn't care about the real ID.
    env: { VITE_GOOGLE_CLIENT_ID: 'e2e-test-client.apps.googleusercontent.com' },
  },
});
