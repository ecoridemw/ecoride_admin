# Runtime activation and context fixes — substream 07

| Metadata | Value |
| --- | --- |
| Substream | 07 |
| Date | 2026-09-14 |
| Target repository | ecoride_admin |
| Branch | main |
| Author | Codex |
| Verification | See empirical results below |

## Executive summary

Fix auth context identity across provider-module reloads and register the admin-room acknowledgement.

## Detailed technical breakdown

The supplied development stack contained AuthProvider while useAuth reported a missing provider. Browser reproduction retained useAuth from one provider-module evaluation and rendered AuthProvider from a fresh module evaluation. Before this change the reproduction threw the same missing-provider error; afterward it rendered Signed out.

AuthContext and its existing value interface move to src/context/auth-context-state.ts. AuthProvider and useAuth retain their public import path and consume the same context object even when the provider module is freshly evaluated. Login, OTP, storage, authorization, logout and the real missing-provider guard remain unchanged. No global session singleton or weakened authentication fallback is introduced.

SignalRProvider registers the server's JoinedAdminRoom acknowledgement before connecting. The existing recovery helper continues to mark the connection live only after the JoinAdminRoom invocation succeeds. The acknowledgement handler intentionally has no state transition, eliminating the unhandled-event warning without changing reconnect or membership semantics. The separate stopped-during-negotiation message is consistent with StrictMode/hot-reload/unmount cleanup stopping a pending start; it was not the Maps HTTP 500 cause and connection cleanup is retained.

scripts/check-auth-context-reload.mjs is a reusable browser regression check for fresh-provider/retained-consumer, retained-provider/fresh-consumer and the real missing-provider guard. It uses a temporary isolated Vite cache/env directory and blocks outbound network. Earlier temporary reproduction harness setup needed alias/virtual-entry fixes; only the corrected runs establish the before/after result. Reusing the live dev server's dependency cache is avoided by the persistent check.

No visual primitives, layout, login flow or permission changes. Refresh the browser after installing this fix so an already mixed development module graph is rebuilt. The many pre-existing admin working-tree changes belong to other work and are not included or attributed here.

## Touched files matrix

| Path | Change |
| --- | --- |
| `src/context/auth-context.tsx` | Modified |
| `src/context/auth-context-state.ts` | Created |
| `src/context/signal-r-context.tsx` | Modified |
| `scripts/check-auth-context-reload.mjs` | Created |

Generated metadata: `.commits/1.0.0.06.txt` and this summary, excluded from recursive patch inclusion. Pre-existing API/page/component edits are preserved and outside this fix.

## Git diff baseline

Previous documented release 1.0.0.05; HEAD a9181d720f2de07eb1918198d482f9beb18fdd1b; branch main. Scope: git diff 1.0.0.05 -- . ':(exclude).commits/**'; git status --short. This substream covers only the paths listed below, including untracked additions. No commit, tag, push or runtime version bump.

Complete literal diff for all 4 source/test paths. Verified once per file and checked against an isolated Git index.

