import type { IntentErrorCode } from '../shared/intent.ts'

/** detail yalnızca günlüğe yazılır; kullanıcı metni, anahtar veya kart içeriği taşımaz. */
export class IntentFailure extends Error {
  readonly code: IntentErrorCode
  readonly detail: string
  constructor(code: IntentErrorCode, detail: string) {
    super(code)
    this.code = code
    this.detail = detail
  }
}

export const HTTP_STATUS: Record<IntentErrorCode, number> = {
  auth: 401, bad_request: 400, rate_limit: 429, quota: 429, timeout: 504, invalid_output: 502, not_configured: 503, unavailable: 503,
}
