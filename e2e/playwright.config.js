// Playwright E2E (system) tests. Start the app first: `docker compose up -d --build`.
// Run: cd e2e && npm install && npx playwright install chromium && npm test
// Screenshots of every step are saved to docs/testing/evidence/e2e/ as test evidence.
import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests',
    timeout: 60_000,
    expect: { timeout: 10_000 },
    fullyParallel: false,
    workers: 1, // one shared database: run the flows one after another
    reporter: [
        ['list'],
        ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ],
    use: {
        baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
        viewport: { width: 1400, height: 900 },
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        launchOptions: process.env.CHROME_PATH
            ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] }
            : {},
    },
});
