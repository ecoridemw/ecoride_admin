import { DurableObject } from 'cloudflare:workers'
import { errorResponse } from './http'

/**
 * The single realtime hub for admin Live Chat. One instance holds every admin
 * WebSocket and fans out message and read events.
 *
 * Scaffold only: the WebSocket upgrade, hibernation and fan-out are not
 * implemented yet, so every request is answered with 501.
 */
export class AdminHub extends DurableObject<Cloudflare.Env> {
  override async fetch(_request: Request): Promise<Response> {
    return errorResponse(501, 'not_implemented', 'The realtime hub is not implemented yet.')
  }
}
