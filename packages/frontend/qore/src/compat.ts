import {
  createEffect,
  createMemo,
  createSignal,
  flush,
  onCleanup,
  untrack,
  type Accessor,
  type CleanupFn,
} from '@xmcore/qore-signals'

export const $TRACK = Symbol('qore.track')
export const OBSERVE = Symbol('qore.observe')
export const DEV = undefined

export class NotReadyError extends Error {
  constructor(message = 'Not ready') {
    super(message)
    this.name = 'NotReadyError'
  }
}

export function isHydrating(): boolean {
  return false
}

export function isHydratable(): boolean {
  return false
}

export function isPending(fn: () => unknown): boolean {
  try {
    fn()
    return false
  } catch (err) {
    return err instanceof NotReadyError
  }
}

export function latest<T>(fn: () => T): T {
  return fn()
}

export function createRenderEffect<T>(
  compute: () => T,
  apply?: (value: T, prev: T | undefined) => void | CleanupFn,
): void {
  if (typeof apply === 'function') {
    createEffect(compute, apply)
    return
  }
  createEffect(compute as () => void, () => {})
}

export function batch<T>(fn: () => T): T {
  const res = fn()
  flush()
  return res
}

export function action<Args extends unknown[], R>(
  fn: (...args: Args) => R,
): (...args: Args) => R {
  return (...args: Args) => fn(...args)
}

export function on<T, U>(
  deps: Accessor<T> | Accessor<unknown>[],
  fn: (input: T, prevInput: T | undefined, prevValue: U | undefined) => U,
): (prev?: U) => U {
  let prevInput: T | undefined
  let hasRun = false
  return (prevValue?: U) => {
    const val = Array.isArray(deps) ? (deps.map((d) => d()) as unknown as T) : deps()
    const out = untrack(() => fn(val, hasRun ? prevInput : undefined, prevValue))
    prevInput = val
    hasRun = true
    return out
  }
}

export function splitProps<T extends object, K extends Array<readonly (keyof T)[]>>(
  props: T,
  ...keys: K
): [...{ [P in keyof K]: Pick<T, K[P][number]> }, Omit<T, K[number][number]>] {
  const used = new Set<PropertyKey>()
  const descriptors = Object.getOwnPropertyDescriptors(props)
  const parts = keys.map((group) => {
    const obj: Record<PropertyKey, unknown> = {}
    for (const k of group) {
      used.add(k)
      if (k in descriptors) {
        Object.defineProperty(obj, k, descriptors[k as keyof typeof descriptors])
      }
    }
    return obj
  })

  const rest: Record<PropertyKey, unknown> = {}
  for (const key of Reflect.ownKeys(descriptors)) {
    if (!used.has(key)) {
      Object.defineProperty(rest, key, descriptors[key as keyof typeof descriptors])
    }
  }
  return [...parts, rest] as never
}

export function mergeProps<T extends object[]>(...sources: T): Record<string, unknown> {
  const target: Record<PropertyKey, unknown> = {}
  for (const src of sources) {
    if (!src) continue
    const descriptors = Object.getOwnPropertyDescriptors(src)
    for (const key of Reflect.ownKeys(descriptors)) {
      Object.defineProperty(target, key, descriptors[key as keyof typeof descriptors])
    }
  }
  return target as Record<string, unknown>
}

export const merge = mergeProps

export function createResource<T, S = true>(
  sourceOrFetcher: Accessor<S> | ((s: S) => Promise<T>),
  maybeFetcher?: (s: S) => Promise<T>,
): [Accessor<T | undefined> & { loading: boolean; error: unknown }, { refetch: () => void; mutate: (v: T | undefined) => void }] {
  const fetcher = (maybeFetcher ?? sourceOrFetcher) as (s: S) => Promise<T>
  const [data, setData] = createSignal<T | undefined>(undefined, { ownedWrite: true })
  const [loading, setLoading] = createSignal(false, { ownedWrite: true })
  const [error, setError] = createSignal<unknown>(undefined, { ownedWrite: true })

  const run = (srcVal: S) => {
    setLoading(true)
    Promise.resolve(fetcher(srcVal))
      .then((res) => {
        setData(() => res)
        setError(undefined)
      })
      .catch((err) => setError(err))
      .finally(() => setLoading(false))
  }

  if (maybeFetcher) {
    createEffect(sourceOrFetcher as Accessor<S>, (val) => {
      if (val !== undefined && val !== null && val !== false) run(val)
    })
  } else {
    run(true as S)
  }

  const read = createMemo(() => data()) as Accessor<T | undefined> & {
    loading: boolean
    error: unknown
  }
  Object.defineProperty(read, 'loading', { get: () => loading() })
  Object.defineProperty(read, 'error', { get: () => error() })

  onCleanup(() => {})
  return [
    read,
    {
      refetch: () => run((maybeFetcher ? untrack(sourceOrFetcher as Accessor<S>) : true) as S),
      mutate: (v) => setData(() => v),
    },
  ]
}

export function createErrorBoundary(
  fn: () => unknown,
  fallback: (err: unknown, reset: () => void) => unknown,
): unknown {
  try {
    return fn()
  } catch (err) {
    return fallback(err, () => {})
  }
}
