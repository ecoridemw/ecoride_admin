import { fileURLToPath } from 'node:url'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig(async () => {
  // Read in Node here; applied inside workerd by test/apply-migrations.ts.
  const migrations = await readD1Migrations(fileURLToPath(new URL('./migrations', import.meta.url)))

  // A fresh VAPID key pair for each run, so push tests sign real requests and
  // no key value is stored in the repository. Same format as
  // scripts/generate-vapid-keys.mjs.
  const vapid = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const vapidPublicKey = Buffer.from(await crypto.subtle.exportKey('raw', vapid.publicKey)).toString('base64url')
  const vapidPrivateKey = (await crypto.subtle.exportKey('jwk', vapid.privateKey)).d ?? ''

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          // Test-only values. Real values live in `.dev.vars` and Worker secrets.
          bindings: {
            TEST_MIGRATIONS: migrations,
            LIVE_CHAT_JWT_SECRET: 'test-only-live-chat-jwt-secret',
            VAPID_PUBLIC_KEY: vapidPublicKey,
            VAPID_PRIVATE_KEY: vapidPrivateKey,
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
