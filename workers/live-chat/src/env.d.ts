import type { AdminHub } from './admin-hub'

declare global {
  namespace Cloudflare {
    /** Types `exports` from `cloudflare:workers` and `ctx.exports`. */
    interface GlobalProps {
      mainModule: typeof import('./index')
      durableNamespaces: 'AdminHub'
    }

    interface Env {
      DB: D1Database
      ADMIN_HUB: DurableObjectNamespace<AdminHub>
      /** HS256 key shared with the API's `LiveChat:TokenSigningKey`. Secret. */
      LIVE_CHAT_JWT_SECRET: string
      VAPID_PUBLIC_KEY: string
      /** Secret. */
      VAPID_PRIVATE_KEY: string
      /** RFC 8292 contact URI, `mailto:` or `https:`. */
      VAPID_SUBJECT: string
      /** Exact admin app origin, or several separated by commas. Used for CORS and the WebSocket Origin check. */
      ALLOWED_ORIGIN: string
    }
  }
}
