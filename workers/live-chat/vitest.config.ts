import { fileURLToPath } from 'node:url'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig(async () => {
  // Read in Node here; applied inside workerd by test/apply-migrations.ts.
  const migrations = await readD1Migrations(fileURLToPath(new URL('./migrations', import.meta.url)))

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          // Test-only values. Real values live in `.dev.vars` and Worker secrets.
          bindings: {
            TEST_MIGRATIONS: migrations,
            LIVE_CHAT_JWT_SECRET: 'test-only-live-chat-jwt-secret',
            VAPID_PUBLIC_KEY: 'test-only-vapid-public-key',
            VAPID_PRIVATE_KEY: 'test-only-vapid-private-key',
            VAPID_SUBJECT: 'mailto:test@example.com',
            ALLOWED_ORIGIN: 'http://localhost:3030'
          }
        }
      })
    ],
    test: {
      include: ['test/**/*.test.ts'],
      setupFiles: ['./test/apply-migrations.ts']
    }
  }
})
