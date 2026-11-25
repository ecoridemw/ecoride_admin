import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { verifyChatToken } from '../src/auth'
import { parseErrorResponse } from '../src/contract'
import { ALLOWED_ORIGIN, call, mintToken } from './helpers/chat'

async function expectUnauthorized(response: Response): Promise<void> {
  expect(response.status).toBe(401)
  const parsed = parseErrorResponse(await response.json())
  expect(parsed.ok && parsed.value.error.code).toBe('unauthorized')
}

describe('chat token verification', () => {
  it('accepts a token with the API claims', async () => {
    const response = await call('/conversations', { token: await mintToken() })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ conversations: [] })
  })

  it('accepts a token with both admin roles', async () => {
    const response = await call('/conversations', { token: await mintToken({ roles: ['admin', 'super_admin'] }) })

    expect(response.status).toBe(200)
  })

  it('rejects a request without a token', async () => {
    await expectUnauthorized(await call('/conversations'))
  })

  it('rejects a header that is not a bearer token', async () => {
    const token = await mintToken()
    await expectUnauthorized(await call('/conversations', { headers: { Authorization: `Basic ${token}` } }))
    await expectUnauthorized(await call('/conversations', { headers: { Authorization: 'Bearer' } }))
    await expectUnauthorized(await call('/conversations', { token: 'not-a-jwt' }))
  })

  it.each<[string, Parameters<typeof mintToken>[0]]>([
    ['an expired token', { expiresIn: -60 }],
    ['a token signed with another key', { secret: 'some-other-secret-that-is-not-the-chat-key' }],
    ['a token for another audience', { audience: 'ecoride-admin' }],
    ['a token from another issuer', { issuer: 'someone-else' }],
    ['a token signed with another algorithm', { algorithm: 'HS384' }],
    ['a token with another token_use', { tokenUse: 'access' }],
    ['a token without token_use', { tokenUse: null }],
    ['a token whose roles claim is a string', { roles: 'admin' }],
    ['a token without an admin role', { roles: ['fleet_manager'] }],
    ['a token with no roles', { roles: [] }]
  ])('rejects %s', async (_label, options) => {
    await expectUnauthorized(await call('/conversations', { token: await mintToken(options) }))
  })

  it('trims the configured secret, as the API trims its key', async () => {
    const token = await mintToken({ sub: 'a1' })
    const padded = { ...env, LIVE_CHAT_JWT_SECRET: `${env.LIVE_CHAT_JWT_SECRET}\n` }

    expect((await verifyChatToken(token, padded))?.adminId).toBe('a1')
  })

  it('fails closed when the secret is blank after trimming', async () => {
    const token = await mintToken()

    expect(await verifyChatToken(token, { ...env, LIVE_CHAT_JWT_SECRET: '' })).toBeNull()
    expect(await verifyChatToken(token, { ...env, LIVE_CHAT_JWT_SECRET: ' \n\t' })).toBeNull()
  })

  it('rejects an unsigned token', async () => {
    const encode = (value: object): string =>
      btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const now = Math.floor(Date.now() / 1000)
    const token = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
      sub: 'a1',
      iss: 'ecoride-api',
      aud: 'ecoride-live-chat',
      token_use: 'live_chat',
      roles: ['admin'],
      exp: now + 900
    })}.`

    await expectUnauthorized(await call('/conversations', { token }))
  })

  it('requires a token on every chat route, known or not', async () => {
    await expectUnauthorized(await call('/conversations/direct', { method: 'POST', body: { adminId: 'a2' } }))
    await expectUnauthorized(await call('/conversations/c1/messages'))
    await expectUnauthorized(await call('/conversations/c1/messages', { method: 'POST', body: { body: 'Hi' } }))
    await expectUnauthorized(await call('/conversations/c1/read', { method: 'POST', body: { messageId: 'm1' } }))
    await expectUnauthorized(await call('/nope'))
  })

  it('answers an unknown route with 404 once authenticated', async () => {
    const response = await call('/nope', { token: await mintToken() })

    expect(response.status).toBe(404)
    const parsed = parseErrorResponse(await response.json())
    expect(parsed.ok && parsed.value.error.code).toBe('not_found')
  })
})

describe('CORS', () => {
  const preflightHeaders = {
    'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'authorization, content-type'
  }

  it('answers a preflight from the allowed origin without a token', async () => {
    const response = await call('/conversations/direct', {
      method: 'OPTIONS',
      headers: { Origin: ALLOWED_ORIGIN, ...preflightHeaders }
    })

    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED_ORIGIN)
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST')
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
    expect(response.headers.get('Vary')).toContain('Origin')
  })

  it('gives a preflight from an unlisted origin no CORS headers', async () => {
    const response = await call('/conversations/direct', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', ...preflightHeaders }
    })

    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(response.headers.get('Access-Control-Allow-Methods')).toBeNull()
    expect(response.headers.get('Access-Control-Allow-Headers')).toBeNull()
  })

  it('echoes the allowed origin, never a wildcard, on a response', async () => {
    const response = await call('/conversations', { token: await mintToken(), headers: { Origin: ALLOWED_ORIGIN } })

    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED_ORIGIN)
    expect(response.headers.get('Access-Control-Allow-Credentials')).toBeNull()
  })

  it('adds the CORS header to an error, so the admin app can read a 401', async () => {
    const response = await call('/conversations', { headers: { Origin: ALLOWED_ORIGIN } })

    expect(response.status).toBe(401)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED_ORIGIN)
  })

  it.each([
    ['another host', 'https://evil.example'],
    ['another port', 'http://localhost:3031'],
    ['another scheme', 'https://localhost:3030'],
    ['a suffix match', 'http://localhost:3030.evil.example'],
    ['the literal null origin', 'null']
  ])('gives a request from %s no CORS headers', async (_label, origin) => {
    const response = await call('/conversations', { token: await mintToken(), headers: { Origin: origin } })

    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })
})
