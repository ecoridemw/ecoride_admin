import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests for pure logic only: no browser, no DOM, no component rendering.
// This file replaces vite.config.ts for test runs, so the `@` alias is
// repeated here. The Live Chat Worker has its own harness in workers/live-chat.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
