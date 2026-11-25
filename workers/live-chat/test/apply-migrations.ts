import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'

// Setup files run before each test file, inside workerd, against that file's
// isolated D1 storage. applyD1Migrations() skips migrations already applied.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