```diff
diff --git a/src/context/auth-context.tsx b/src/context/auth-context.tsx
index 2bf4af1bb367b6918eb3a81b4079774c1139575b..35a3bf2bad40b8881eb228025ed1de916ccb423d 100644
--- a/src/context/auth-context.tsx
+++ b/src/context/auth-context.tsx
@@ -1,4 +1,4 @@
-import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
+import { useContext, useState, useEffect, ReactNode } from 'react';
 import { useQueryClient } from '@tanstack/react-query';
 import {
   clearAdminSessionStorage,
@@ -14,23 +14,12 @@ import {
   resendAdminLoginOtp as apiResendAdminLoginOtp,
   verifyAdminLoginOtp as apiVerifyAdminLoginOtp,
 } from '../api';
-import type { AdminLoginChallenge, AuthResponse, LoginResult, User } from '../types';
+import type { AuthResponse, LoginResult, User } from '../types';
 import { isAdminPortalUser } from '../utils/admin-access';
 import { isPortalCompatibleUser } from '../config/portal-scope';
 
-interface AuthContextType {
-  user: User | null;
-  token: string | null;
-  isAuthenticated: boolean;
-  isLoading: boolean;
-  login: (email: string, password: string) => Promise<LoginResult>;
-  verifyLoginOtp: (challengeToken: string, otpCode: string) => Promise<void>;
-  resendLoginOtp: (challengeToken: string) => Promise<AdminLoginChallenge>;
-  logout: () => void;
-  updateUser: (user: User) => void;
-}
-
-const AuthContext = createContext<AuthContextType | undefined>(undefined);
+// Keep context identity outside the provider module so hot reloads cannot split providers and consumers.
+import { AuthContext } from './auth-context-state';
 
 export function AuthProvider({ children }: { children: ReactNode }) {
   const queryClient = useQueryClient();
diff --git a/src/context/signal-r-context.tsx b/src/context/signal-r-context.tsx
index ecc9dcda7ca68e73a6430843f8a2e74167e08c06..41fbf93a09baf47edc1da353e64b0b526152ebb1 100644
--- a/src/context/signal-r-context.tsx
+++ b/src/context/signal-r-context.tsx
@@ -254,6 +254,10 @@ export function SignalRProvider({ children }: SignalRProviderProps) {
     };
 
     // Set up event handlers
+    newConnection.on('JoinedAdminRoom', () => {
+      // The server sends this acknowledgement before completing JoinAdminRoom.
+      // Recovery owns the connected state after the invocation succeeds.
+    });
     newConnection.on('DriverRegistered', (driver: DriverEvent) => {
       console.log('New driver registered:', driver);
       raiseNotification({
diff --git a/src/context/auth-context-state.ts b/src/context/auth-context-state.ts
new file mode 100644
index 0000000000000000000000000000000000000000..7cd01854169b8dfee56a15d6c5fef7ba1b8288bb
--- /dev/null
+++ b/src/context/auth-context-state.ts
@@ -0,0 +1,17 @@
+import { createContext } from 'react';
+import type { AdminLoginChallenge, LoginResult, User } from '../types';
+
+interface AuthContextType {
+  user: User | null;
+  token: string | null;
+  isAuthenticated: boolean;
+  isLoading: boolean;
+  login: (email: string, password: string) => Promise<LoginResult>;
+  verifyLoginOtp: (challengeToken: string, otpCode: string) => Promise<void>;
+  resendLoginOtp: (challengeToken: string) => Promise<AdminLoginChallenge>;
+  logout: () => void;
+  updateUser: (user: User) => void;
+}
+
+export const AuthContext = createContext<AuthContextType | undefined>(undefined);
+
diff --git a/scripts/check-auth-context-reload.mjs b/scripts/check-auth-context-reload.mjs
new file mode 100644
index 0000000000000000000000000000000000000000..9a4e4c0fb66a57edc6e516a1567bd78ee838f58e
--- /dev/null
+++ b/scripts/check-auth-context-reload.mjs
@@ -0,0 +1,71 @@
+// Keep browser verification independent of the running admin dev server and its Vite cache.
+import assert from 'node:assert/strict';
+import { mkdtemp, rm } from 'node:fs/promises';
+import { tmpdir } from 'node:os';
+import path from 'node:path';
+import { fileURLToPath } from 'node:url';
+import { createServer } from 'vite';
+import react from '@vitejs/plugin-react';
+import puppeteer from 'puppeteer';
+
+const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
+const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-auth-reload-'));
+const html = `<!doctype html><html><body><div id="root"></div><script type="module">
+import React from 'react';
+import {createRoot} from 'react-dom/client';
+import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
+import {AuthProvider, useAuth} from '/src/context/auth-context.tsx';
+const fresh = await import('/src/context/auth-context.tsx?provider-reload=2');
+class Boundary extends React.Component {
+  state = {error:null};
+  static getDerivedStateFromError(error) {return {error:error.message};}
+  render() {return this.state.error ? React.createElement('p',{id:'result'},this.state.error) : this.props.children;}
+}
+function Consumer({hook}) {
+  const auth = hook();
+  return React.createElement('p',{id:'result'},auth.isLoading ? 'Loading' : auth.isAuthenticated ? 'Signed in' : 'Signed out');
+}
+const client = new QueryClient();
+const root = createRoot(document.getElementById('root'));
+window.renderCase = (mode) => {
+  const consumer = React.createElement(Consumer,{hook:mode==='fresh-consumer' ? fresh.useAuth : useAuth});
+  const content = mode==='missing-provider' ? consumer : React.createElement(mode==='fresh-consumer' ? AuthProvider : fresh.AuthProvider,null,consumer);
+  root.render(React.createElement(Boundary,{key:mode},React.createElement(QueryClientProvider,{client},content)));
+};
+</script></body></html>`;
+const server = await createServer({
+  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'vite-cache'),
+  plugins: [react(), {
+    name: 'auth-reload-fixture',
+    configureServer(server) {
+      server.middlewares.use('/__auth_reload', async (_request, response) => {
+        response.setHeader('Content-Type', 'text/html');
+        response.end(await server.transformIndexHtml('/__auth_reload', html));
+      });
+    },
+  }],
+  resolve: { alias: { '@': path.join(root, 'src') } },
+  server: { host: '127.0.0.1', port: 0 },
+});
+let browser;
+try {
+  await server.listen();
+  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
+  browser = await puppeteer.launch({ headless: true });
+  const page = await browser.newPage();
+  await page.setRequestInterception(true);
+  page.on('request', request => request.url().startsWith(origin) ? request.continue() : request.abort());
+  await page.goto(`${origin}/__auth_reload`);
+  await page.waitForFunction(() => typeof window.renderCase === 'function');
+  for (const mode of ['fresh-provider', 'fresh-consumer', 'missing-provider']) {
+    await page.evaluate(mode => window.renderCase(mode), mode);
+    const expected = mode === 'missing-provider' ? 'useAuth must be used within an AuthProvider' : 'Signed out';
+    await page.waitForFunction(expected => document.getElementById('result')?.textContent === expected, {}, expected);
+    assert.equal(await page.$eval('#result', element => element.textContent), expected);
+  }
+  console.log('PASS: fresh provider/retained consumer, retained provider/fresh consumer, missing-provider guard.');
+} finally {
+  await browser?.close();
+  await server.close();
+  await rm(temporary, { recursive: true, force: true });
+}
```

## Empirical verification

Browser regression: node scripts/check-auth-context-reload.mjs passed all three scenarios. Before-fix reproduction: /tmp/ecoride-auth-context-before.log; after-fix: /tmp/ecoride-auth-reload-check.log. The deliberate missing-provider negative case logs a caught React error as expected.
Realtime regression: node --experimental-strip-types scripts/check-realtime-recovery.mjs passed 7/7 tests.
Build: npm run build passed; existing Vite large-chunk advisory. Initial build/lint caught a now-unused moved type import; it was removed before the successful rerun.
Lint: npm run lint passed.
No outbound production requests, deployment or user-session changes. No UX deviation; existing provider and recovery behavior retained apart from the described corrections.
git diff --check and isolated-index complete patch verification passed. Unrelated pending work preserved.
