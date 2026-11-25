import { ADMIN_HUB_NAME } from './admin-hub'
import { authenticate } from './auth'
import type { HealthResponse } from './contract'
import { preflightResponse, withCors } from './cors'
import { errorResponse, jsonResponse } from './http'
import { handleConversationRoutes } from './routes/conversations'
import { handlePushPublicKey, handlePushRoutes, PUSH_PUBLIC_KEY_PATH } from './routes/push'

export { AdminHub, ADMIN_HUB_NAME } from './admin-hub'

async function route(request: Request, env: Cloudflare.Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url)

  // Routes without a token: a liveness check, and the VAPID public key, which
  // is not a secret. Neither returns chat data.
  if (url.pathname === PUSH_PUBLIC_KEY_PATH) return handlePushPublicKey(request, env)

  if (url.pathname === '/health') {
    if (request.method !== 'GET') {
      return errorResponse(405, 'method_not_allowed', 'Use GET for this route.')
    }
    // Touch D1 so the check fails when the binding or the database is missing.
    await env.DB.prepare('SELECT 1').first()
    const body: HealthResponse = { status: 'ok' }
    return jsonResponse(body)
  }

  // Authenticate before routing, so an unknown path tells a caller without a
  // token nothing about which routes exist.
  const identity = await authenticate(request, env)
  if (identity === null) {
    const response = errorResponse(401, 'unauthorized', 'A valid Live Chat session is required.')
    response.headers.set('WWW-Authenticate', 'Bearer')
    return response
  }

  const conversations = await handleConversationRoutes(request, url, env, ctx, identity)
  if (conversations !== null) return conversations

  const push = await handlePushRoutes(request, url, env, identity)
  if (push !== null) return push

  return errorResponse(404, 'not_found', 'No such route.')
}

export default {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)

    // Route the /ws upgrade BEFORE withCors wrapping, because 101 responses
    // cannot be copied/re-wrapped.
    if (url.pathname === '/ws') {
      if (request.method !== 'GET') {
        return errorResponse(405, 'method_not_allowed', 'Use GET for this route.')
      }
      const hub = env.ADMIN_HUB.get(env.ADMIN_HUB.idFromName(ADMIN_HUB_NAME))
      return hub.fetch(request)
    }

    // A preflight carries no Authorization header, so it is answered first.
    if (request.method === 'OPTIONS') return preflightResponse(request, env)

    let response: Response
    try {
      response = await route(request, env, ctx)
    } catch (error) {
      // Log the cause for `wrangler tail`; the caller gets no exception or SQL text.
      console.error('Unhandled Live Chat error:', error instanceof Error ? error.message : 'unknown')
      response = errorResponse(500, 'internal_error', 'Something went wrong. Try again.')
    }
    return withCors(response, request, env)
  }
} satisfies ExportedHandler<Cloudflare.Env>
