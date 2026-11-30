import { defineConfig, devices } from '@playwright/test';

// not 4731: that is where the cubevision helper listens
const PORT = 4799;

/**
 * End-to-end tests run against the production build (`node build`) with a throwaway
 * data folder, so they never touch ./data. Every test starts from a clean database
 * (see e2e/fixtures.ts), which is why they run one at a time.
 */
export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	fullyParallel: false,
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: `http://127.0.0.1:${PORT}`,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		colorScheme: 'light'
	},
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: '**/mobile.e2e.ts' },
		{ name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: '**/mobile.e2e.ts' }
	],
	webServer: {
		command: `node e2e/serve.mjs`,
		url: `http://127.0.0.1:${PORT}/api/health`,
		env: { PORT: String(PORT), HOST: '127.0.0.1' },
		reuseExistingServer: false,
		timeout: 120_000,
		stdout: 'ignore',
		stderr: 'pipe'
	}
});
