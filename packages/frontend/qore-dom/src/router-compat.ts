import { createMemo } from '@xmcore/qore-signals'
import { Dynamic } from './flow'

export const isServer = false
export const REVALIDATE_HEADER = 'x-solid-revalidate'

export function hasServerLinkState(): boolean { return false }
export function registerElementClaim(): void {}
export function setLinkClaim(): void {}
export function dispatchAsInteraction(fn: () => void): void { fn() }
export function getRequestEvent(): undefined { return undefined }
export function hasFlashCookie(): boolean { return false }
export function clearFlashCookie(): void {}
export function isServerFunction(): boolean { return false }
export function getServerFunctionMetadata(): undefined { return undefined }
export function getServerFunctionRPC(): undefined { return undefined }
export function takeHydrationValue(): undefined { return undefined }
export function isResponseEnvelope(): boolean { return false }
export function getHydrationWriter(): undefined { return undefined }
export function memo<T>(fn: () => T): () => T { return createMemo(fn) }
export const dynamicComponent = Dynamic
export function hydrate(code: () => unknown, element: Element): () => void {
  return () => {
    void code
    void element
  }
}
