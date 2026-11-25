import type { HealthResponse } from './contract'
import { errorResponse, jsonResponse } from './http'

export { AdminHub } from './admin-hub'

export default {
  async fetch(request: Request, env: Cloudflare.Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/health') {
      if (request.method !== 'GET') {
        return errorResponse(405, 'method_not_allowed', 'Use GET for this route.')
      }
      // Touch D1 so the check fails when the binding or the database is missing.
      await env.DB.prepare('SELECT 1').first()
      const body: HealthResponse = { status: 'ok' }
      return jsonResponse(body)
    }

    return errorResponse(404, 'not_found', 'No such route.')
  }
} satisfies ExportedHandler<Cloudflare.Env>
