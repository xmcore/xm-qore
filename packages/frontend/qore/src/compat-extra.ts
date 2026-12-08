import {
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  createStore,
  onCleanup,
  untrack,
  type Accessor,
} from '@xmcore/qore-signals'

export const $DEVCOMP = Symbol('qore.devcomp')
export const $PROXY = Symbol('qore.proxy')

export class TimeoutError extends Error {
  constructor(message = 'Timeout') {
    super(message)
    this.name = 'TimeoutError'
  }
}

export function Hydration(props: { children: unknown }): unknown { return props.children }
export function NoHydration(props: { children: unknown }): unknown { return props.children }
export function Repeat(props: { times: number; children: (i: number) => unknown }): unknown[] {
  return Array.from({ length: props.times }, (_, i) => props.children(i))
}
export function Reveal(props: { children: unknown }): unknown { return props.children }

export function createLoadingBoundary(fn: () => unknown): () => unknown { return fn }
export function createOptimistic<T>(val: T): ReturnType<typeof createSignal<T>> { return createSignal(val) }
export function createOptimisticStore<T extends object>(val: T): ReturnType<typeof createStore<T>> { return createStore(val) }
export function createProjection<T extends object>(fn: (draft: T) => void, initial?: T): T {
  const [s] = createStore((initial ?? {}) as T)
  void fn
  return s
}
export function createRevealOrder(): () => void { return () => {} }
export function enableHydration(): void {}
export const creationStamp = (): number => 0
export const getProjectionTrace = (): null => null
export const inLiveServerComponentScope = (): boolean => false
export const inServerComponentScope = (): boolean => false
export const reportServerError = (err: unknown): void => { console.error(err) }
export const runInServerComponentScope = <T>(fn: () => T): T => fn()
export const shareAsyncIterable = <T>(it: AsyncIterable<T>): AsyncIterable<T> => it
export const sharedConfig: Record<string, unknown> = {}
export const ssrHandleError = (err: unknown): never => { throw err }
export const ssrSanitizeError = (err: unknown): unknown => err
export const ssrScope = (): null => null

export function affects(): void {}
export function createReaction(onInvalidate: () => void): (fn: () => void) => void {
  return (fn) => {
    let first = true
    const dispose = createRoot((d) => {
      createEffect(
        () => fn(),
        () => {
          if (first) {
            first = false
            return
          }
          d()
          untrack(onInvalidate)
        },
      )
      return d
    })
    onCleanup(dispose)
  }
}
export function deep<T>(v: T): T { return v }
export function enableExternalSource(): void {}
export function enforceLoadingBoundary(): void {}
export function flatten<T>(arr: unknown[]): T[] { return arr.flat(Infinity) as T[] }
export const getNextChildId = (): string => '0'
export const isDisposed = (): boolean => false
export const isEqual = (a: unknown, b: unknown): boolean => Object.is(a, b)
export const isWrappable = (v: unknown): boolean => typeof v === 'object' && v !== null
export function refresh<T>(fn: Accessor<T>): T { return fn() }
export function repeat<T>(count: number, fn: (i: number) => T): T[] {
  return Array.from({ length: count }, (_, i) => fn(i))
}
export function resolve<T>(v: T): Promise<T> { return Promise.resolve(v) }
export function until<T>(fn: Accessor<T>): Promise<NonNullable<T>> {
  const initial = untrack(fn)
  if (initial) return Promise.resolve(initial as NonNullable<T>)
  return new Promise<NonNullable<T>>((resolvePromise) => {
    createRoot((dispose) => {
      createEffect(
        () => fn(),
        (val) => {
          if (val) {
            dispose()
            resolvePromise(val as NonNullable<T>)
          }
        },
      )
    })
  })
}
export function snapshot<T>(v: T): T { return v }
export function createUniqueIdStub(): string { return 'qore-id' }
void createMemo
void onCleanup
