import {
  createMemo,
  createRoot,
  createSignal,
  mapArray,
  onCleanup,
  onError,
  untrack,
  type Accessor,
} from '@xmcore/qore-signals'
import { insert } from './insert'

export function createComponent<P extends Record<string, unknown>>(
  Comp: (props: P) => unknown,
  props: P,
): unknown {
  return untrack(() => Comp(props))
}

export function children(fn: () => unknown): Accessor<unknown> {
  return createMemo(() => {
    const res = fn()
    return typeof res === 'function' ? (res as () => unknown)() : res
  })
}

export function Show<T>(props: {
  when: T | undefined | null | false
  fallback?: unknown
  keyed?: boolean
  children: unknown | ((item: Accessor<NonNullable<T>> | NonNullable<T>) => unknown)
}): Accessor<unknown> {
  const condition = createMemo(() => Boolean(props.when))
  return createMemo(() => {
    if (condition()) {
      const child = props.children
      if (typeof child === 'function') {
        return props.keyed
          ? (child as (v: NonNullable<T>) => unknown)(props.when as NonNullable<T>)
          : (child as (v: Accessor<NonNullable<T>>) => unknown)(() => props.when as NonNullable<T>)
      }
      return child
    }
    return props.fallback ?? null
  })
}

function dualForItem<T>(item: Accessor<T> | T): Accessor<T> {
  if (typeof item !== 'function') return (() => item) as Accessor<T>
  const acc = item as Accessor<T>
  return new Proxy(acc as object, {
    apply(_t, _thisArg, _args) {
      return acc()
    },
    get(_t, prop) {
      if (prop === 'call' || prop === 'apply' || prop === 'bind' || prop === 'prototype') {
        return (acc as unknown as Record<PropertyKey, unknown>)[prop]
      }
      const v = acc()
      if (v == null) return undefined
      const out = (v as Record<PropertyKey, unknown>)[prop]
      return typeof out === 'function' ? (out as (...a: unknown[]) => unknown).bind(v) : out
    },
    has(_t, prop) {
      const v = acc()
      return v != null && (typeof v === 'object' || typeof v === 'function') && prop in (v as object)
    },
    ownKeys() {
      const v = acc()
      return v != null && typeof v === 'object' ? Reflect.ownKeys(v as object) : []
    },
    getOwnPropertyDescriptor(_t, prop) {
      const v = acc()
      if (v == null || typeof v !== 'object') return undefined
      const d = Reflect.getOwnPropertyDescriptor(v as object, prop)
      return d ? { ...d, configurable: true } : undefined
    },
  }) as Accessor<T>
}

export function For<T, U>(props: {
  each: readonly T[] | undefined | null | false
  keyed: false
  fallback?: unknown
  children: (item: Accessor<T>, index: number) => U
}): Accessor<U[] | unknown>
export function For<T, U>(props: {
  each: readonly T[] | undefined | null | false
  keyed: true
  fallback?: unknown
  children: (item: T, index: Accessor<number>) => U
}): Accessor<U[] | unknown>
export function For<T, U>(props: {
  each: readonly T[] | undefined | null | false
  keyed: (item: T) => unknown
  fallback?: unknown
  children: (item: Accessor<T>, index: Accessor<number>) => U
}): Accessor<U[] | unknown>
export function For<T, U>(props: {
  each: readonly T[] | undefined | null | false
  keyed?: undefined
  fallback?: unknown
  children: (item: T, index: Accessor<number>) => U
}): Accessor<U[] | unknown>
export function For<T, U>(props: {
  each: readonly T[] | undefined | null | false
  keyed?: boolean | ((item: T) => unknown)
  fallback?: unknown
  children: (item: Accessor<T> | T, index: Accessor<number> | number) => U
}): Accessor<U[] | unknown> {
  const mapped = mapArray(
    () => props.each,
    (item, index) => {
      if (typeof props.children !== 'function') return props.children as U
      const mode = props.keyed
      const wrappedItem = mode === false || typeof mode === 'function' ? dualForItem(item) : item
      return props.children(wrappedItem as Accessor<T> | T, index)
    },
    {
      keyed: props.keyed,
    },
  )
  return createMemo(() => {
    const list = mapped()
    if (list.length === 0 && 'fallback' in props) {
      return props.fallback
    }
    return list
  })
}

export interface MatchProps<T> {
  when: T | undefined | null | false
  children: unknown
}

export function Match<T>(props: MatchProps<T>): MatchProps<T> {
  return props
}

export function Switch(props: {
  fallback?: unknown
  children: unknown
}): Accessor<unknown> {
  return createMemo(() => {
    const raw = Array.isArray(props.children) ? props.children : [props.children]
    for (const item of raw) {
      const m = item as MatchProps<unknown> | undefined
      if (m && m.when) {
        return typeof m.children === 'function'
          ? (m.children as (v: unknown) => unknown)(m.when)
          : m.children
      }
    }
    return props.fallback ?? null
  })
}

export function Dynamic<P extends Record<string, unknown>>(props: {
  component: string | ((p: P) => unknown) | undefined
  [key: string]: unknown
}): Accessor<unknown> {
  return createMemo(() => {
    const comp = props.component
    if (!comp) return null
    if (typeof comp === 'string') {
      const el = document.createElement(comp)
      for (const [k, v] of Object.entries(props)) {
        if (k !== 'component' && k !== 'children') {
          el.setAttribute(k, String(v))
        }
      }
      if (props.children !== undefined) {
        insert(el, props.children as never)
      }
      return el
    }
    return createComponent(comp as (p: Record<string, unknown>) => unknown, props)
  })
}

export function Portal(props: {
  mount?: Element
  children: unknown
}): null {
  const container = props.mount ?? (typeof document !== 'undefined' ? document.body : null)
  if (!container) return null
  const host = document.createElement('div')
  if (host.style) host.style.display = 'contents'
  container.appendChild(host)
  const dispose = createRoot((d) => {
    insert(host, () => props.children)
    return d
  })
  onCleanup(() => {
    dispose()
    if (host.parentNode === container) container.removeChild(host)
  })
  return null
}

export function lazy<T extends (props: never) => unknown>(
  loader: () => Promise<{ default: T }>,
): (props: Parameters<T>[0]) => Accessor<unknown> {
  let Loaded: T | null = null
  return (props) => {
    const [ready, setReady] = createSignal(Boolean(Loaded))
    if (!Loaded) {
      loader().then((mod) => {
        Loaded = mod.default
        setReady(true)
      })
    }
    return createMemo(() => (ready() && Loaded ? createComponent(Loaded, props as never) : null))
  }
}

export function Loading(props: { fallback?: unknown; children: unknown }): unknown {
  return props.children ?? props.fallback ?? null
}

export function Errored(props: {
  fallback: (err: unknown, reset: () => void) => unknown
  children: unknown
}): unknown {
  const [err, setErr] = createSignal<unknown>(null, { ownedWrite: true } as never)
  const reset = (): void => {
    setErr(null)
  }

  return createMemo(() => {
    const currentErr = err()
    if (currentErr !== null) {
      return untrack(() => props.fallback(currentErr, reset))
    }
    return createRoot((dispose) => {
      onCleanup(dispose)
      onError((caught) => setErr(() => caught))
      try {
        return props.children
      } catch (caught) {
        setErr(() => caught)
        return null
      }
    })
  })
}
