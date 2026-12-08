export const REDIRECT_HEADER = 'x-solid-redirect'
export function decodeRedirectHeaderValue(): null { return null }
export function subscribeFlightData(): () => void { return () => {} }
export function decodeResponsePayload(v: unknown): unknown { return v }
export function parseServerFunctionActionUrl(): null { return null }
export function createServerReference(): never {
  throw new Error('[Qore] Server functions are not supported in CSR/Desktop mode')
}
export function live(v: unknown): unknown { return v }
export function decodeFlashCookie(): null { return null }
