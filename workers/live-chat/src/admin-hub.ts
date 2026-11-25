import { DurableObject } from 'cloudflare:workers'
import { verifyChatToken } from './auth'
import {
  LIVE_CHAT_SUBPROTOCOL,
  type ServerEvent,
  WS_CLOSE_TOKEN_EXPIRED,
  WS_REASON_TOKEN_EXPIRED
} from './contract'
import { matchAllowedOrigin } from './cors'
import { errorResponse } from './http'

export const ADMIN_HUB_NAME = 'hub'

export interface SocketAttachment {
  adminId: string
  expiresAt: number
}

/**
 * Extracts the bearer token from the Sec-WebSocket-Protocol header.
 * Expected format: ["ecoride-live-chat.v1", "<chat token>"]
 */
export function extractWebSocketToken(header: string | null): string | null {
  if (header === null) return null
  const parts = header.split(',').map((p) => p.trim())
  if (parts.length !== 2 || parts[0] !== LIVE_CHAT_SUBPROTOCOL) {
    return null
  }
  const token = parts[1]
  if (token === undefined || token.length === 0) return null
  return token
}

/**
 * The single realtime hub for admin Live Chat. One instance holds every admin
 * WebSocket and fans out message and read events.
 */
export class AdminHub extends DurableObject<Cloudflare.Env> {
  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  override async fetch(request: Request): Promise<Response> {
    const origin = matchAllowedOrigin(request, this.env)
    if (origin === null) {
      return errorResponse(403, 'forbidden', 'Origin is not allowed.')
    }

    if (request.method !== 'GET') {
      return errorResponse(405, 'method_not_allowed', 'Use GET for this route.')
    }

    const upgrade = request.headers.get('Upgrade')
    if (upgrade?.toLowerCase() !== 'websocket') {
      return errorResponse(400, 'bad_request', 'Expected WebSocket upgrade.')
    }

    const token = extractWebSocketToken(request.headers.get('Sec-WebSocket-Protocol'))
    if (token === null) {
      return errorResponse(401, 'unauthorized', 'A valid Live Chat session is required.')
    }

    const identity = await verifyChatToken(token, this.env)
    if (identity === null) {
      return errorResponse(401, 'unauthorized', 'A valid Live Chat session is required.')
    }

    const pair = new WebSocketPair()
    const client = pair[0]
    const server = pair[1]

    this.ctx.acceptWebSocket(server, [identity.adminId])
    const attachment: SocketAttachment = {
      adminId: identity.adminId,
      expiresAt: identity.expiresAt
    }
    server.serializeAttachment(attachment)

    await this.scheduleTokenExpiry(identity.expiresAt)

    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: {
        'Sec-WebSocket-Protocol': LIVE_CHAT_SUBPROTOCOL
      }
    })
  }

  /** Fans out an event to connected sockets for the given admin IDs. */
  async broadcast(recipientAdminIds: string[], event: ServerEvent): Promise<void> {
    const payload = JSON.stringify(event)
    for (const adminId of recipientAdminIds) {
      const sockets = this.ctx.getWebSockets(adminId)
      for (const ws of sockets) {
        try {
          ws.send(payload)
        } catch {
          // Socket might have closed
        }
      }
    }
  }

  private async scheduleTokenExpiry(expiresAtSeconds: number): Promise<void> {
    const expiryMs = expiresAtSeconds * 1000
    const currentAlarm = await this.ctx.storage.getAlarm()
    if (currentAlarm === null || expiryMs < currentAlarm) {
      await this.ctx.storage.setAlarm(expiryMs)
    }
  }

  /** Returns the current scheduled alarm timestamp in ms, or null if none. */
  async getScheduledAlarm(): Promise<number | null> {
    return this.ctx.storage.getAlarm()
  }

  /**
   * Scans all connected sockets, closes any whose chat token has expired,
   * and reschedules the alarm for the next earliest expiry.
   */
  async checkExpiredSockets(): Promise<void> {
    const now = Date.now()
    const sockets = this.ctx.getWebSockets()
    let nextAlarm: number | null = null

    for (const ws of sockets) {
      let attachment: SocketAttachment | null = null
      try {
        attachment = ws.deserializeAttachment() as SocketAttachment | null
      } catch {
        // Corrupt or missing attachment
      }

      if (!attachment || typeof attachment.expiresAt !== 'number') {
        try {
          ws.close(WS_CLOSE_TOKEN_EXPIRED, WS_REASON_TOKEN_EXPIRED)
        } catch {}
        continue
      }

      const expiryMs = attachment.expiresAt * 1000
      if (expiryMs <= now) {
        try {
          ws.close(WS_CLOSE_TOKEN_EXPIRED, WS_REASON_TOKEN_EXPIRED)
        } catch {}
      } else {
        if (nextAlarm === null || expiryMs < nextAlarm) {
          nextAlarm = expiryMs
        }
      }
    }

    if (nextAlarm !== null) {
      await this.ctx.storage.setAlarm(nextAlarm)
    }
  }

  override async alarm(): Promise<void> {
    await this.checkExpiredSockets()
  }

  override async webSocketMessage(_ws: WebSocket, _message: string | ArrayBuffer): Promise<void> {
    // Heartbeat pings are answered automatically by setWebSocketAutoResponse.
  }

  override async webSocketClose(_ws: WebSocket, _code: number, _reason: string, _wasClean: boolean): Promise<void> {
    // Sockets are removed from ctx.getWebSockets() automatically on close.
  }

  override async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
    try {
      ws.close(1011, 'Unexpected socket error')
    } catch {}
  }
}
