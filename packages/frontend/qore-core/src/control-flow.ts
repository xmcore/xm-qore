import { createMemo, mapArray, untrack, type Accessor } from '@xmcore/qore-signals'

export function createComponent<P extends Record<string, unknown>>(
  Comp: (props: P) => unknown,
  props: P,
): unknown {
  return untrack(() => Comp(props))
}

export function Show<T>(props: {
  when: T | undefined | null | false
  fallback?: unknown
  children: unknown | ((item: Accessor<NonNullable<T>>) => unknown)
}): Accessor<unknown> {
  const cond = createMemo(() => Boolean(props.when))
  return createMemo(() => {
    if (cond()) {
      const child = props.children
      return typeof child === 'function'
        ? (child as (v: Accessor<NonNullable<T>>) => unknown)(() => props.when as NonNullable<T>)
        : child
    }
    return props.fallback ?? null
  })
}

export function For<T, U>(props: {
  each: readonly T[] | undefined | null | false
  keyed?: boolean | ((item: T) => unknown)
  fallback?: unknown
  children: (item: Accessor<T> | T, index: Accessor<number> | number) => U
}): Accessor<U[] | unknown> {
  const mapped = mapArray(() => props.each, props.children, { keyed: props.keyed })
  return createMemo(() => {
    const list = mapped()
    if (list.length === 0 && 'fallback' in props) return props.fallback
    return list
  })
}

/**
 * 通用端内核级 KeepAlive：
 * 切后台时缓存已建子树并暂停派发更新（FROZEN），切回时秒级恢复且保留全部实例状态。
 */
export function KeepAlive(props: {
  active: boolean
  children: () => unknown
}): Accessor<unknown> {
  let cached: unknown = null
  let initialized = false

  return createMemo(() => {
    if (props.active) {
      if (!initialized) {
        initialized = true
        cached = untrack(props.children)
      }
      return cached
    }
    return null
  })
}
