import { defineConfig, devices } from '@playwright/test';

const bazaUrlIzEnv = process.env.BAZA_URL?.trim();
if (process.env.KALADONT_LOKALNI_CI === '1') {
  if (!bazaUrlIzEnv) {
    throw new Error('KALADONT_LOKALNI_CI=1 zahtijeva eksplicitni BAZA_URL (bez kaladont_dev fallbacka).');
  }
  if (/\/kaladont_dev(?:\?|$)/.test(bazaUrlIzEnv) || bazaUrlIzEnv.endsWith('/kaladont_dev')) {
    throw new Error('Lokalni CI ne smije koristiti kaladont_dev.');
  }
}
const bazaUrlZaWebServer =
  bazaUrlIzEnv ?? 'postgresql://kaladont:kaladont@localhost:5432/kaladont_dev';

export default defineConfig({
  testDir: './e2e',
  testIgnore: ['http-rute.spec.ts', 'image-smoke.spec.ts'],
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // failOnFlakyTests: lokalni puni suite šalje --fail-on-flaky-tests putem ci:lokalni/ci:puni; GitHub shardovi bez te zastavice.
  // CI shardovi: blob (spaja e2e-izvjestaj job). Lokalno: list.
  // ONEMOGUCI_TIMER_POTEZA ostaje true u webServer envu — namjerno za glavni E2E.
  reporter: process.env.CI
    ? [
        ['dot'],
        [
          'blob',
          {
            outputDir: 'blob-report',
            fileName: `report-${process.env.E2E_SHARD ?? 'full'}.zip`,
          },
        ],
      ]
    : 'list',
  outputDir: 'test-results/e2e',
  use: {
    baseURL: 'http://127.0.0.1:5174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    storageState: 'e2e/tutorial-stanje.json',
  },
  projects: [
    {
      name: 'desktop-chrome',
      testIgnore: [
        'mobilni-tok.spec.ts',
        'izazovi-mobilni.spec.ts',
        'http-rute.spec.ts',
        'image-smoke.spec.ts',
      ],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'android-chrome',
      testMatch: ['mobilni-tok.spec.ts', 'izazovi-mobilni.spec.ts'],
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'iphone-webkit',
      testMatch: ['mobilni-tok.spec.ts', 'izazovi-mobilni.spec.ts'],
      use: { ...devices['iPhone 13'], browserName: 'webkit' },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter posluzitelj exec tsx test/e2e-posluzitelj.ts',
      url: 'http://127.0.0.1:3001/zdravlje',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        PORT: '3001',
        BAZA_URL: bazaUrlZaWebServer,
        BAZA_URL_MIGRACIJE: process.env.BAZA_URL_MIGRACIJE?.trim() || bazaUrlZaWebServer,
        KALADONT_PRESKOCI_DOTENV: process.env.KALADONT_PRESKOCI_DOTENV ?? '',
        ODGODA_POCETKA_PARTIJE_MS: '0',
        ONEMOGUCI_TIMER_POTEZA: 'true',
        DOPUSTI_VLASTITA_IMENA: 'false',
        TOLERANCIJA_PREKIDA_MS: '10000',
        SOCKET_HANDSHAKE_PO_IP_MINUTI: '1000',
        EMAIL_API_KLJUC: '',
        SESIJA_TAJNA: 'e2e-test-secret',
        VERZIJA: 'e2e',
        DIGEST: 'e2e',
        BOT_IZOSTANAK_PO_SUDJELOVANJU: '0',
        BOT_NEZNANJE_U_MALOM_SKUPU: '0',
        BOT_VJEROJATNOST_AGRESIVNOSTI: '0',
        BOT_VJEROJATNOST_SHIELDA: '0',
        IZAZOV_OMOGUCEN: 'true',
        JAVNA_ADRESA: 'http://127.0.0.1:5174',
        EMAIL_ONBOARDING_OMOGUCEN: 'true',
        GOOGLE_AUTH_OMOGUCEN: 'true',
        GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA: 'true',
        GOOGLE_CLIENT_ID: 'e2e-google-client.apps.googleusercontent.com',
        GOOGLE_CLIENT_SECRET: 'e2e-google-client-secret',
      },
    },
    {
      command: 'pnpm --filter web exec vite dev --host 127.0.0.1 --port 5174',
      url: 'http://127.0.0.1:5174',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        VITE_ADRESA_POSLUZITELJA: '',
        VITE_PROXY_ADRESA_POSLUZITELJA: 'http://127.0.0.1:3001',
      },
    },
  ],
});