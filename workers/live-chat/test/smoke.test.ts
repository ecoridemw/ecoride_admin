import { env, exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { parseErrorResponse } from '../src/contract'

describe('Worker scaffold', () => {
  it('applies the D1 migrations', async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
    ).all<{ name: string }>()

    expect(results.map((row) => row.name)).toEqual(
      expect.arrayContaining([
        'conversation_participants',
        'conversations',
        'messages',
        'push_subscriptions',
        'read_cursors'
      ])
    )
  })

  it('enforces one direct conversation per admin pair', async () => {
    const insert = 'INSERT INTO conversations (id, kind, direct_key, created_by, created_at) VALUES (?, ?, ?, ?, ?)'
    await env.DB.prepare(insert).bind('c1', 'direct', 'a:b', 'a', 1).run()

    await expect(env.DB.prepare(insert).bind('c2', 'direct', 'a:b', 'b', 2).run()).rejects.toThrow(/UNIQUE/)
  })

  it('answers GET /health', async () => {
    const response = await exports.default.fetch(new Request('https://live-chat.test/health'))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok' })
  })

  it('answers a route without a token with a contract error body', async () => {
    const response = await exports.default.fetch(new Request('https://live-chat.test/nope'))

    expect(response.status).toBe(401)
    const parsed = parseErrorResponse(await response.json())
    expect(parsed.ok && parsed.value.error.code).toBe('unauthorized')
  })

  it('binds the AdminHub Durable Object', async () => {
    const stub = env.ADMIN_HUB.get(env.ADMIN_HUB.idFromName('hub'))
    const response = await stub.fetch('https://live-chat.test/ws')

    expect(response.status).toBe(403)
  })
})
