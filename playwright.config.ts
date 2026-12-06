import { defineConfig, devices } from '@playwright/test';
const templateMode = process.env.E2E_TEMPLATE_MODE === 'true';
export default defineConfig({
    testDir: './tests/e2e',
    testMatch: templateMode ? '**/template-mode.spec.ts' : undefined,
    testIgnore: templateMode ? undefined : '**/template-mode.spec.ts',
    fullyParallel: false,
    workers: 1,
    timeout: 45_000,
    use: { baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3100', trace: 'retain-on-failure' },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: process.env.E2E_BASE_URL ? undefined : templateMode ? {
        command: 'pnpm build && pnpm exec next start -H 127.0.0.1 -p 3100',
        url: 'http://127.0.0.1:3100/api/health',
        timeout: 120_000,
        reuseExistingServer: false,
        env: { APP_ENV: 'prod', TEMPLATE_DEMO: 'true', API_URL: '', API_FUTURES: '', NEXT_PUBLIC_SITE_NAME: 'DemoExchange', NEXT_PUBLIC_SITE_URL: 'https://ssr.example.test', NEXT_PUBLIC_INDEXABLE: 'true' },
    } : [
        { command: 'node scripts/mock-backend.mjs', url: 'http://127.0.0.1:9099', reuseExistingServer: false },
        { command: 'pnpm exec next start -H 127.0.0.1 -p 3100', url: 'http://127.0.0.1:3100', timeout: 60_000, reuseExistingServer: false,
            env: { SSR_DEMOS_ENABLED: 'true', API_URL: 'http://127.0.0.1:9099/', API_FUTURES: 'http://127.0.0.1:9099/' } },
    ],
});
