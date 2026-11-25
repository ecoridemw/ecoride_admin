import { jwtVerify } from 'jose'

/** Fixed in the API code; see ecoridemw/ecoride docs/api/LiveChatSession.md. */
export const CHAT_TOKEN_ISSUER = 'ecoride-api'
export const CHAT_TOKEN_AUDIENCE = 'ecoride-live-chat'
export const CHAT_TOKEN_USE = 'live_chat'

export type ChatRole = 'admin' | 'super_admin'

const CHAT_ROLES: readonly string[] = ['admin', 'super_admin']

/** The caller, as stated by a verified chat token. Never built from request data. */
export interface ChatIdentity {
  /** The token `sub` claim: the Ecoride admin user id. */
  adminId: string
  name: string
  roles: ChatRole[]
  /** The token `exp` claim, in Unix seconds. */
  expiresAt: number
}

/**
 * Verifies a chat token minted by the Ecoride API. Returns null for any token
 * that is missing a claim, expired, wrongly signed or meant for another
 * audience. The reason is not reported, so a caller learns nothing from a 401.
 */
export async function verifyChatToken(token: string, env: Cloudflare.Env): Promise<ChatIdentity | null> {
  // Fail closed when the secret is not configured. The API trims its key, so
  // a stray newline from `wrangler secret put` must not change the bytes.
  const secret = typeof env.LIVE_CHAT_JWT_SECRET === 'string' ? env.LIVE_CHAT_JWT_SECRET.trim() : ''
  if (secret.length === 0) return null

  // The API signs with the UTF-8 bytes of the key text and does not
  // base64-decode it, so neither does the Worker.
  const key = new TextEncoder().encode(secret)

  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
      issuer: CHAT_TOKEN_ISSUER,
      audience: CHAT_TOKEN_AUDIENCE,
      requiredClaims: ['sub', 'exp']
    })

    if (payload['token_use'] !== CHAT_TOKEN_USE) return null
    if (typeof payload.sub !== 'string' || payload.sub.length === 0) return null
    if (typeof payload.exp !== 'number') return null

    const rawRoles = payload['roles']
    if (!Array.isArray(rawRoles)) return null
    const roles = rawRoles.filter((role): role is ChatRole => typeof role === 'string' && CHAT_ROLES.includes(role))
    if (roles.length === 0) return null

    const name = payload['name']
    return {
      adminId: payload.sub,
      name: typeof name === 'string' ? name : '',
      roles,
      expiresAt: payload.exp
    }
  } catch {
    // jose throws for a bad signature, algorithm, issuer, audience or expiry.
    return null
  }
}

/** Reads `Authorization: Bearer <token>` and verifies the token. */
export async function authenticate(request: Request, env: Cloudflare.Env): Promise<ChatIdentity | null> {
  const header = request.headers.get('Authorization')
  if (header === null) return null
  const match = /^Bearer +([^\s]+)$/i.exec(header)
  if (match === null || match[1] === undefined) return null
  return verifyChatToken(match[1], env)
}
