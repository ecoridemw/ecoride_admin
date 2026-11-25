const ALLOWED_METHODS = 'GET, POST, DELETE, OPTIONS'
const ALLOWED_HEADERS = 'Authorization, Content-Type'
/** How long a browser may cache a preflight answer, in seconds. */
const PREFLIGHT_MAX_AGE = '600'

/**
 * The exact origins in `ALLOWED_ORIGIN`: one origin, or several separated by
 * commas. `*` is never honoured, and nothing is matched by pattern.
 */
export function allowedOrigins(env: Cloudflare.Env): string[] {
  if (typeof env.ALLOWED_ORIGIN !== 'string') return []
  return env.ALLOWED_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*')
}

/** The request's `Origin` when it is on the allow-list, otherwise null. */
export function matchAllowedOrigin(request: Request, env: Cloudflare.Env): string | null {
  const origin = request.headers.get('Origin')
  if (origin === null) return null
  return allowedOrigins(env).includes(origin) ? origin : null
}

/** Answers an `OPTIONS` preflight. An unlisted origin gets no CORS headers. */
export function preflightResponse(request: Request, env: Cloudflare.Env): Response {
  const headers = new Headers({ Vary: 'Origin' })
  const origin = matchAllowedOrigin(request, env)
  if (origin !== null) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', ALLOWED_METHODS)
    headers.set('Access-Control-Allow-Headers', ALLOWED_HEADERS)
    headers.set('Access-Control-Max-Age', PREFLIGHT_MAX_AGE)
  }
  return new Response(null, { status: 204, headers })
}

/**
 * Copies a response and adds the CORS headers for an allowed origin. The
 * token travels in `Authorization`, not a cookie, so credentials are not
 * allowed.
 */
export function withCors(response: Response, request: Request, env: Cloudflare.Env): Response {
  const result = new Response(response.body, response)
  result.headers.append('Vary', 'Origin')
  const origin = matchAllowedOrigin(request, env)
  if (origin !== null) result.headers.set('Access-Control-Allow-Origin', origin)
  return result
}
