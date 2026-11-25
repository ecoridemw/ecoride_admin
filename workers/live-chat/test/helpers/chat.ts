import { env, exports } from 'cloudflare:workers'
import { SignJWT } from 'jose'

export const BASE_URL = 'https://live-chat.test'
export const ALLOWED_ORIGIN = 'http://localhost:3030'

export interface TokenOptions {
  sub?: string
  secret?: string
  issuer?: string
  audience?: string
  tokenUse?: string | null
  roles?: unknown
  /** Seconds from now. Negative for an expired token. */
  expiresIn?: number
  algorithm?: 'HS256' | 'HS384'
}

/** Mints a chat token with the claims the Ecoride API issues, unless overridden. */
export async function mintToken(options: TokenOptions = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const claims: Record<string, unknown> = {
    name: 'Test Admin',
    roles: options.roles === undefined ? ['admin'] : options.roles
  }
  if (options.tokenUse !== null) claims['token_use'] = options.tokenUse ?? 'live_chat'

  return new SignJWT(claims)
    .setProtectedHeader({ alg: options.algorithm ?? 'HS256', typ: 'JWT' })
    .setSubject(options.sub ?? crypto.randomUUID())
    .setIssuer(options.issuer ?? 'ecoride-api')
    .setAudience(options.audience ?? 'ecoride-live-chat')
    .setIssuedAt(now)
    .setNotBefore(now - 5)
    .setExpirationTime(now + (options.expiresIn ?? 900))
    .setJti(crypto.randomUUID())
    .sign(new TextEncoder().encode(options.secret ?? env.LIVE_CHAT_JWT_SECRET))
}

export interface CallOptions {
  method?: string
  token?: string
  body?: unknown
  /** Sent as is, for malformed JSON. */
  rawBody?: string
  headers?: Record<string, string>
}

export async function call(path: string, options: CallOptions = {}): Promise<Response> {
  const headers = new Headers(options.headers)
  if (options.token !== undefined) headers.set('Authorization', `Bearer ${options.token}`)
  let body: string | undefined = options.rawBody
  if (options.body !== undefined) {
    body = JSON.stringify(options.body)
    headers.set('Content-Type', 'application/json')
  }
  return exports.default.fetch(new Request(`${BASE_URL}${path}`, { method: options.method ?? 'GET', headers, body }))
}

/** A test admin: a fresh id and a valid token for it. */
export async function newAdmin(): Promise<{ id: string; token: string }> {
  const id = crypto.randomUUID()
  return { id, token: await mintToken({ sub: id }) }
}
