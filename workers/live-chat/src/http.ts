import type { ErrorCode, ErrorResponse } from './contract'

export function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status })
}

export function errorResponse(status: number, code: ErrorCode, message: string, field?: string): Response {
  const body: ErrorResponse = { error: field === undefined ? { code, message } : { code, message, field } }
  return jsonResponse(body, status)
}
